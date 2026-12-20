"""Unit tests for Flutterwave v3 Rwanda Mobile Money push, verification, and webhook helpers."""

import os
import sqlite3
import tempfile
import unittest

from auramart.db import (
    create_order,
    get_app_setting,
    get_order_by_code_and_token,
    get_order_by_gateway_tx_ref,
    init_db,
    mark_order_paid_by_gateway,
    record_gateway_charge_attempt,
    set_app_setting,
)
from auramart.payments import (
    build_airtel_ussd_code,
    build_flutterwave_tx_ref,
    build_momo_ussd_code,
    initiate_flutterwave_momo_charge,
    is_flutterwave_configured,
    is_safe_https_url,
    validate_optional_email,
    validate_rwanda_momo_phone,
    verify_flutterwave_transaction,
    verify_flutterwave_webhook_signature,
)


class PaymentGatewayUnitTests(unittest.TestCase):
    def test_validate_rwanda_momo_phone(self):
        self.assertEqual(validate_rwanda_momo_phone("+250 781 555 266"), ("0781555266", ""))
        self.assertEqual(validate_rwanda_momo_phone("0731234567"), ("0731234567", ""))
        self.assertEqual(validate_rwanda_momo_phone("250791234567"), ("0791234567", ""))
        phone, err = validate_rwanda_momo_phone("12345")
        self.assertEqual(phone, "")
        self.assertTrue(len(err) > 0)

    def test_validate_optional_email(self):
        email, err = validate_optional_email("", "owner@auramart.rw")
        self.assertEqual(email, "owner@auramart.rw")
        self.assertEqual(err, "")
        self.assertEqual(validate_optional_email("buyer@example.com"), ("buyer@example.com", ""))
        bad, err = validate_optional_email("not-an-email")
        self.assertEqual(bad, "")
        self.assertTrue(len(err) > 0)

    def test_is_safe_https_url(self):
        self.assertTrue(is_safe_https_url("https://checkout.flutterwave.com/auth/123"))
        self.assertFalse(is_safe_https_url("http://insecure.example.com/pay"))
        self.assertFalse(is_safe_https_url("javascript:alert(1)"))
        self.assertFalse(is_safe_https_url("data:text/html,hi"))

    def test_webhook_signature_fails_closed(self):
        self.assertFalse(verify_flutterwave_webhook_signature("", "secret"))
        self.assertFalse(verify_flutterwave_webhook_signature("secret", ""))
        self.assertFalse(verify_flutterwave_webhook_signature("wrong", "secret"))
        self.assertTrue(verify_flutterwave_webhook_signature("my-secret-hash", "my-secret-hash"))

    def test_is_flutterwave_configured(self):
        self.assertFalse(is_flutterwave_configured({}))
        self.assertFalse(is_flutterwave_configured({"FLW_SECRET_KEY": "   "}))
        self.assertTrue(is_flutterwave_configured({"FLW_SECRET_KEY": "FLWSECK_TEST-example"}))

    def test_build_flutterwave_tx_ref_format(self):
        ref = build_flutterwave_tx_ref("AM-1042")
        self.assertTrue(ref.startswith("AM-1042-"))
        self.assertEqual(len(ref), len("AM-1042-") + 8)

    def test_initiate_charge_sends_rwf_and_filters_unsafe_redirect(self):
        captured = {}

        def fake_request(url, method="GET", headers=None, payload=None):
            captured["url"] = url
            captured["method"] = method
            captured["headers"] = headers
            captured["payload"] = payload
            return 200, {
                "status": "success",
                "message": "Charge initiated",
                "data": {"id": 987654, "tx_ref": payload["tx_ref"], "flw_ref": "FLW-REF-1"},
                "meta": {"authorization": {"redirect": "javascript:alert(1)"}},
            }

        res = initiate_flutterwave_momo_charge(
            secret_key="FLWSECK_TEST-key",
            tx_ref="AM-1001-ABCD1234",
            amount_rwf=15000,
            phone_number="+250781555266",
            email="buyer@example.com",
            customer_name="Jean Paul",
            order_code="AM-1001",
            redirect_url="https://shop.example.com/order/AM-1001/payment-return?t=abc",
            request_fn=fake_request,
        )
        self.assertTrue(res["ok"])
        self.assertEqual(res["tx_id"], "987654")
        self.assertEqual(res["redirect_url"], "")
        self.assertEqual(captured["method"], "POST")
        self.assertEqual(captured["payload"]["currency"], "RWF")
        self.assertEqual(captured["payload"]["amount"], 15000)
        self.assertEqual(captured["payload"]["phone_number"], "0781555266")
        self.assertEqual(captured["headers"]["Authorization"], "Bearer FLWSECK_TEST-key")
        self.assertIn("type=mobile_money_rwanda", captured["url"])

    def test_verify_transaction_checks_status_currency_ref_and_amount(self):
        def ok_request(_url, method="GET", headers=None):
            return 200, {
                "status": "success",
                "data": {
                    "id": 987654,
                    "status": "successful",
                    "currency": "RWF",
                    "amount": 15000,
                    "tx_ref": "AM-1001-ABCD1234",
                    "flw_ref": "FLW-MOCK-123",
                },
            }

        good = verify_flutterwave_transaction(
            secret_key="FLWSECK_TEST-key",
            transaction_id="987654",
            expected_tx_ref="AM-1001-ABCD1234",
            expected_amount_rwf=15000,
            request_fn=ok_request,
        )
        self.assertTrue(good["verified"])
        self.assertEqual(good["flw_ref"], "FLW-MOCK-123")

        # Reject underpayment
        underpaid = verify_flutterwave_transaction(
            secret_key="FLWSECK_TEST-key",
            transaction_id="987654",
            expected_tx_ref="AM-1001-ABCD1234",
            expected_amount_rwf=20000,
            request_fn=ok_request,
        )
        self.assertFalse(underpaid["verified"])

        # Reject mismatched tx_ref
        wrong_ref = verify_flutterwave_transaction(
            secret_key="FLWSECK_TEST-key",
            transaction_id="987654",
            expected_tx_ref="AM-9999-OTHER",
            expected_amount_rwf=15000,
            request_fn=ok_request,
        )
        self.assertFalse(wrong_ref["verified"])

        # Reject non-numeric tx_id without making a request
        called = {"flag": False}

        def should_not_run(*_args, **_kwargs):
            called["flag"] = True
            return 200, {}

        bad_id = verify_flutterwave_transaction(
            secret_key="FLWSECK_TEST-key",
            transaction_id="../evil",
            expected_tx_ref="AM-1001-ABCD1234",
            expected_amount_rwf=15000,
            request_fn=should_not_run,
        )
        self.assertFalse(bad_id["verified"])
        self.assertFalse(called["flag"])

    def test_db_gateway_attempt_and_idempotent_paid_transition(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "test.db")
            init_db(db_path, seed_products=[])
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            try:
                cart = {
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
                    "has_tba_items": False,
                    "has_free_delivery": True,
                }
                checkout = {
                    "customer_name": "Aline",
                    "customer_phone": "+250781555266",
                    "delivery_method": "Delivery",
                    "neighborhood": "Kimironko",
                    "payment_method": "Pay via MTN MoMo (Now)",
                    "order_note": "",
                }
                code, token = create_order(conn, cart, checkout, "FREE Delivery across Kigali")
                order = get_order_by_code_and_token(conn, code, token)
                self.assertEqual(order["payment_status"], "Unpaid")

                tx_ref = "AM-1001-TESTREF1"
                ok = record_gateway_charge_attempt(
                    conn, order["id"], "flutterwave", tx_ref, "0781555266", "123456"
                )
                self.assertTrue(ok)

                looked_up = get_order_by_gateway_tx_ref(conn, tx_ref)
                self.assertIsNotNone(looked_up)
                self.assertEqual(looked_up["payment_status"], "Awaiting Verification")
                self.assertEqual(looked_up["gateway_tx_id"], "123456")

                first_paid = mark_order_paid_by_gateway(
                    conn, looked_up["id"], "123456", "FLW-REF-777", "flutterwave"
                )
                second_paid = mark_order_paid_by_gateway(
                    conn, looked_up["id"], "123456", "FLW-REF-777", "flutterwave"
                )
                self.assertTrue(first_paid)
                self.assertFalse(second_paid)

                final = get_order_by_code_and_token(conn, code, token)
                self.assertEqual(final["payment_status"], "Paid")
                self.assertEqual(final["status"], "Confirmed")
                self.assertEqual(final["payment_reference"], "FLW-REF-777")
            finally:
                conn.close()

    def test_ussd_fallback_still_works(self):
        self.assertEqual(build_momo_ussd_code(15000, "250781555266"), "*182*1*1*0781555266*15000#")
        self.assertEqual(build_airtel_ussd_code("+250781555266"), "*182*1*2*0781555266#")
        self.assertEqual(build_airtel_ussd_code("123"), "")

    def test_app_settings_stores_and_clears_payment_link(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "settings.db")
            init_db(db_path, seed_products=[])
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            try:
                self.assertEqual(get_app_setting(conn, "payment_link_url", ""), "")
                set_app_setting(conn, "payment_link_url", "https://flutterwave.com/pay/auramart")
                self.assertEqual(
                    get_app_setting(conn, "payment_link_url", ""),
                    "https://flutterwave.com/pay/auramart",
                )
                set_app_setting(conn, "payment_link_url", "")
                self.assertEqual(get_app_setting(conn, "payment_link_url", ""), "")
            finally:
                conn.close()


if __name__ == "__main__":
    unittest.main()
