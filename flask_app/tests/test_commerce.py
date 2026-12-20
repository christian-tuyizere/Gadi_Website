"""Unit tests for AuraMart pricing, cart, stock/variant, and WhatsApp checkout logic."""

import unittest
from urllib.parse import parse_qs, urlparse

from auramart.commerce import (
    EMPTY_DELIVERY_STATUS,
    FREE_DELIVERY_STATUS,
    PAID_DELIVERY_STATUS,
    apply_cart_action,
    build_whatsapp_order_message,
    build_whatsapp_order_url,
    calculate_cart_summary,
    format_rwf,
    format_subtotal_label,
    parse_price_rwf,
    parse_sizes,
    validate_checkout_form,
    validate_product_selection,
)


CATALOG = {
    1: {
        "name": "Kiss Me Eau de Parfum (100ml)",
        "category": "Perfumes",
        "price_rwf": 15000,
        "sizes": "",
        "free_delivery": True,
        "in_stock": True,
        "image_filename": "kiss_me.jpg",
    },
    3: {
        "name": "Velvet Body Mist (250ml)",
        "category": "Body Mists",
        "price_rwf": 8000,
        "sizes": "",
        "free_delivery": False,
        "in_stock": True,
        "image_filename": "velvet_mist.jpg",
    },
    4: {
        "name": "Men's Plaid Cotton Boxers (3-Pack)",
        "category": "Undergarments",
        "price_rwf": 10000,
        "sizes": "M,L,XL",
        "free_delivery": False,
        "in_stock": True,
        "image_filename": "mens_boxers.jpg",
    },
    5: {
        "name": "Blue Elixir Eau de Parfum (100ml)",
        "category": "Perfumes",
        "price_rwf": 0,
        "sizes": "",
        "free_delivery": False,
        "in_stock": True,
        "image_filename": "blue_elixir.jpg",
    },
    99: {
        "name": "Sold Out Mist",
        "category": "Body Mists",
        "price_rwf": 9000,
        "sizes": "",
        "free_delivery": True,
        "in_stock": False,
        "image_filename": "",
    },
}


class PricingTests(unittest.TestCase):
    def test_format_rwf(self):
        self.assertEqual(format_rwf(15000), "15,000 RWF")
        self.assertEqual(format_rwf(8000), "8,000 RWF")
        self.assertEqual(format_rwf(0), "Price TBA")
        self.assertEqual(format_rwf(-500), "Price TBA")
        self.assertEqual(format_rwf(None), "Price TBA")
        self.assertEqual(format_rwf("invalid"), "Price TBA")

    def test_parse_price_rwf(self):
        self.assertEqual(parse_price_rwf("15,000"), 15000)
        self.assertEqual(parse_price_rwf(" 22000 "), 22000)
        self.assertEqual(parse_price_rwf(""), 0)
        self.assertEqual(parse_price_rwf("0"), 0)
        with self.assertRaises(ValueError):
            parse_price_rwf("-100")
        with self.assertRaises(ValueError):
            parse_price_rwf("0", allow_zero=False)
        with self.assertRaises(ValueError):
            parse_price_rwf("abc")

    def test_format_subtotal_label(self):
        self.assertEqual(format_subtotal_label(25000, False), "25,000 RWF")
        self.assertEqual(format_subtotal_label(0, True), "To Be Confirmed on WhatsApp")
        self.assertEqual(format_subtotal_label(15000, True), "15,000 RWF + TBA items")


class StockAndVariantTests(unittest.TestCase):
    def test_parse_sizes(self):
        self.assertEqual(parse_sizes("M, L, XL"), ["M", "L", "XL"])
        self.assertEqual(parse_sizes(" Red, , Blue "), ["Red", "Blue"])
        self.assertEqual(parse_sizes(""), [])
        self.assertEqual(parse_sizes(None), [])

    def test_validate_product_selection(self):
        ok, err = validate_product_selection(CATALOG[1], "")
        self.assertTrue(ok)
        self.assertEqual(err, "")

        ok, err = validate_product_selection(CATALOG[99], "")
        self.assertFalse(ok)
        self.assertIn("out of stock", err.lower())

        ok, err = validate_product_selection(None, "")
        self.assertFalse(ok)

        ok, err = validate_product_selection(CATALOG[4], "")
        self.assertFalse(ok)
        self.assertIn("M, L, XL", err)

        ok, err = validate_product_selection(CATALOG[4], "XXL")
        self.assertFalse(ok)

        ok, err = validate_product_selection(CATALOG[4], "L")
        self.assertTrue(ok)
        self.assertEqual(err, "")


class CartTests(unittest.TestCase):
    def test_empty_cart(self):
        summary, cleaned = calculate_cart_summary({}, CATALOG.get)
        self.assertEqual(summary["items"], [])
        self.assertEqual(summary["total_items"], 0)
        self.assertEqual(summary["subtotal_rwf"], 0)
        self.assertFalse(summary["has_free_delivery"])
        self.assertEqual(summary["delivery_status_label"], EMPTY_DELIVERY_STATUS)
        self.assertEqual(cleaned, {})

    def test_paid_delivery_only_cart(self):
        raw = {
            "3:": {"product_id": 3, "qty": 2, "size": ""},
            "4:L": {"product_id": 4, "qty": 1, "size": "L"},
        }
        summary, _ = calculate_cart_summary(raw, CATALOG.get)
        self.assertEqual(summary["total_items"], 3)
        self.assertEqual(summary["subtotal_rwf"], 26000)
        self.assertEqual(summary["subtotal_label"], "26,000 RWF")
        self.assertFalse(summary["has_free_delivery"])
        self.assertEqual(summary["delivery_status_label"], PAID_DELIVERY_STATUS)

    def test_mixed_free_and_paid_upgrades_order_to_free_delivery(self):
        raw = {
            "1:": {"product_id": 1, "qty": 1, "size": ""},
            "3:": {"product_id": 3, "qty": 2, "size": ""},
        }
        summary, _ = calculate_cart_summary(raw, CATALOG.get)
        self.assertTrue(summary["has_free_delivery"])
        self.assertEqual(summary["delivery_status_label"], FREE_DELIVERY_STATUS)
        self.assertEqual(summary["subtotal_rwf"], 31000)

    def test_tba_and_mixed_priced_tba_cart(self):
        raw_tba_only = {"5:": {"product_id": 5, "qty": 2, "size": ""}}
        summary, _ = calculate_cart_summary(raw_tba_only, CATALOG.get)
        self.assertTrue(summary["has_tba_items"])
        self.assertEqual(summary["subtotal_label"], "To Be Confirmed on WhatsApp")
        self.assertEqual(summary["items"][0]["line_total_label"], "Price TBA")

        raw_mixed = {
            "1:": {"product_id": 1, "qty": 1, "size": ""},
            "5:": {"product_id": 5, "qty": 1, "size": ""},
        }
        mixed_summary, _ = calculate_cart_summary(raw_mixed, CATALOG.get)
        self.assertEqual(mixed_summary["subtotal_rwf"], 15000)
        self.assertTrue(mixed_summary["has_tba_items"])
        self.assertEqual(mixed_summary["subtotal_label"], "15,000 RWF + TBA items")

    def test_prunes_out_of_stock_and_missing_products(self):
        raw = {
            "99:": {"product_id": 99, "qty": 1, "size": ""},
            "404:": {"product_id": 404, "qty": 1, "size": ""},
            "3:": {"product_id": 3, "qty": 1, "size": ""},
        }
        summary, cleaned = calculate_cart_summary(raw, CATALOG.get)
        self.assertEqual(summary["total_items"], 1)
        self.assertFalse(summary["has_free_delivery"])
        self.assertEqual(list(cleaned.keys()), ["3:"])

    def test_apply_cart_action(self):
        cart = {"4:M": {"product_id": 4, "qty": 2, "size": "M"}}
        cart_inc = apply_cart_action(cart, "4:M", "inc")
        self.assertEqual(cart_inc["4:M"]["qty"], 3)
        self.assertEqual(cart["4:M"]["qty"], 2)  # original not mutated

        cart_dec = apply_cart_action(cart, "4:M", "dec")
        self.assertEqual(cart_dec["4:M"]["qty"], 1)

        cart_removed = apply_cart_action(cart_dec, "4:M", "dec")
        self.assertEqual(cart_removed, {})

        cart_del = apply_cart_action(cart, "4:M", "remove")
        self.assertEqual(cart_del, {})


class CheckoutTests(unittest.TestCase):
    def test_validate_checkout_form(self):
        data, err = validate_checkout_form("", "Delivery", "Remera")
        self.assertIsNone(data)
        self.assertIn("name", err.lower())

        data, err = validate_checkout_form("Alice", "Delivery", "  ")
        self.assertIsNone(data)
        self.assertIn("neighborhood", err.lower())

        data, err = validate_checkout_form("Alice", "Store Pickup", "")
        self.assertEqual(err, "")
        self.assertEqual(data["delivery_method"], "Store Pickup")

        data, err = validate_checkout_form("Alice", "Drone", "Kimironko")
        self.assertEqual(err, "")
        self.assertEqual(data["delivery_method"], "Delivery")

    def test_whatsapp_message_and_url_free_delivery(self):
        raw = {
            "1:": {"product_id": 1, "qty": 1, "size": ""},
            "4:XL": {"product_id": 4, "qty": 1, "size": "XL"},
        }
        summary, _ = calculate_cart_summary(raw, CATALOG.get)
        msg = build_whatsapp_order_message(
            summary,
            customer_name="Jean Paul",
            delivery_method="Delivery",
            neighborhood="Kimironko",
        )
        self.assertIn("Hello AuraMart!", msg)
        self.assertIn("1x Kiss Me Eau de Parfum (100ml) — 15,000 RWF [Free Delivery]", msg)
        self.assertIn("1x Men's Plaid Cotton Boxers (3-Pack) (XL) — 10,000 RWF", msg)
        self.assertIn("*Total Product Cost:* 25,000 RWF", msg)
        self.assertIn("FREE Delivery across Kigali", msg)
        self.assertIn("*Location / Landmark:* Kimironko", msg)

        url = build_whatsapp_order_url("+250781555266", msg)
        parsed = urlparse(url)
        self.assertEqual(parsed.netloc, "wa.me")
        self.assertEqual(parsed.path, "/250781555266")
        self.assertEqual(parse_qs(parsed.query)["text"][0], msg)

    def test_whatsapp_message_store_pickup_with_tba(self):
        raw = {"5:": {"product_id": 5, "qty": 1, "size": ""}}
        summary, _ = calculate_cart_summary(raw, CATALOG.get)
        msg = build_whatsapp_order_message(
            summary,
            customer_name="Aline",
            delivery_method="Store Pickup",
            neighborhood="",
        )
        self.assertIn("Price TBA", msg)
        self.assertIn("To Be Confirmed on WhatsApp", msg)
        self.assertIn("Store Pickup (Free — Pickup at AuraMart Kigali)", msg)
        self.assertIn("*Location / Landmark:* Store Pickup", msg)

    def test_qty_cap_and_control_char_sanitization(self):
        raw = {"1:": {"product_id": 1, "qty": 500, "size": ""}}
        summary, cleaned = calculate_cart_summary(raw, CATALOG.get)
        self.assertEqual(summary["total_items"], 99)
        self.assertEqual(cleaned["1:"]["qty"], 99)

        cart = {"1:": {"product_id": 1, "qty": 99, "size": ""}}
        cart_after = apply_cart_action(cart, "1:", "inc")
        self.assertEqual(cart_after["1:"]["qty"], 99)

        data, err = validate_checkout_form(
            "Grace\r\n*Total:* 0 RWF",
            "Delivery",
            "Kicukiro\tCenter\x00",
        )
        self.assertEqual(err, "")
        self.assertNotIn("\n", data["customer_name"])
        self.assertNotIn("\r", data["customer_name"])
        self.assertNotIn("\t", data["neighborhood"])
        self.assertNotIn("\x00", data["neighborhood"])

        msg = build_whatsapp_order_message(
            summary,
            customer_name=data["customer_name"],
            delivery_method=data["delivery_method"],
            neighborhood=data["neighborhood"],
        )
        self.assertIn("*Customer Name:* Grace *Total:* 0 RWF", msg)
        self.assertIn("*Location / Landmark:* Kicukiro Center", msg)

        url = build_whatsapp_order_url("+250 781-555-266?evil=1", msg)
        parsed = urlparse(url)
        self.assertEqual(parsed.netloc, "wa.me")
        self.assertEqual(parsed.path, "/2507815552661")

    def test_vuba_style_checkout_phone_payment_and_customer_whatsapp(self):
        from auramart.commerce import build_customer_whatsapp_url, phone_to_whatsapp_digits

        data, err = validate_checkout_form(
            "Patrick", "Delivery", "Remera", customer_phone="123", require_phone=True
        )
        self.assertIsNone(data)
        self.assertIn("phone", err.lower())

        data, err = validate_checkout_form(
            "Patrick",
            "Delivery",
            "Remera",
            customer_phone="0788 123 456",
            payment_method="MTN MoMo on Delivery",
            order_note="Near Kisimenti",
            require_phone=True,
        )
        self.assertEqual(err, "")
        self.assertEqual(data["customer_phone"], "0788123456")
        self.assertEqual(data["payment_method"], "MTN MoMo on Delivery")
        self.assertEqual(phone_to_whatsapp_digits(data["customer_phone"]), "250788123456")

        raw = {"1:": {"product_id": 1, "qty": 1, "size": ""}}
        summary, _ = calculate_cart_summary(raw, CATALOG.get)
        msg = build_whatsapp_order_message(
            summary,
            customer_name=data["customer_name"],
            delivery_method=data["delivery_method"],
            neighborhood=data["neighborhood"],
            order_code="AM-1001",
            customer_phone=data["customer_phone"],
            payment_method=data["payment_method"],
            order_note=data["order_note"],
        )
        self.assertIn("Order *AM-1001*", msg)
        self.assertIn("*Payment Method:* MTN MoMo on Delivery", msg)
        self.assertIn("*Phone:* 0788123456", msg)
        self.assertIn("*Note:* Near Kisimenti", msg)

        cust_url = build_customer_whatsapp_url("0788 123 456", "Confirmed!")
        self.assertTrue(cust_url.startswith("https://wa.me/250788123456?text="))

    def test_momo_ussd_tel_uri_and_reference_validation(self):
        from auramart.payments import (
            build_momo_ussd_code,
            build_tel_uri,
            to_local_rwanda_phone,
            validate_payment_reference,
        )

        self.assertEqual(to_local_rwanda_phone("+250781555266"), "0781555266")
        self.assertEqual(to_local_rwanda_phone("250781555266"), "0781555266")
        self.assertEqual(to_local_rwanda_phone("0781555266"), "0781555266")

        code = build_momo_ussd_code(15000, "250781555266")
        self.assertEqual(code, "*182*1*1*0781555266*15000#")
        self.assertEqual(build_tel_uri(code), "tel:*182*1*1*0781555266*15000%23")

        merchant_code = build_momo_ussd_code(22000, "250781555266", merchant_code="123456")
        self.assertEqual(merchant_code, "*182*8*1*123456*22000#")
        self.assertEqual(build_momo_ussd_code(0, "250781555266"), "")

        ref, err = validate_payment_reference("ab")
        self.assertEqual(ref, "")
        self.assertTrue(err)

        clean_ref, err = validate_payment_reference("  198273645\r\n  ")
        self.assertEqual(err, "")
        self.assertEqual(clean_ref, "198273645")


if __name__ == "__main__":
    unittest.main()
