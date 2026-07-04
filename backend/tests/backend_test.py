"""Nomads backend API tests (pytest)."""
import os
import uuid
import pytest
import requests
from pathlib import Path
from dotenv import load_dotenv

# Load public URL from frontend .env
load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")
BASE = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/") + "/api"


@pytest.fixture(scope="session")
def creds():
    email = f"qa+{uuid.uuid4().hex[:8]}@nomads.com"
    return {"name": "QA Tester", "email": email, "password": "secret123"}


@pytest.fixture(scope="session")
def auth(creds):
    r = requests.post(f"{BASE}/auth/register", json=creds, timeout=15)
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["access_token"] and data["user"]["email"] == creds["email"].lower()
    assert data["user"]["wallet_balance"] == 5.0
    return {"token": data["access_token"], "user": data["user"]}


def _h(auth):
    return {"Authorization": f"Bearer {auth['token']}"}


# ---------- Auth ----------
class TestAuth:
    def test_health_root(self):
        r = requests.get(f"{BASE}/", timeout=15)
        assert r.status_code == 200
        assert "Nomads" in r.json().get("message", "")

    def test_duplicate_register(self, creds, auth):
        r = requests.post(f"{BASE}/auth/register", json=creds, timeout=15)
        assert r.status_code == 400

    def test_login_success(self, creds, auth):
        r = requests.post(f"{BASE}/auth/login",
                          json={"email": creds["email"], "password": creds["password"]}, timeout=15)
        assert r.status_code == 200
        assert r.json()["user"]["email"] == creds["email"].lower()

    def test_login_wrong_password(self, creds, auth):
        r = requests.post(f"{BASE}/auth/login",
                          json={"email": creds["email"], "password": "wrongpw"}, timeout=15)
        assert r.status_code == 400

    def test_me(self, auth):
        r = requests.get(f"{BASE}/auth/me", headers=_h(auth), timeout=15)
        assert r.status_code == 200
        assert r.json()["user"]["user_id"] == auth["user"]["user_id"]

    def test_me_no_token(self):
        r = requests.get(f"{BASE}/auth/me", timeout=15)
        assert r.status_code == 401


# ---------- Static endpoints ----------
class TestStatic:
    def test_rates(self):
        r = requests.get(f"{BASE}/rates", timeout=15)
        assert r.status_code == 200
        countries = r.json()["countries"]
        assert len(countries) >= 20
        for c in countries[:3]:
            assert {"code", "name", "flag", "dial_code", "rate"} <= set(c.keys())

    def test_packages(self):
        r = requests.get(f"{BASE}/packages", timeout=15)
        assert r.status_code == 200
        pkgs = r.json()["packages"]
        ids = {p["id"] for p in pkgs}
        assert {"starter", "plus", "pro", "max"} <= ids

    def test_wallet(self, auth):
        r = requests.get(f"{BASE}/wallet", headers=_h(auth), timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json()["balance"], (int, float))


# ---------- Contacts ----------
class TestContacts:
    def test_contact_crud(self, auth):
        payload = {"name": "TEST_Alice", "number": "5551234567", "country_code": "US"}
        r = requests.post(f"{BASE}/contacts", json=payload, headers=_h(auth), timeout=15)
        assert r.status_code == 200
        cid = r.json()["contact"]["id"]

        r2 = requests.get(f"{BASE}/contacts", headers=_h(auth), timeout=15)
        assert r2.status_code == 200
        assert any(c["id"] == cid for c in r2.json()["contacts"])

        r3 = requests.delete(f"{BASE}/contacts/{cid}", headers=_h(auth), timeout=15)
        assert r3.status_code == 200

        r4 = requests.get(f"{BASE}/contacts", headers=_h(auth), timeout=15)
        assert not any(c["id"] == cid for c in r4.json()["contacts"])


# ---------- Calls ----------
class TestCalls:
    def test_call_start_end_and_deduction(self, auth):
        # Balance before
        b0 = requests.get(f"{BASE}/wallet", headers=_h(auth), timeout=15).json()["balance"]

        # Start
        r = requests.post(f"{BASE}/calls/start",
                         json={"number": "+445551234", "name": "TEST_UK", "country_code": "GB"},
                         headers=_h(auth), timeout=15)
        assert r.status_code == 200
        call = r.json()["call"]
        assert call["rate"] == 0.03
        call_id = call["id"]

        # End: 130s -> ceil(130/60)=3 minutes -> 3*0.03=0.09
        r2 = requests.post(f"{BASE}/calls/end",
                          json={"call_id": call_id, "duration_seconds": 130, "status": "completed"},
                          headers=_h(auth), timeout=15)
        assert r2.status_code == 200
        body = r2.json()
        assert body["cost"] == pytest.approx(0.09, abs=1e-4)
        assert body["balance"] == pytest.approx(round(b0 - 0.09, 4), abs=1e-4)

        # History includes the call
        h = requests.get(f"{BASE}/calls", headers=_h(auth), timeout=15)
        assert h.status_code == 200
        assert any(c["id"] == call_id for c in h.json()["calls"])

    def test_call_end_not_found(self, auth):
        r = requests.post(f"{BASE}/calls/end",
                         json={"call_id": "does-not-exist", "duration_seconds": 30},
                         headers=_h(auth), timeout=15)
        assert r.status_code == 404


# ---------- Payments (Stripe not configured -> 503) ----------
class TestPayments:
    def test_checkout_503(self, auth):
        r = requests.post(f"{BASE}/payments/checkout",
                         json={"package_id": "starter", "origin_url": "https://example.com"},
                         headers=_h(auth), timeout=15)
        assert r.status_code == 503
        assert "not configured" in r.json().get("detail", "").lower()
