"""Database initialization and seed asset integrity tests."""

import os
import sqlite3
import tempfile
import unittest

from auramart.config import BASE_DIR, CATEGORIES
from auramart.db import (
    create_order,
    get_order_by_code_and_token,
    get_stored_admin_hash,
    init_db,
    list_orders,
    save_initial_admin_hash,
    update_order_status,
)
from auramart.seed_data import SEED_PRODUCTS


class DatabaseSeedTests(unittest.TestCase):
    def test_init_db_seeds_idempotently_and_preserves_updates(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "test_boutique.db")
            init_db(db_path)

            conn = sqlite3.connect(db_path)
            count_first = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
            self.assertEqual(count_first, len(SEED_PRODUCTS))
            self.assertEqual(count_first, 76)

            # Owner sets a price on a previously TBA item; re-running init_db must preserve it.
            conn.execute(
                "UPDATE products SET price_rwf = 18000 WHERE name = ?",
                ("Blue Elixir Eau de Parfum (100ml)",),
            )
            conn.commit()
            conn.close()

            init_db(db_path)

            conn = sqlite3.connect(db_path)
            count_second = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
            updated_price = conn.execute(
                "SELECT price_rwf FROM products WHERE name = ?",
                ("Blue Elixir Eau de Parfum (100ml)",),
            ).fetchone()[0]
            conn.close()

            self.assertEqual(count_second, len(SEED_PRODUCTS))
            self.assertEqual(updated_price, 18000)

    def test_orders_create_token_guard_and_status_update(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "orders_test.db")
            init_db(db_path)
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            try:
                cart_summary = {
                    "items": [
                        {
                            "product_id": 1,
                            "name": "Kiss Me Eau de Parfum (100ml)",
                            "qty": 1,
                            "size": "",
                            "unit_price_label": "15,000 RWF",
                            "line_total": 15000,
                            "line_total_label": "15,000 RWF",
                            "free_delivery": True,
                        }
                    ],
                    "subtotal_rwf": 15000,
                    "subtotal_label": "15,000 RWF",
                    "has_free_delivery": True,
                }
                checkout = {
                    "customer_name": "Claire",
                    "customer_phone": "0788112233",
                    "delivery_method": "Delivery",
                    "neighborhood": "Kimironko",
                    "payment_method": "MTN MoMo on Delivery",
                    "order_note": "Call at gate",
                }
                code, token = create_order(
                    conn, cart_summary, checkout, "FREE Delivery across Kigali"
                )
                self.assertEqual(code, "AM-1001")
                self.assertIsNone(get_order_by_code_and_token(conn, code, "wrong-token"))

                saved = get_order_by_code_and_token(conn, code, token)
                self.assertIsNotNone(saved)
                self.assertEqual(saved["status"], "Pending")
                self.assertEqual(saved["customer_phone"], "0788112233")
                self.assertEqual(len(saved["items"]), 1)

                orders = list_orders(conn)
                self.assertEqual(len(orders), 1)
                self.assertTrue(update_order_status(conn, orders[0]["id"], "Out for Delivery"))
                refreshed = get_order_by_code_and_token(conn, code, token)
                self.assertEqual(refreshed["status"], "Out for Delivery")

                from auramart.db import (
                    submit_order_payment_reference,
                    update_order_payment_status,
                )

                self.assertTrue(
                    submit_order_payment_reference(conn, orders[0]["id"], "TXN-998877", "0788112233")
                )
                awaiting = get_order_by_code_and_token(conn, code, token)
                self.assertEqual(awaiting["payment_status"], "Awaiting Verification")
                self.assertEqual(awaiting["payment_reference"], "TXN-998877")

                self.assertTrue(update_order_status(conn, orders[0]["id"], "Pending"))
                self.assertTrue(
                    update_order_payment_status(conn, orders[0]["id"], "Paid", auto_confirm=True)
                )
                paid = get_order_by_code_and_token(conn, code, token)
                self.assertEqual(paid["payment_status"], "Paid")
                self.assertEqual(paid["status"], "Confirmed")
            finally:
                conn.close()

    def test_admin_auth_atomic_first_time_claim(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "auth_test.db")
            init_db(db_path)
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            try:
                self.assertIsNone(get_stored_admin_hash(conn))
                self.assertTrue(save_initial_admin_hash(conn, "hash-first"))
                # Second claim must fail and preserve the original owner hash.
                self.assertFalse(save_initial_admin_hash(conn, "hash-second"))
                self.assertEqual(get_stored_admin_hash(conn), "hash-first")
            finally:
                conn.close()

    def test_customer_templates_hide_admin_zip_and_avoid_inline_scripts(self):
        templates_dir = os.path.join(BASE_DIR, "templates")
        for filename in ("base.html", "index.html"):
            with open(os.path.join(templates_dir, filename), "r", encoding="utf-8") as fh:
                content = fh.read()
            self.assertNotIn("Owner Admin", content)
            self.assertNotIn("Owner Inventory Panel", content)
            self.assertNotIn("admin.dashboard", content)
            self.assertNotIn("/admin", content)
            self.assertNotIn(".zip", content)
            self.assertNotIn("admin123", content)

        for filename in os.listdir(templates_dir):
            if not filename.endswith(".html"):
                continue
            with open(os.path.join(templates_dir, filename), "r", encoding="utf-8") as fh:
                content = fh.read()
            self.assertNotIn("style=", content, f"Inline style found in {filename}")
            self.assertNotIn("onclick=", content, f"Inline handler found in {filename}")
            self.assertNotIn("onsubmit=", content, f"Inline handler found in {filename}")

    def test_seed_categories_and_images_exist(self):
        uploads_dir = os.path.join(BASE_DIR, "static", "uploads")
        seen_names = set()
        for item in SEED_PRODUCTS:
            name, category, price, _desc, _sizes, image_fn, free_del, in_stock = item
            self.assertNotIn(name, seen_names, f"Duplicate seed name: {name}")
            seen_names.add(name)
            self.assertIn(category, CATEGORIES, f"Unknown category for {name}: {category}")
            self.assertGreaterEqual(price, 0)
            self.assertIn(free_del, (0, 1))
            self.assertIn(in_stock, (0, 1))
            if image_fn:
                self.assertTrue(
                    os.path.exists(os.path.join(uploads_dir, image_fn)),
                    f"Missing upload image for {name}: {image_fn}",
                )


if __name__ == "__main__":
    unittest.main()
