"""Receipt outbox follows verified payment state and survives delivery failure."""

from datetime import timedelta

import pytest
from sqlalchemy import select
from test_payment_flow import _notice, _order, fake_gateway  # noqa: F401, F811
from test_tax_crud_trace_quota import _auth

from app.db import SessionLocal
from app.models import PaymentReceiptMail, SubscriptionOrder, User
from app.security import now_utc
from app.services import receipt_mail

pytestmark = pytest.mark.usefixtures("verified_registration_mail")


def _jobs():
    with SessionLocal() as db:
        return db.scalars(select(PaymentReceiptMail)).all()


def test_settlement_enqueues_once_and_delivery_retries(client, fake_gateway, monkeypatch):  # noqa: F811
    _auth(client)
    user_id = client.get("/api/v1/auth/me").json()["user_id"]
    order = _order(client)
    for _ in range(2):
        assert (
            client.post("/api/v1/webhooks/payment", json=_notice(order["order_id"])).status_code
            == 200
        )
    jobs = _jobs()
    assert len(jobs) == 1
    assert jobs[0].order_id == order["order_id"]
    sent = []

    def fail(*args):
        raise OSError("temporary failure")

    monkeypatch.setattr(receipt_mail, "send_smtp_message", fail)
    assert receipt_mail.deliver_one() is True
    with SessionLocal() as db:
        job = db.scalar(select(PaymentReceiptMail))
        assert job.status == "pending" and job.attempts == 1
        assert db.get(User, user_id).paid_flag is True
        job.next_attempt_at = now_utc() - timedelta(seconds=1)
        db.commit()
    monkeypatch.setattr(receipt_mail, "send_smtp_message", lambda *args: sent.append(args))
    assert receipt_mail.deliver_one() is True
    assert len(sent) == 1
    recipient, subject, body = sent[0]
    assert "@" in recipient and "Sandbox" in subject
    assert order["order_id"] in body and "25000" in body and "monthly_25k" in body
    assert _jobs()[0].status == "sent"


@pytest.mark.parametrize("status", ["expire", "deny"])
def test_failure_or_expiry_does_not_enqueue_but_later_settlement_does(
    client,
    fake_gateway,  # noqa: F811
    status,
):
    _auth(client)
    user_id = client.get("/api/v1/auth/me").json()["user_id"]
    order = _order(client)
    assert (
        client.post("/api/v1/webhooks/payment", json=_notice(order["order_id"], status)).status_code
        == 200
    )
    assert _jobs() == []
    with SessionLocal() as db:
        assert not db.get(User, user_id).paid_flag
        assert db.get(SubscriptionOrder, order["order_id"]).status in {"expire", "fail"}
    assert (
        client.post("/api/v1/webhooks/payment", json=_notice(order["order_id"])).status_code == 200
    )
    assert len(_jobs()) == 1
    with SessionLocal() as db:
        assert db.get(User, user_id).paid_flag
        assert db.get(SubscriptionOrder, order["order_id"]).status == "settlement"


def test_removed_owner_is_not_emailed(client, fake_gateway, monkeypatch):  # noqa: F811
    _auth(client)
    order = _order(client)
    assert (
        client.post("/api/v1/webhooks/payment", json=_notice(order["order_id"])).status_code == 200
    )
    with SessionLocal() as db:
        db.get(SubscriptionOrder, order["order_id"]).user_id = None
        db.commit()
    monkeypatch.setattr(
        receipt_mail, "send_smtp_message", lambda *args: pytest.fail("sent to deleted owner")
    )
    assert receipt_mail.deliver_one() is True
    assert _jobs()[0].status == "cancelled"


def test_smtp_send_does_not_hold_order_or_job_locks(client, fake_gateway, monkeypatch):  # noqa: F811
    """A slow mail server does not lock payment or receipt rows."""
    _auth(client)
    order = _order(client)
    order_id = order["order_id"]
    assert client.post("/api/v1/webhooks/payment", json=_notice(order_id)).status_code == 200

    def send_without_locks(*args):
        from sqlalchemy import text

        with SessionLocal() as db:
            db.execute(text("SET SESSION innodb_lock_wait_timeout = 1"))
            db.execute(
                text("UPDATE subscription_orders SET payment_url = payment_url WHERE id = :id"),
                {"id": order_id},
            )
            db.execute(
                text("UPDATE payment_receipt_mail SET attempts = attempts WHERE order_id = :id"),
                {"id": order_id},
            )
            db.commit()

    monkeypatch.setattr(receipt_mail, "send_smtp_message", send_without_locks)
    assert receipt_mail.deliver_one() is True
    assert _jobs()[0].status == "sent"
