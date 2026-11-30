"""Password-reset mail delivery (FR-41).

Importing this module does not open a socket. SMTP settings are read when a
message is sent, and the plaintext token is never written to a log.
"""

from __future__ import annotations

import os
import smtplib
import ssl
from email.message import EmailMessage
from typing import Protocol

from app.config.settings import frontend_base_url
from app.logging_redaction import get_logger

log = get_logger("app.email")

_NOT_CONFIGURED = "password reset mail not configured"


class EmailSender(Protocol):
    """Delivers one password-reset token to a mailbox (FR-41)."""

    def send_password_reset(self, recipient: str, token: str) -> None:
        """Send ``token`` to ``recipient``. Do not log ``token``."""


class FakeEmailSender:
    """In-memory sender for tests. Records recipient and plaintext only."""

    def __init__(self) -> None:
        self.deliveries: list[tuple[str, str]] = []

    def send_password_reset(self, recipient: str, token: str) -> None:
        """Record one delivery without writing the token to a log."""
        self.deliveries.append((recipient, token))


class _UnconfiguredEmailSender:
    """No-op sender used when ``SMTP_HOST`` is empty. Records nothing."""

    def send_password_reset(self, recipient: str, token: str) -> None:
        """Log that mail is not configured. The token is ignored."""
        del recipient, token
        log.info(_NOT_CONFIGURED)


def send_smtp_message(recipient: str, subject: str, body: str) -> None:
    """Send a plain-text message, raising if SMTP is unavailable or unconfigured."""
    host = os.environ.get("SMTP_HOST", "").strip()
    if not host:
        raise RuntimeError("SMTP not configured")
    raw_port = os.environ.get("SMTP_PORT", "").strip() or "587"
    try:
        port = int(raw_port)
    except ValueError:
        port = 587
    username = os.environ.get("SMTP_USERNAME", "")
    password = os.environ.get("SMTP_PASSWORD", "")
    sender = os.environ.get("SMTP_FROM", "").strip() or username or "noreply@localhost"
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = sender
    message["To"] = recipient
    message.set_content(body)
    context = ssl.create_default_context()
    if port == 465:
        client = smtplib.SMTP_SSL(host, port, timeout=30, context=context)
    else:
        client = smtplib.SMTP(host, port, timeout=30)
    with client as smtp:
        smtp.ehlo()
        if port != 465:
            smtp.starttls(context=context)
            smtp.ehlo()
        if username:
            smtp.login(username, password)
        smtp.send_message(message)


class SmtpEmailSender:
    """SMTP sender for password reset and email verification."""

    def send_password_reset(self, recipient: str, token: str) -> None:
        """Send a single-use reset link (FR-41)."""
        if not os.environ.get("SMTP_HOST", "").strip():
            log.info(_NOT_CONFIGURED)
            return
        link = f"{frontend_base_url()}/atur-ulang#token={token}"
        send_smtp_message(
            recipient,
            "Atur ulang kata sandi KlasifiPajak",
            (
                "Buka tautan berikut untuk mengatur ulang kata sandi.\n"
                "Tautan berlaku 30 menit dan hanya sekali pakai.\n\n" + link + "\n"
            ),
        )

    def send_verification(self, recipient: str, token: str) -> None:
        """Send a single-use email verification link."""
        link = f"{frontend_base_url()}/verifikasi-surel#token={token}"
        send_smtp_message(
            recipient,
            "Verifikasi surel KlasifiPajak",
            (
                "Buka tautan berikut untuk memverifikasi surel Anda.\n"
                "Tautan berlaku 24 jam dan hanya sekali pakai.\n\n" + link + "\n"
            ),
        )


def build_email_sender() -> EmailSender:
    """Return SMTP when ``SMTP_HOST`` is set, otherwise a sender that stores nothing."""
    host = os.environ.get("SMTP_HOST", "").strip()
    if not host:
        return _UnconfiguredEmailSender()
    return SmtpEmailSender()
