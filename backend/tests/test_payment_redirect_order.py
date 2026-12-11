"""FR-PAY-01: pass the configured return URL through order creation."""

from urllib.parse import parse_qs, urlsplit

import pytest
from test_tax_crud_trace_quota import _auth

from app.payments.adapter import FakeGatewayAdapter
from app.services import payments

pytestmark = pytest.mark.usefixtures("verified_registration_mail")


def test_order_passes_configured_return_url_to_fake_gateway(client, monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("FRONTEND_BASE_URL", "https://example.test/")
    fake = FakeGatewayAdapter()
    monkeypatch.setattr(payments, "get_gateway_adapter", lambda: fake)
    _auth(client)
    response = client.post("/api/v1/subscriptions/orders", json={"plan_id": "monthly_25k"})
    assert response.status_code == 201
    callback = urlsplit(fake.calls[0]["return_url"])
    assert (callback.scheme, callback.netloc, callback.path) == (
        "https",
        "example.test",
        "/langganan/kembali",
    )
    assert parse_qs(callback.query) == {"pesanan": [response.json()["order_id"]]}


@pytest.mark.parametrize(
    ("configured_mode", "expected_mode"),
    [(None, "sandbox"), ("false", "sandbox"), ("TRUE", "production")],
)
def test_subscription_status_exposes_only_the_payment_mode(
    client, monkeypatch, configured_mode, expected_mode
):
    if configured_mode is None:
        monkeypatch.delenv("MIDTRANS_IS_PRODUCTION", raising=False)
    else:
        monkeypatch.setenv("MIDTRANS_IS_PRODUCTION", configured_mode)
    monkeypatch.setenv("MIDTRANS_SERVER_KEY", "private-test-value")
    _auth(client)
    response = client.get("/api/v1/subscriptions/status")
    assert response.status_code == 200
    assert response.json()["payment_environment"] == expected_mode
    assert "private-test-value" not in response.text
