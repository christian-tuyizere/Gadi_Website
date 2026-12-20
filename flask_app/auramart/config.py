"""Environment-driven configuration for the AuraMart Flask storefront."""

import os
import secrets

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CATEGORIES = [
    "Perfumes",
    "Body Mists",
    "Undergarments",
    "Caps & Hats",
    "Hair Bonnets",
    "Belts & Jewelry",
    "Essentials",
]

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}


def _load_dotenv_file(dotenv_path):
    """Load simple KEY=VALUE lines from a local .env file without overriding OS env vars."""
    if not os.path.isfile(dotenv_path):
        return
    try:
        with open(dotenv_path, "r", encoding="utf-8") as fh:
            for raw_line in fh:
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip().strip('"').strip("'")
                if key and key.replace("_", "").isalnum():
                    os.environ.setdefault(key, value)
    except OSError:
        return


def _env_flag(name, default=False):
    val = os.environ.get(name)
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


def load_config(test_config=None):
    """Build Flask configuration dictionary from environment and optional overrides."""
    _load_dotenv_file(os.path.join(BASE_DIR, ".env"))
    upload_folder = os.environ.get("UPLOAD_FOLDER") or os.path.join(
        BASE_DIR, "static", "uploads"
    )
    database_path = os.environ.get("DATABASE_PATH") or os.path.join(
        BASE_DIR, "boutique.db"
    )
    shop_whatsapp = (
        os.environ.get("SHOP_WHATSAPP", "250781555266").lstrip("+").strip()
    )
    from .payments import to_local_rwanda_phone

    momo_phone = to_local_rwanda_phone(
        os.environ.get("MOMO_PHONE", "").strip() or shop_whatsapp
    )
    airtel_phone = to_local_rwanda_phone(
        os.environ.get("AIRTEL_PHONE", "").strip() or momo_phone
    )
    momo_merchant_code = os.environ.get("MOMO_MERCHANT_CODE", "").strip()
    is_production = (
        os.environ.get("FLASK_ENV", "").strip().lower() == "production"
        or _env_flag("RENDER")
        or _env_flag("PRODUCTION")
    )

    # No insecure hardcoded default admin password.
    # If ADMIN_PASSWORD is empty, the owner sets their own password on first visit to /login.
    admin_password = os.environ.get("ADMIN_PASSWORD", "").strip()

    config = {
        "SECRET_KEY": os.environ.get("SECRET_KEY") or secrets.token_hex(32),
        "DATABASE_PATH": database_path,
        "UPLOAD_FOLDER": upload_folder,
        "MAX_CONTENT_LENGTH": 5 * 1024 * 1024,  # 5 MB max upload
        "SESSION_COOKIE_HTTPONLY": True,
        "SESSION_COOKIE_SAMESITE": "Lax",
        "SESSION_COOKIE_SECURE": _env_flag("SESSION_COOKIE_SECURE", default=is_production),
        "PERMANENT_SESSION_LIFETIME": 7200,  # 2 hours
        "ADMIN_PASSWORD": admin_password,
        "SHOP_WHATSAPP": shop_whatsapp,
        "MOMO_PHONE": momo_phone,
        "AIRTEL_PHONE": airtel_phone,
        "MOMO_MERCHANT_CODE": momo_merchant_code,
        "PAYMENT_LINK_URL": os.environ.get("PAYMENT_LINK_URL", "").strip(),
        "FLW_SECRET_KEY": os.environ.get("FLW_SECRET_KEY", "").strip(),
        "FLW_SECRET_HASH": os.environ.get("FLW_SECRET_HASH", "").strip(),
        "FLW_DEFAULT_EMAIL": os.environ.get("FLW_DEFAULT_EMAIL", "orders@auramart.rw").strip(),
        "SHOP_NAME": os.environ.get("SHOP_NAME", "AuraMart"),
        "CATEGORIES": list(CATEGORIES),
        "ALLOWED_EXTENSIONS": set(ALLOWED_EXTENSIONS),
        "LOGIN_MAX_ATTEMPTS": 5,
        "LOGIN_WINDOW_SECONDS": 600,
    }

    if test_config:
        config.update(test_config)

    return config
