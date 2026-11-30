"""Durable, retryable delivery of subscription payment receipts (FR-PAY-03)."""

import asyncio
import logging
from datetime import timedelta

from sqlalchemy import or_, select

from app.db import SessionLocal
from app.models import PaymentReceiptMail, SubscriptionOrder, User
from app.security import iso_utc, new_id, now_utc
from app.services.email import send_smtp_message

logger = logging.getLogger(__name__)
_LEASE = timedelta(minutes=5)
_POLL_SECONDS = 30


def deliver_one() -> bool:
    """Claim one due receipt and send it, retaining failures for later retry.

    A lease recovers a claim after process termination. SMTP acceptance followed
    by a lost response can cause a retry and therefore a duplicate message.
    """
    instant = now_utc()
    token = new_id("mail_")
    with SessionLocal() as db:
        job = db.scalar(
            select(PaymentReceiptMail)
            .where(
                PaymentReceiptMail.status == "pending",
                PaymentReceiptMail.next_attempt_at <= instant,
                or_(
                    PaymentReceiptMail.claimed_until.is_(None),
                    PaymentReceiptMail.claimed_until < instant,
                ),
            )
            .order_by(PaymentReceiptMail.next_attempt_at, PaymentReceiptMail.order_id)
            .with_for_update(skip_locked=True)
            .limit(1)
        )
        if job is None:
            db.rollback()
            return False
        order_id = job.order_id
        # Coordinate the snapshot with account deletion, which clears the owner
        # on this row. No database locks remain while SMTP is in progress.
        order = db.scalar(
            select(SubscriptionOrder).where(SubscriptionOrder.id == order_id).with_for_update()
        )
        owner = db.get(User, order.user_id) if order and order.user_id else None
        if owner is None:
            job.status = "cancelled"
            job.claim_token = None
            job.claimed_until = None
            db.commit()
            return True
        recipient = owner.email
        label = " [Sandbox]" if job.sandbox else ""
        subject = f"Bukti pembayaran langganan KlasifiPajak{label}"
        body = (
            f"Bukti pembayaran langganan{label}\n\n"
            f"ID pesanan: {order.id}\nPaket: {order.plan_id}\n"
            f"Jumlah: IDR {order.amount_idr}\n"
            f"Tanggal pembayaran (UTC): {iso_utc(job.settled_at)}\n"
            f"Langganan berakhir (UTC): {iso_utc(job.subscription_ends_at)}\n"
        )
        job.claim_token = token
        job.claimed_until = instant + _LEASE
        job.attempts += 1
        db.commit()

    try:
        send_smtp_message(recipient, subject, body)
    except Exception:
        # Do not log recipient, message, or SMTP exception content.
        logger.warning("Receipt delivery failed for order %s", order_id)
        succeeded = False
    else:
        succeeded = True

    with SessionLocal() as db:
        job = db.scalar(
            select(PaymentReceiptMail)
            .where(PaymentReceiptMail.order_id == order_id, PaymentReceiptMail.claim_token == token)
            .with_for_update()
        )
        if job is None:
            return True
        if succeeded:
            job.status = "sent"
            job.sent_at = now_utc()
        else:
            job.next_attempt_at = now_utc() + timedelta(
                seconds=min(3600, 30 * 2 ** min(job.attempts - 1, 7))
            )
        job.claim_token = None
        job.claimed_until = None
        db.commit()
    return True


async def run_receipt_worker(stop: asyncio.Event) -> None:
    """Poll outside request handling until shutdown, allowing in-flight mail to finish."""
    while not stop.is_set():
        try:
            delivered = await asyncio.to_thread(deliver_one)
        except Exception:
            logger.exception("Receipt worker database operation failed")
            delivered = False
        if delivered:
            continue
        try:
            await asyncio.wait_for(stop.wait(), timeout=_POLL_SECONDS)
        except TimeoutError:
            pass
