"""Authentication, CSRF protection, rate limiting, and safe image upload utilities."""

import hmac
import os
import secrets
import time
import uuid
from functools import wraps

from flask import current_app, flash, redirect, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

# In-memory failed login attempt tracker keyed by client IP.
_FAILED_LOGINS = {}


def reset_login_attempts(client_ip=None):
    """Clear failed login tracking (for a specific IP or all IPs in tests)."""
    if client_ip is None:
        _FAILED_LOGINS.clear()
    else:
        _FAILED_LOGINS.pop(client_ip, None)


def _prune_attempts(client_ip, window_seconds):
    now = time.monotonic()
    cutoff = now - window_seconds
    attempts = [ts for ts in _FAILED_LOGINS.get(client_ip, []) if ts > cutoff]
    if attempts:
        _FAILED_LOGINS[client_ip] = attempts
    else:
        _FAILED_LOGINS.pop(client_ip, None)
    return attempts


def is_login_rate_limited(client_ip):
    """Return True if client_ip exceeded max failed login attempts in the current window."""
    max_attempts = int(current_app.config.get("LOGIN_MAX_ATTEMPTS", 5))
    window_seconds = int(current_app.config.get("LOGIN_WINDOW_SECONDS", 600))
    return len(_prune_attempts(client_ip, window_seconds)) >= max_attempts


def record_failed_login(client_ip):
    """Record a failed login timestamp for rate limiting."""
    window_seconds = int(current_app.config.get("LOGIN_WINDOW_SECONDS", 600))
    attempts = _prune_attempts(client_ip, window_seconds)
    attempts.append(time.monotonic())
    _FAILED_LOGINS[client_ip] = attempts


def get_client_ip():
    """Client IP. X-Forwarded-For can be forged, so it is not used."""
    if os.environ.get("RENDER"):
        cf_ip = request.headers.get("CF-Connecting-IP", "").strip()
        if cf_ip:
            return cf_ip
    return request.remote_addr or "unknown"


def get_csrf_token():
    """Return the active session CSRF token, creating one if absent."""
    token = session.get("csrf_token")
    if not token:
        token = secrets.token_urlsafe(32)
        session["csrf_token"] = token
    return token


def verify_csrf():
    """Validate submitted CSRF token from form data or X-CSRF-Token header."""
    submitted = request.form.get("csrf_token") or request.headers.get("X-CSRF-Token")
    expected = session.get("csrf_token")
    return bool(submitted and expected and hmac.compare_digest(submitted, expected))


def hash_password(plain_password):
    """Hash an owner password with Werkzeug's scrypt password hasher."""
    return generate_password_hash(plain_password)


def is_admin_setup_required(db):
    """Return True only when neither ADMIN_PASSWORD env var nor a stored hash exists."""
    if current_app.config.get("ADMIN_PASSWORD"):
        return False
    from .db import get_stored_admin_hash

    return get_stored_admin_hash(db) is None


def check_admin_password(submitted_password, db):
    """Verify submitted owner password on the server.

    A configured ADMIN_PASSWORD environment variable always takes precedence
    over any claimed first-run database hash.
    """
    submitted = str(submitted_password or "")
    env_password = current_app.config.get("ADMIN_PASSWORD", "")
    if env_password:
        return hmac.compare_digest(submitted, str(env_password))

    from .db import get_stored_admin_hash

    stored_hash = get_stored_admin_hash(db)
    if not stored_hash:
        return False
    return check_password_hash(stored_hash, submitted)


def rotate_admin_session():
    """Clear previous session state before granting admin privileges (prevents session fixation)."""
    session.clear()
    session.permanent = True
    session["is_admin"] = True
    session["auth_at"] = session["seen"] = time.time()
    session["csrf_token"] = secrets.token_urlsafe(32)
    session.modified = True


def login_required(view):
    """Redirect unauthenticated visitors to the owner sign-in page."""

    @wraps(view)
    def wrapped(*args, **kwargs):
        now = time.time()
        if session.get("is_admin") and (
            now - session.get("seen", now) > 1800 or now - session.get("auth_at", now) > 28800
        ):
            session.clear()
        if not session.get("is_admin"):
            flash("Please sign in to access the owner dashboard.", "error")
            return redirect(url_for("admin.login"))
        session["seen"] = now
        return view(*args, **kwargs)

    return wrapped


def allowed_file(filename, allowed_extensions=None):
    """Return True if filename has a supported image extension."""
    allowed = allowed_extensions or current_app.config["ALLOWED_EXTENSIONS"]
    return "." in filename and filename.rsplit(".", 1)[1].lower() in allowed


def is_valid_image_bytes(header_bytes):
    """Verify file magic bytes match PNG, JPEG, or WEBP to reject spoofed extensions."""
    if not header_bytes:
        return False
    if header_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    if header_bytes.startswith(b"\xff\xd8\xff"):
        return True
    if len(header_bytes) >= 12 and header_bytes[:4] == b"RIFF" and header_bytes[8:12] == b"WEBP":
        return True
    return False


def save_uploaded_image(uploaded_file):
    """Validate and persist an uploaded product photo safely under UPLOAD_FOLDER.

    Returns ``(filename, error_message)``.
    """
    if not uploaded_file or not uploaded_file.filename:
        return "", ""

    if not allowed_file(uploaded_file.filename):
        return "", "Unsupported image format. Use PNG, JPG, JPEG, or WEBP."

    stream = uploaded_file.stream
    pos = stream.tell()
    header = stream.read(16)
    stream.seek(pos)
    if not is_valid_image_bytes(header):
        return "", "The uploaded file is not a valid PNG, JPG, or WEBP image."

    ext = uploaded_file.filename.rsplit(".", 1)[1].lower()
    safe_base = secure_filename(uploaded_file.filename)
    unique_name = (
        f"{uuid.uuid4().hex[:12]}_{safe_base}"
        if safe_base
        else f"{uuid.uuid4().hex[:12]}.{ext}"
    )

    upload_root = os.path.realpath(current_app.config["UPLOAD_FOLDER"])
    os.makedirs(upload_root, exist_ok=True)
    dest_path = os.path.realpath(os.path.join(upload_root, unique_name))

    if not dest_path.startswith(upload_root + os.sep):
        return "", "Invalid upload path."

    uploaded_file.save(dest_path)
    return unique_name, ""


def remove_uploaded_image(filename):
    """Remove an image file safely if it resides inside UPLOAD_FOLDER."""
    if not filename:
        return
    upload_root = os.path.realpath(current_app.config["UPLOAD_FOLDER"])
    img_path = os.path.realpath(os.path.join(upload_root, filename))
    if img_path.startswith(upload_root + os.sep) and os.path.exists(img_path):
        os.remove(img_path)
