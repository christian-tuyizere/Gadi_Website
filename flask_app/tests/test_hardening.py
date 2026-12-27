import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from auramart import create_app, otp  # noqa: E402
from auramart.db import init_db  # noqa: E402

ENV = {"BREVO_API_KEY": "k", "ADMIN_EMAIL": "a@example.com", "OTP_SENDER_EMAIL": "s@example.com"}


class HardeningTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = os.path.join(tmp.name, "t.db")
        self.app = create_app({"DATABASE_PATH": self.path, "ADMIN_PASSWORD": "correct-horse", "TESTING": True})
        self.client = self.app.test_client()

    def post(self, url, **data):
        with self.client.session_transaction() as s:
            s.setdefault("csrf_token", "t")
            data["csrf_token"] = s["csrf_token"]
        return self.client.post(url, data=data)

    def test_password_alone_is_not_enough_and_code_is_single_use(self):
        codes = []
        with mock.patch.dict(os.environ, ENV), mock.patch.object(otp, "send_email", codes.append):
            self.post("/login", email="wrong@example.com", password="correct-horse")
            self.assertEqual(codes, [])
            self.assertIn(b'name="email"', self.client.get("/login").data)
            self.post("/login", email="a@example.com", password="correct-horse")
            self.assertEqual(self.client.get("/admin").status_code, 302)
            wrong = "000000" if codes[0] != "000000" else "111111"
            self.post("/login/verify", code=wrong)
            self.assertEqual(self.client.get("/admin").status_code, 302)
            self.post("/login/verify", code=codes[0])
            self.assertEqual(self.client.get("/admin").status_code, 200)
            with self.app.app_context():
                from auramart.db import get_db
                self.assertFalse(otp.verify(get_db(), self.app.config["SECRET_KEY"], codes[0]))

    def test_incomplete_email_settings_block_sign_in(self):
        with mock.patch.dict(os.environ, {**ENV, "BREVO_API_KEY": ""}):
            self.post("/login", email="a@example.com", password="correct-horse")
            self.assertEqual(self.client.get("/admin").status_code, 302)

    def test_deleted_product_stays_deleted(self):
        import sqlite3
        conn = sqlite3.connect(self.path)
        conn.execute("DELETE FROM products WHERE id = 1")
        conn.commit()
        init_db(self.path)
        self.assertIsNone(conn.execute("SELECT 1 FROM products WHERE id = 1").fetchone())
        conn.close()


if __name__ == "__main__":
    unittest.main()
