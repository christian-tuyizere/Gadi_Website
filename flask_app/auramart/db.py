"""SQLite connection management, idempotent seeding, orders, and server-side admin auth storage."""

import hmac
import json
import os
import secrets
import sqlite3

from .seed_data import SEED_PRODUCTS

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price_rwf INTEGER NOT NULL,
    description TEXT DEFAULT '',
    sizes TEXT DEFAULT '',
    image_filename TEXT DEFAULT '',
    free_delivery INTEGER NOT NULL DEFAULT 0,
    in_stock INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL UNIQUE,
    tracking_token TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    delivery_method TEXT NOT NULL,
    neighborhood TEXT DEFAULT '',
    payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
    order_note TEXT DEFAULT '',
    items_json TEXT NOT NULL,
    subtotal_rwf INTEGER NOT NULL DEFAULT 0,
    subtotal_label TEXT NOT NULL,
    has_tba_items INTEGER NOT NULL DEFAULT 0,
    has_free_delivery INTEGER NOT NULL DEFAULT 0,
    delivery_agreement TEXT NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'Unpaid',
    payment_reference TEXT DEFAULT '',
    payment_phone TEXT DEFAULT '',
    payment_provider TEXT DEFAULT '',
    gateway_tx_ref TEXT DEFAULT '',
    gateway_tx_id TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
"""

ORDER_MIGRATION_COLUMNS = (
    ("has_tba_items", "INTEGER NOT NULL DEFAULT 0"),
    ("payment_status", "TEXT NOT NULL DEFAULT 'Unpaid'"),
    ("payment_reference", "TEXT DEFAULT ''"),
    ("payment_phone", "TEXT DEFAULT ''"),
    ("payment_provider", "TEXT DEFAULT ''"),
    ("gateway_tx_ref", "TEXT DEFAULT ''"),
    ("gateway_tx_id", "TEXT DEFAULT ''"),
)


def get_db():
    """Return a per-request SQLite connection stored on Flask's g object."""
    from flask import current_app, g

    if "db" not in g:
        conn = sqlite3.connect(current_app.config["DATABASE_PATH"])
        conn.row_factory = sqlite3.Row
        g.db = conn
    return g.db


def close_db(_exception=None):
    """Close the active request SQLite connection if present."""
    from flask import g

    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db(database_path, seed_products=SEED_PRODUCTS):
    """Create database tables and insert any missing seed items without overwriting existing rows."""
    db_dir = os.path.dirname(os.path.abspath(database_path))
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)

    conn = sqlite3.connect(database_path)
    conn.row_factory = sqlite3.Row
    try:
        conn.executescript(SCHEMA_SQL)
        existing_order_cols = {
            row["name"] for row in conn.execute("PRAGMA table_info(orders)").fetchall()
        }
        for col_name, col_def in ORDER_MIGRATION_COLUMNS:
            if col_name not in existing_order_cols:
                conn.execute(f"ALTER TABLE orders ADD COLUMN {col_name} {col_def}")
        conn.commit()
        existing_names = {
            row["name"] for row in conn.execute("SELECT name FROM products").fetchall()
        }
        missing_seeds = [item for item in seed_products if item[0] not in existing_names]
        if missing_seeds:
            conn.executemany(
                """
                INSERT INTO products
                    (name, category, price_rwf, description, sizes, image_filename, free_delivery, in_stock)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                missing_seeds,
            )
            conn.commit()
    finally:
        conn.close()


def get_stored_admin_hash(db):
    """Return the saved admin password hash from SQLite, or None if not yet claimed."""
    row = db.execute("SELECT password_hash FROM admin_auth WHERE id = 1").fetchone()
    return row["password_hash"] if row else None


def save_initial_admin_hash(db, password_hash):
    """Atomically store the first-run owner password hash. Returns True if newly claimed."""
    cursor = db.execute(
        "INSERT OR IGNORE INTO admin_auth (id, password_hash) VALUES (1, ?)",
        (password_hash,),
    )
    db.commit()
    return cursor.rowcount == 1


def get_app_setting(db, key, default=""):
    """Read a saved store setting value from SQLite."""
    row = db.execute("SELECT value FROM app_settings WHERE key = ?", (str(key),)).fetchone()
    return row["value"] if row else default


def set_app_setting(db, key, value):
    """Persist a store setting value safely using a parameterized upsert."""
    db.execute(
        """
        INSERT INTO app_settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
        """,
        (str(key), str(value)),
    )
    db.commit()


def create_order(db, cart_summary, checkout_data, delivery_agreement):
    """Persist a customer order and return ``(order_code, tracking_token)``."""
    tracking_token = secrets.token_urlsafe(24)
    temp_code = f"TMP-{secrets.token_hex(8)}"
    items_snapshot = [
        {
            "product_id": item["product_id"],
            "name": item["name"],
            "qty": item["qty"],
            "size": item["size"],
            "unit_price_label": item["unit_price_label"],
            "line_total": item["line_total"],
            "line_total_label": item["line_total_label"],
            "free_delivery": bool(item["free_delivery"]),
        }
        for item in cart_summary["items"]
    ]
    is_prepay = checkout_data.get("payment_method") in {
        "Pay via MTN MoMo (Now)",
        "Pay via Airtel Money (Now)",
    }
    initial_payment_status = "Unpaid" if is_prepay else "Pay on Delivery"
    cursor = db.execute(
        """
        INSERT INTO orders (
            order_code, tracking_token, customer_name, customer_phone,
            delivery_method, neighborhood, payment_method, order_note,
            items_json, subtotal_rwf, subtotal_label, has_tba_items,
            has_free_delivery, delivery_agreement, payment_status,
            payment_reference, payment_phone, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 'Pending')
        """,
        (
            temp_code,
            tracking_token,
            checkout_data["customer_name"],
            checkout_data["customer_phone"],
            checkout_data["delivery_method"],
            checkout_data["neighborhood"],
            checkout_data["payment_method"],
            checkout_data["order_note"],
            json.dumps(items_snapshot),
            int(cart_summary["subtotal_rwf"]),
            cart_summary["subtotal_label"],
            1 if cart_summary.get("has_tba_items") else 0,
            1 if cart_summary["has_free_delivery"] else 0,
            delivery_agreement,
            initial_payment_status,
        ),
    )
    order_id = cursor.lastrowid
    order_code = f"AM-{1000 + order_id}"
    db.execute("UPDATE orders SET order_code = ? WHERE id = ?", (order_code, order_id))
    db.commit()
    return order_code, tracking_token


def row_to_order(row):
    """Convert an orders sqlite3.Row into a template-friendly dictionary."""
    order = dict(row)
    try:
        items = json.loads(row["items_json"] or "[]")
    except (TypeError, ValueError):
        items = []
    order["items"] = items
    order["has_tba_items"] = bool(order.get("has_tba_items"))
    order["has_free_delivery"] = bool(row["has_free_delivery"])
    order["subtotal_rwf"] = int(row["subtotal_rwf"] or 0)
    order["payment_status"] = order.get("payment_status") or "Unpaid"
    order["payment_reference"] = order.get("payment_reference") or ""
    order["payment_phone"] = order.get("payment_phone") or ""
    order["payment_provider"] = order.get("payment_provider") or ""
    order["gateway_tx_ref"] = order.get("gateway_tx_ref") or ""
    order["gateway_tx_id"] = order.get("gateway_tx_id") or ""
    return order


def get_order_by_code_and_token(db, order_code, tracking_token):
    """Fetch an order only when both order_code and constant-time tracking_token match."""
    if not order_code or not tracking_token:
        return None
    row = db.execute("SELECT * FROM orders WHERE order_code = ?", (order_code,)).fetchone()
    if not row:
        return None
    if not hmac.compare_digest(str(row["tracking_token"]), str(tracking_token)):
        return None
    return row_to_order(row)


def list_orders(db, limit=100):
    """Return newest orders first for the owner dashboard."""
    rows = db.execute(
        "SELECT * FROM orders ORDER BY id DESC LIMIT ?", (int(limit),)
    ).fetchall()
    return [row_to_order(row) for row in rows]


def update_order_status(db, order_id, status):
    """Update an order's fulfillment status and timestamp."""
    cursor = db.execute(
        "UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        (status, int(order_id)),
    )
    db.commit()
    return cursor.rowcount == 1


def submit_order_payment_reference(db, order_id, payment_reference, payment_phone=""):
    """Record a customer's MoMo transaction reference and mark it awaiting owner verification."""
    cursor = db.execute(
        """
        UPDATE orders
        SET payment_status = 'Awaiting Verification',
            payment_reference = ?,
            payment_phone = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND payment_status != 'Paid'
        """,
        (payment_reference, payment_phone, int(order_id)),
    )
    db.commit()
    return cursor.rowcount == 1


def update_order_payment_status(db, order_id, payment_status, auto_confirm=False):
    """Update an order's payment verification status from the owner dashboard."""
    if auto_confirm and payment_status == "Paid":
        cursor = db.execute(
            """
            UPDATE orders
            SET payment_status = ?,
                status = CASE WHEN status = 'Pending' THEN 'Confirmed' ELSE status END,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (payment_status, int(order_id)),
        )
    else:
        cursor = db.execute(
            "UPDATE orders SET payment_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (payment_status, int(order_id)),
        )
    db.commit()
    return cursor.rowcount == 1


def record_gateway_charge_attempt(
    db, order_id, provider, tx_ref, payment_phone="", tx_id=""
):
    """Store gateway push metadata without marking the order as Paid."""
    cursor = db.execute(
        """
        UPDATE orders
        SET payment_provider = ?,
            gateway_tx_ref = ?,
            gateway_tx_id = ?,
            payment_phone = ?,
            payment_status = CASE WHEN payment_status = 'Paid' THEN 'Paid' ELSE 'Awaiting Verification' END,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND payment_status != 'Paid'
        """,
        (str(provider), str(tx_ref), str(tx_id), str(payment_phone), int(order_id)),
    )
    db.commit()
    return cursor.rowcount == 1


def get_order_by_gateway_tx_ref(db, tx_ref):
    """Look up an order matching a unique gateway transaction reference."""
    clean_ref = str(tx_ref or "").strip()
    if not clean_ref:
        return None
    row = db.execute(
        "SELECT * FROM orders WHERE gateway_tx_ref = ?", (clean_ref,)
    ).fetchone()
    return row_to_order(row) if row else None


def mark_order_paid_by_gateway(db, order_id, tx_id, payment_ref, provider="flutterwave"):
    """Idempotently mark an order Paid after server-side gateway verification."""
    cursor = db.execute(
        """
        UPDATE orders
        SET payment_status = 'Paid',
            payment_provider = ?,
            gateway_tx_id = ?,
            payment_reference = ?,
            status = CASE WHEN status = 'Pending' THEN 'Confirmed' ELSE status END,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND payment_status != 'Paid'
        """,
        (str(provider), str(tx_id), str(payment_ref)[:60], int(order_id)),
    )
    db.commit()
    return cursor.rowcount == 1


def row_to_product(row):
    """Convert a sqlite3.Row into a normalized dictionary for templates/JSON."""
    from .commerce import parse_sizes

    item = dict(row)
    item["price_rwf"] = int(row["price_rwf"] or 0)
    item["size_list"] = parse_sizes(row["sizes"])
    item["free_delivery"] = bool(row["free_delivery"])
    item["in_stock"] = bool(row["in_stock"])
    return item


def init_app(app):
    """Register database teardown hooks and ensure schema + seeds exist on startup."""
    app.teardown_appcontext(close_db)
    init_db(app.config["DATABASE_PATH"])
