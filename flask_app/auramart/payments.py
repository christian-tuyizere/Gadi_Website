"""MTN MoMo Rwanda payment helpers and Flutterwave v3 quick-push gateway client.

Supports two real modes without fabricating payment confirmations:
1. Instant Push Gateway (Flutterwave v3 ``type=mobile_money_rwanda``):
   When ``FLW_SECRET_KEY`` is configured on the server, AuraMart sends a real
   MTN MoMo / Airtel Money push prompt directly to the buyer's phone in RWF
   and confirms payment via server-side verification + signed webhook checks.
2. Direct USSD Fallback (``*182*1*1*0781555266*AMOUNT#``):
   When gateway credentials are not set yet, customers tap a pre-filled dial
   link for the shop's MoMo number (or merchant code) and submit their SMS
   transaction ID for owner verification.
"""

import hmac
import json
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request

PAYMENT_STATUSES = (
    "Unpaid",
    "Awaiting Verification",
    "Paid",
    "Pay on Delivery",
)

FLUTTERWAVE_API_BASE = "https://api.flutterwave.com/v3"
FLUTTERWAVE_CHARGE_URL = f"{FLUTTERWAVE_API_BASE}/charges?type=mobile_money_rwanda"
_EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,24}$")
_NUMERIC_ID_RE = re.compile(r"^\d{1,30}$")


def to_local_rwanda_phone(raw_phone):
    """Normalize a Rwandan phone number (2507... / +2507... / 07...) to local 07xxxxxxxx format."""
    digits = re.sub(r"\D", "", str(raw_phone or ""))
    if digits.startswith("250") and len(digits) == 12:
        return "0" + digits[3:]
    if len(digits) == 9 and digits.startswith("7"):
        return "0" + digits
    return digits


def validate_rwanda_momo_phone(raw_phone):
    """Validate a Rwandan Mobile Money number (MTN 078/079 or Airtel 072/073)."""
    local = to_local_rwanda_phone(raw_phone)
    if len(local) != 10 or not local.startswith("07"):
        return "", "Please enter a valid Rwandan MoMo / Airtel number (e.g., 0781234567)."
    return local, ""


def validate_optional_email(raw_email, fallback_email="orders@auramart.rw"):
    """Return a clean email address for gateway receipts or fall back to the shop email."""
    cleaned = str(raw_email or "").strip()[:120]
    if not cleaned:
        fallback = str(fallback_email or "").strip()[:120]
        return fallback if _EMAIL_RE.match(fallback) else "orders@auramart.rw", ""
    if not _EMAIL_RE.match(cleaned):
        return "", "Please enter a valid email address or leave the email field blank."
    return cleaned, ""


def build_momo_ussd_code(amount_rwf, momo_phone, merchant_code=""):
    """Build an MTN Rwanda MoMo USSD dial string for the exact RWF order total.

    Returns ``""`` when amount is <= 0 (Price TBA) or recipient details are missing.
    """
    try:
        amount = int(amount_rwf or 0)
    except (TypeError, ValueError):
        return ""
    if amount <= 0:
        return ""

    clean_merchant = re.sub(r"\D", "", str(merchant_code or ""))
    if clean_merchant:
        return f"*182*8*1*{clean_merchant}*{amount}#"

    local_phone = to_local_rwanda_phone(momo_phone)
    if len(local_phone) < 9:
        return ""
    return f"*182*1*1*{local_phone}*{amount}#"


def build_airtel_ussd_code(airtel_phone):
    """Build the Rwanda Airtel Money USSD dial string (``*182*1*2*<number>#``)."""
    local_phone = to_local_rwanda_phone(airtel_phone)
    if len(local_phone) < 9:
        return ""
    return f"*182*1*2*{local_phone}#"


def build_tel_uri(ussd_code):
    """Encode a USSD code into a smartphone-safe ``tel:`` URI (encoding ``#`` as ``%23``)."""
    if not ussd_code:
        return ""
    return "tel:" + ussd_code.replace("#", "%23")


def validate_payment_reference(raw_reference):
    """Validate and sanitize a customer-submitted MoMo transaction ID or sender reference."""
    cleaned = re.sub(r"[\r\n\t\x00-\x1f\x7f]+", " ", str(raw_reference or "")).strip()
    cleaned = cleaned[:60]
    if len(cleaned) < 4:
        return "", "Please enter your MoMo Transaction ID or reference (at least 4 characters)."
    return cleaned, ""


def is_flutterwave_configured(config):
    """Return True when the server has a Flutterwave secret key configured."""
    return bool(str((config or {}).get("FLW_SECRET_KEY", "")).strip())


def build_flutterwave_tx_ref(order_code):
    """Generate a unique transaction reference per Flutterwave push attempt."""
    safe_code = re.sub(r"[^A-Z0-9-]", "", str(order_code or "ORDER").upper())[:24]
    return f"{safe_code}-{secrets.token_hex(4).upper()}"


def is_safe_https_url(url):
    """Allow only absolute ``https://`` URLs for external payment authorization redirects."""
    raw = str(url or "").strip()
    if not raw:
        return False
    parsed = urllib.parse.urlparse(raw)
    return parsed.scheme == "https" and bool(parsed.netloc)


def verify_flutterwave_webhook_signature(provided_hash, expected_hash):
    """Verify Flutterwave's ``verif-hash`` header in constant time (fails closed)."""
    provided = str(provided_hash or "")
    expected = str(expected_hash or "")
    if not provided or not expected:
        return False
    return hmac.compare_digest(provided.encode("utf-8"), expected.encode("utf-8"))


def _http_json_request(url, method="GET", headers=None, payload=None, timeout=15):
    """Perform a bounded HTTPS JSON request against a fixed allowlisted gateway URL."""
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.netloc != "api.flutterwave.com":
        raise ValueError("Refusing outbound payment request to an unexpected host.")

    req_headers = {
        "Accept": "application/json",
        "User-Agent": "AuraMart-Kigali/1.0",
    }
    if headers:
        req_headers.update(headers)

    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        req_headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(body or "{}")
    except urllib.error.HTTPError as exc:
        raw_body = exc.read().decode("utf-8", errors="replace")
        try:
            parsed_body = json.loads(raw_body or "{}")
        except ValueError:
            parsed_body = {"status": "error", "message": "Payment gateway request failed."}
        return exc.code, parsed_body


def initiate_flutterwave_momo_charge(
    *,
    secret_key,
    tx_ref,
    amount_rwf,
    phone_number,
    email,
    customer_name="",
    order_code="",
    redirect_url="",
    request_fn=_http_json_request,
):
    """Trigger a Flutterwave v3 Rwanda Mobile Money push charge (MTN MoMo / Airtel Money)."""
    clean_secret = str(secret_key or "").strip()
    if not clean_secret:
        return {"ok": False, "error": "Online push payment is not configured yet."}

    try:
        amount = int(amount_rwf or 0)
    except (TypeError, ValueError):
        amount = 0
    if amount <= 0:
        return {"ok": False, "error": "This order does not have a fixed RWF total yet."}

    local_phone, phone_err = validate_rwanda_momo_phone(phone_number)
    if phone_err:
        return {"ok": False, "error": phone_err}

    payload = {
        "tx_ref": str(tx_ref),
        "amount": amount,
        "currency": "RWF",
        "email": str(email),
        "phone_number": local_phone,
        "fullname": str(customer_name or "AuraMart Customer")[:80],
        "meta": {"order_code": str(order_code or "")[:40]},
    }
    if is_safe_https_url(redirect_url):
        payload["redirect_url"] = redirect_url

    try:
        http_status, body = request_fn(
            FLUTTERWAVE_CHARGE_URL,
            method="POST",
            headers={"Authorization": f"Bearer {clean_secret}"},
            payload=payload,
        )
    except (OSError, ValueError):
        return {
            "ok": False,
            "error": "Could not reach the payment gateway right now. You can retry or use the MoMo dial code below.",
        }

    if http_status >= 400 or str(body.get("status", "")).lower() != "success":
        msg = str(body.get("message") or "Could not start the mobile money prompt.").strip()[:200]
        return {"ok": False, "error": msg}

    data = body.get("data") if isinstance(body.get("data"), dict) else {}
    meta_auth = (
        body.get("meta", {}).get("authorization", {})
        if isinstance(body.get("meta"), dict)
        and isinstance(body.get("meta", {}).get("authorization"), dict)
        else {}
    )
    redirect_raw = meta_auth.get("redirect", "")
    safe_redirect = redirect_raw if is_safe_https_url(redirect_raw) else ""

    tx_id_raw = str(data.get("id") or "").strip()
    tx_id = tx_id_raw if _NUMERIC_ID_RE.match(tx_id_raw) else ""
    processor_msg = str(
        data.get("processor_response")
        or body.get("message")
        or "Check your phone and enter your Mobile Money PIN to approve the payment."
    ).strip()[:240]

    return {
        "ok": True,
        "tx_id": tx_id,
        "tx_ref": str(data.get("tx_ref") or tx_ref),
        "flw_ref": str(data.get("flw_ref") or "")[:60],
        "redirect_url": safe_redirect,
        "message": processor_msg,
    }


def verify_flutterwave_transaction(
    *,
    secret_key,
    transaction_id,
    expected_tx_ref,
    expected_amount_rwf,
    request_fn=_http_json_request,
):
    """Verify a Flutterwave transaction directly with the gateway before marking an order Paid."""
    clean_secret = str(secret_key or "").strip()
    tx_id = str(transaction_id or "").strip()
    if not clean_secret or not _NUMERIC_ID_RE.match(tx_id):
        return {"verified": False, "reason": "Invalid transaction identifier."}

    try:
        expected_amount = int(expected_amount_rwf or 0)
    except (TypeError, ValueError):
        return {"verified": False, "reason": "Invalid expected amount."}
    if expected_amount <= 0:
        return {"verified": False, "reason": "Order total is not finalized."}

    verify_url = f"{FLUTTERWAVE_API_BASE}/transactions/{tx_id}/verify"
    try:
        http_status, body = request_fn(
            verify_url,
            method="GET",
            headers={"Authorization": f"Bearer {clean_secret}"},
        )
    except (OSError, ValueError):
        return {"verified": False, "reason": "Gateway verification unavailable."}

    if http_status >= 400 or str(body.get("status", "")).lower() != "success":
        return {"verified": False, "reason": "Gateway did not confirm this transaction."}

    data = body.get("data") if isinstance(body.get("data"), dict) else {}
    tx_status = str(data.get("status") or "").lower()
    currency = str(data.get("currency") or "").upper()
    tx_ref = str(data.get("tx_ref") or "")
    try:
        paid_amount = float(data.get("amount") or 0)
    except (TypeError, ValueError):
        paid_amount = 0.0

    if tx_status != "successful":
        return {"verified": False, "status": tx_status, "reason": "Payment is not completed yet."}
    if currency != "RWF":
        return {"verified": False, "reason": "Unexpected payment currency."}
    if not expected_tx_ref or not hmac.compare_digest(tx_ref, str(expected_tx_ref)):
        return {"verified": False, "reason": "Transaction reference mismatch."}
    if paid_amount < expected_amount:
        return {"verified": False, "reason": "Paid amount is lower than the order total."}

    flw_ref = str(data.get("flw_ref") or tx_ref or tx_id)[:60]
    return {
        "verified": True,
        "status": "successful",
        "tx_id": tx_id,
        "tx_ref": tx_ref,
        "flw_ref": flw_ref,
        "amount": paid_amount,
    }
