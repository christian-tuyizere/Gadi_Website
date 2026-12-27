"""Single-administrator email sign-in code, sent through the Brevo HTTPS API."""

import hashlib
import hmac
import json
import os
import secrets
import time
import urllib.request

TTL, MAX_TRIES, COOLDOWN, WINDOW, MAX_SENDS = 300, 5, 60, 900, 3
ENV = ("BREVO_API_KEY", "ADMIN_EMAIL", "OTP_SENDER_EMAIL")


def enabled():
    return all(os.environ.get(k, "").strip() for k in ENV)


def misconfigured():
    """Some email settings exist but not all: refuse sign-in instead of skipping the code."""
    return any(os.environ.get(k, "").strip() for k in ENV) and not enabled()


def _digest(key, code):
    return hmac.new(str(key).encode(), code.encode(), hashlib.sha256).hexdigest()


def _table(db):
    db.execute(
        "CREATE TABLE IF NOT EXISTS admin_otp (id INTEGER PRIMARY KEY CHECK (id = 1),"
        " digest TEXT, expires REAL, tries INTEGER, sends TEXT)"
    )


def send_email(code):
    body = {
        "sender": {"name": "AuraMart", "email": os.environ["OTP_SENDER_EMAIL"].strip()},
        "to": [{"email": os.environ["ADMIN_EMAIL"].strip()}],
        "subject": "Your AuraMart sign-in code",
        "textContent": f"AuraMart sign-in code: {code}\nIt expires in 5 minutes.",
    }
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(body).encode(),
        headers={"api-key": os.environ["BREVO_API_KEY"].strip(), "content-type": "application/json"},
    )
    urllib.request.urlopen(req, timeout=10).close()


def issue(db, key):
    """Send a new code, replacing any earlier one. Returns an error message or ''."""
    _table(db)
    now = time.time()
    db.execute("BEGIN IMMEDIATE")
    row = db.execute("SELECT sends FROM admin_otp WHERE id = 1").fetchone()
    sends = [t for t in json.loads(row["sends"]) if now - t < WINDOW] if row else []
    if (sends and now - sends[-1] < COOLDOWN) or len(sends) >= MAX_SENDS:
        db.rollback()
        return "Please wait before asking for another code."
    code = f"{secrets.randbelow(10**6):06d}"
    db.execute(
        "INSERT OR REPLACE INTO admin_otp VALUES (1, ?, ?, 0, ?)",
        (_digest(key, code), now + TTL, json.dumps(sends + [now])),
    )
    db.commit()
    try:
        send_email(code)
    except OSError:
        return "The code could not be emailed. Try again in a minute."
    return ""


def verify(db, key, code):
    _table(db)
    cur = db.execute(
        "UPDATE admin_otp SET tries = tries + 1 WHERE id = 1 AND tries < ? AND expires > ? AND digest != ''",
        (MAX_TRIES, time.time()),
    )
    db.commit()
    if cur.rowcount != 1:
        return False
    used = db.execute(
        "UPDATE admin_otp SET digest = '' WHERE id = 1 AND digest = ?", (_digest(key, code),)
    )
    db.commit()
    return used.rowcount == 1
