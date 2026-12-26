"""End-to-end Flask route tests (run after installing requirements.txt)."""

import os
import tempfile
import unittest

try:
    import flask  # noqa: F401

    HAS_FLASK = True
except ImportError:
    HAS_FLASK = False


@unittest.skipUnless(HAS_FLASK, "Install Flask dependencies from requirements.txt to run route tests.")
class FlaskRouteTests(unittest.TestCase):
    def setUp(self):
        from auramart import create_app
        from auramart.security import reset_login_attempts

        reset_login_attempts()
        self.tmpdir = tempfile.TemporaryDirectory()
        self.app = create_app(
            {
                "TESTING": True,
                "SECRET_KEY": "test-secret-key",
                "ADMIN_PASSWORD": "owner-password",
                "DATABASE_PATH": os.path.join(self.tmpdir.name, "routes.db"),
                "UPLOAD_FOLDER": os.path.join(self.tmpdir.name, "uploads"),
                "SHOP_WHATSAPP": "250781555266",
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.tmpdir.cleanup()

    def _get_csrf(self):
        self.client.get("/")
        with self.client.session_transaction() as sess:
            return sess["csrf_token"]

    def test_storefront_filters_and_cart_checkout_flow(self):
        resp = self.client.get("/?category=Perfumes")
        self.assertEqual(resp.status_code, 200)
        self.assertIn(b"Kiss Me Eau de Parfum", resp.data)
        self.assertNotIn(b"Owner Admin", resp.data)
        self.assertNotIn(b".zip", resp.data)
        self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(resp.headers.get("X-Frame-Options"), "SAMEORIGIN")
        self.assertIn("script-src 'self'", resp.headers.get("Content-Security-Policy", ""))

        csrf = self._get_csrf()

        # Missing CSRF is rejected
        bad_csrf = self.client.post(
            "/cart/add",
            json={"product_id": 1, "qty": 1, "size": ""},
            headers={"Accept": "application/json"},
        )
        self.assertEqual(bad_csrf.status_code, 403)

        # Missing required size on boxers is rejected
        missing_size = self.client.post(
            "/cart/add",
            json={"product_id": 4, "qty": 1, "size": ""},
            headers={"Accept": "application/json", "X-CSRF-Token": csrf},
        )
        self.assertEqual(missing_size.status_code, 400)

        # Valid add upgrades cart to free delivery when free item is present
        add_paid = self.client.post(
            "/cart/add",
            json={"product_id": 4, "qty": 1, "size": "L"},
            headers={"Accept": "application/json", "X-CSRF-Token": csrf},
        )
        self.assertEqual(add_paid.status_code, 200)
        self.assertFalse(add_paid.get_json()["has_free_delivery"])

        add_free = self.client.post(
            "/cart/add",
            json={"product_id": 1, "qty": 1, "size": ""},
            headers={"Accept": "application/json", "X-CSRF-Token": csrf},
        )
        self.assertEqual(add_free.status_code, 200)
        data = add_free.get_json()
        self.assertTrue(data["has_free_delivery"])
        self.assertEqual(data["subtotal_rwf"], 22000)

        # Checkout saves order locally, clears cart, and opens tracking page with MoMo dial + wa.me link
        checkout = self.client.post(
            "/checkout",
            data={
                "csrf_token": csrf,
                "customer_name": "Eric",
                "customer_phone": "0788 123 456",
                "delivery_method": "Delivery",
                "neighborhood": "Remera",
                "payment_method": "Pay via MTN MoMo (Now)",
                "order_note": "Near Kisimenti",
            },
            follow_redirects=False,
        )
        self.assertEqual(checkout.status_code, 302)
        order_location = checkout.headers["Location"]
        self.assertTrue(order_location.startswith("/order/AM-"))
        token = order_location.split("t=")[1]

        order_page = self.client.get(order_location)
        self.assertEqual(order_page.status_code, 200)
        self.assertIn(b"tel:*182*1*1*0781555266*22000%23", order_page.data)
        self.assertIn(b"https://wa.me/250781555266?text=", order_page.data)
        self.assertIn(b"Send Order on WhatsApp", order_page.data)
        self.assertIn(b"Order Placed", order_page.data)
        self.assertIn("form-action 'self';", order_page.headers.get("Content-Security-Policy", ""))

        # Customer submits MoMo transaction reference -> Awaiting Verification (never auto-Paid)
        proof_resp = self.client.post(
            order_location.split("?")[0] + "/payment-proof",
            data={
                "csrf_token": csrf,
                "t": token,
                "payment_reference": "MOMO-556677",
                "payment_phone": "0788 123 456",
            },
            follow_redirects=True,
        )
        self.assertEqual(proof_resp.status_code, 200)
        self.assertIn(b"Awaiting Verification", proof_resp.data)
        self.assertIn(b"Send Payment Proof on WhatsApp", proof_resp.data)

        # Wrong tracking token is rejected with 404
        bad_token_path = order_location.split("?")[0] + "?t=wrong-token"
        self.assertEqual(self.client.get(bad_token_path).status_code, 404)

        cart_after = self.client.get("/cart/data").get_json()
        self.assertEqual(cart_after["total_items"], 0)

    def test_admin_login_price_stock_upload_and_post_logout(self):
        import io

        unauth = self.client.get("/admin", follow_redirects=False)
        self.assertEqual(unauth.status_code, 302)

        csrf = self._get_csrf()
        login_resp = self.client.post(
            "/login",
            data={"csrf_token": csrf, "password": "owner-password"},
            follow_redirects=False,
        )
        self.assertEqual(login_resp.status_code, 302)

        # Session rotates on login, so read fresh CSRF token.
        with self.client.session_transaction() as sess:
            admin_csrf = sess["csrf_token"]
        self.assertNotEqual(admin_csrf, csrf)

        update_resp = self.client.post(
            "/admin/update-price/5",
            data={"csrf_token": admin_csrf, "price_rwf": "19500"},
            follow_redirects=False,
        )
        self.assertEqual(update_resp.status_code, 302)

        toggle_stock = self.client.post(
            "/admin/toggle-stock/1",
            data={"csrf_token": admin_csrf},
            follow_redirects=False,
        )
        self.assertEqual(toggle_stock.status_code, 302)

        # Out-of-stock item cannot be added to bag
        add_oos = self.client.post(
            "/cart/add",
            json={"product_id": 1, "qty": 1, "size": ""},
            headers={"Accept": "application/json", "X-CSRF-Token": admin_csrf},
        )
        self.assertEqual(add_oos.status_code, 400)

        # Spoofed non-image upload with .png extension is rejected
        bad_upload = self.client.post(
            "/admin/add",
            data={
                "csrf_token": admin_csrf,
                "name": "Bad Upload Item",
                "category": "Perfumes",
                "price_rwf": "15000",
                "image": (io.BytesIO(b"not a real png file"), "fake.png"),
            },
            content_type="multipart/form-data",
            follow_redirects=True,
        )
        self.assertIn(b"not a valid PNG, JPG, or WEBP image", bad_upload.data)

        # GET /logout is not allowed; POST /logout requires CSRF
        self.assertEqual(self.client.get("/logout").status_code, 405)
        logout_resp = self.client.post(
            "/logout",
            data={"csrf_token": admin_csrf},
            follow_redirects=False,
        )
        self.assertEqual(logout_resp.status_code, 302)
        self.assertEqual(self.client.get("/admin", follow_redirects=False).status_code, 302)

    def test_first_run_setup_and_login_rate_limiting(self):
        from auramart import create_app
        from auramart.security import reset_login_attempts

        reset_login_attempts()
        with tempfile.TemporaryDirectory() as tmpdir:
            setup_app = create_app(
                {
                    "TESTING": True,
                    "SECRET_KEY": "setup-secret",
                    "ADMIN_PASSWORD": "",
                    "DATABASE_PATH": os.path.join(tmpdir, "setup.db"),
                    "UPLOAD_FOLDER": os.path.join(tmpdir, "uploads"),
                }
            )
            client = setup_app.test_client()
            page = client.get("/login")
            self.assertEqual(page.status_code, 200)
            self.assertIn(b"Create Owner Password", page.data)

            with client.session_transaction() as sess:
                csrf = sess["csrf_token"]

            claim = client.post(
                "/login",
                data={
                    "csrf_token": csrf,
                    "password": "my-strong-password-1",
                    "confirm_password": "my-strong-password-1",
                },
                follow_redirects=False,
            )
            self.assertEqual(claim.status_code, 302)

            with client.session_transaction() as sess:
                admin_csrf = sess["csrf_token"]
            client.post("/logout", data={"csrf_token": admin_csrf})

            login_page = client.get("/login")
            self.assertNotIn(b"Create Owner Password", login_page.data)
            with client.session_transaction() as sess:
                next_csrf = sess["csrf_token"]

            for _ in range(5):
                bad = client.post(
                    "/login",
                    data={"csrf_token": next_csrf, "password": "wrong-password"},
                )
                self.assertEqual(bad.status_code, 401)

            locked = client.post(
                "/login",
                data={"csrf_token": next_csrf, "password": "my-strong-password-1"},
            )
            self.assertEqual(locked.status_code, 429)


if __name__ == "__main__":
    unittest.main()
