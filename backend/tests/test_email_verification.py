"""Verification links and sign-in eligibility."""

from datetime import timedelta
from unittest.mock import patch

from sqlalchemy import select

from app.db import SessionLocal
from app.models import EmailVerificationToken, User
from app.security import hash_reset_token, now_utc

ACCOUNT = {"email": "new@example.com", "username": "newuser", "password": "PasswordMinimal10"}


def test_signup_verification_is_required_and_single_use(client):
    deliveries = []
    with patch(
        "app.services.auth.deliver_verification_email",
        side_effect=lambda email, token: deliveries.append((email, token)),
    ):
        assert client.post("/api/v1/auth/register", json=ACCOUNT).status_code == 201
    token = deliveries[0][1]
    with SessionLocal() as db:
        row = db.scalar(select(EmailVerificationToken))
        assert row.token_hash == hash_reset_token(token)
        assert row.token_hash != token
    login = {"identifier": ACCOUNT["email"], "password": ACCOUNT["password"]}
    assert client.post("/api/v1/auth/login", json={**login, "password": "wrong"}).status_code == 401
    blocked = client.post("/api/v1/auth/login", json=login)
    assert blocked.status_code == 403
    assert blocked.json()["error"]["code"] == "EMAIL_NOT_VERIFIED"
    assert (
        client.post("/api/v1/auth/email-verification/confirm", json={"token": token}).status_code
        == 200
    )
    assert (
        client.post("/api/v1/auth/email-verification/confirm", json={"token": token}).status_code
        == 400
    )
    assert client.post("/api/v1/auth/login", json=login).status_code == 200


def test_resend_supersedes_old_link_and_expired_link_fails(client):
    deliveries = []
    with patch(
        "app.services.auth.deliver_verification_email",
        side_effect=lambda email, token: deliveries.append(token),
    ):
        client.post("/api/v1/auth/register", json=ACCOUNT)
        known = client.post(
            "/api/v1/auth/email-verification/resend", json={"email": ACCOUNT["email"]}
        )
        unknown = client.post(
            "/api/v1/auth/email-verification/resend", json={"email": "unknown@example.com"}
        )
    assert known.json() == unknown.json()
    assert (
        client.post(
            "/api/v1/auth/email-verification/confirm", json={"token": deliveries[0]}
        ).status_code
        == 400
    )
    with SessionLocal() as db:
        row = db.scalar(
            select(EmailVerificationToken).where(
                EmailVerificationToken.token_hash == hash_reset_token(deliveries[1])
            )
        )
        row.expires_at_utc = now_utc() - timedelta(seconds=1)
        db.commit()
    assert (
        client.post(
            "/api/v1/auth/email-verification/confirm", json={"token": deliveries[1]}
        ).status_code
        == 400
    )


def test_legacy_exemption_does_not_fake_verification(client):
    client.post("/api/v1/auth/register", json=ACCOUNT)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email_norm == ACCOUNT["email"]))
        user.email_verification_exempt = True
        db.commit()
        assert user.email_verified_at is None
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"identifier": ACCOUNT["email"], "password": ACCOUNT["password"]},
        ).status_code
        == 200
    )


def test_signup_defaults_and_deletion_removes_tokens(client):
    assert client.post("/api/v1/auth/register", json=ACCOUNT).status_code == 201
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email_norm == ACCOUNT["email"]))
        assert user.email_verified_at is None
        assert user.email_verification_exempt is False
        user.email_verification_exempt = True
        db.commit()
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"identifier": ACCOUNT["email"], "password": ACCOUNT["password"]},
        ).status_code
        == 200
    )
    response = client.request("DELETE", "/api/v1/account", json={"confirmation": "HAPUS AKUN SAYA"})
    assert response.status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(EmailVerificationToken)) is None


def test_resend_rate_limits_and_smtp_failure_is_generic(client):
    with patch("app.services.email.send_smtp_message", side_effect=RuntimeError("unavailable")):
        assert client.post("/api/v1/auth/register", json=ACCOUNT).status_code == 201
        results = [
            client.post("/api/v1/auth/email-verification/resend", json={"email": ACCOUNT["email"]})
            for _ in range(6)
        ]
    assert [r.status_code for r in results] == [200, 200, 200, 200, 200, 429]


def test_email_links_use_configured_frontend_and_smtp_failure(monkeypatch):
    import pytest

    from app.services.email import SmtpEmailSender, send_smtp_message

    monkeypatch.setenv("FRONTEND_BASE_URL", "https://example.test")
    monkeypatch.setenv("SMTP_HOST", "smtp.example.test")
    with patch("app.services.email.send_smtp_message") as send:
        SmtpEmailSender().send_password_reset("new@example.com", "reset-token")
        assert "https://example.test/atur-ulang#token=reset-token" in send.call_args.args[2]
        SmtpEmailSender().send_verification("new@example.com", "verify-token")
        assert "https://example.test/verifikasi-surel#token=verify-token" in send.call_args.args[2]
    monkeypatch.delenv("SMTP_HOST")
    with pytest.raises(RuntimeError):
        send_smtp_message("new@example.com", "subject", "body")


def test_registration_rolls_back_if_verification_token_cannot_be_created(client):
    import pytest

    with patch("app.services.auth.hash_reset_token", side_effect=RuntimeError("hash failure")):
        with pytest.raises(RuntimeError):
            client.post("/api/v1/auth/register", json=ACCOUNT)
    with SessionLocal() as db:
        assert db.scalar(select(User).where(User.email_norm == ACCOUNT["email"])) is None


def test_confirmation_locks_user_before_consuming_token(client):
    from sqlalchemy import event

    from app.db import engine

    deliveries = []
    with patch(
        "app.services.auth.deliver_verification_email",
        side_effect=lambda _email, token: deliveries.append(token),
    ):
        assert client.post("/api/v1/auth/register", json=ACCOUNT).status_code == 201
    statements = []

    def record(_connection, _cursor, statement, _parameters, _context, _executemany):
        statements.append(statement.lower())

    event.listen(engine, "before_cursor_execute", record)
    try:
        assert (
            client.post(
                "/api/v1/auth/email-verification/confirm", json={"token": deliveries[0]}
            ).status_code
            == 200
        )
    finally:
        event.remove(engine, "before_cursor_execute", record)
    user_lock = next(
        i for i, sql in enumerate(statements) if "from users" in sql and "for update" in sql
    )
    consume = next(
        i for i, sql in enumerate(statements) if sql.startswith("update email_verification_tokens")
    )
    assert user_lock < consume
