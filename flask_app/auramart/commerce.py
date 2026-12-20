"""Pure domain logic for AuraMart pricing, cart calculations, stock validation, and WhatsApp checkout."""

import re
from urllib.parse import quote

FREE_DELIVERY_STATUS = "FREE Delivery (Qualified item in cart)"
PAID_DELIVERY_STATUS = (
    "Delivery Available — Buyer pays rider transport fee upon arrival"
)
EMPTY_DELIVERY_STATUS = "Add items to calculate Kigali delivery options"
VALID_DELIVERY_METHODS = {"Delivery", "Store Pickup"}
VALID_PAYMENT_METHODS = (
    "Pay via MTN MoMo (Now)",
    "Pay via Airtel Money (Now)",
    "MTN MoMo on Delivery",
    "Airtel Money on Delivery",
    "Cash on Delivery",
    "Confirm on WhatsApp",
)
ORDER_STATUSES = (
    "Pending",
    "Confirmed",
    "Out for Delivery",
    "Delivered",
    "Cancelled",
)
ORDER_PROGRESS_STEPS = (
    "Pending",
    "Confirmed",
    "Out for Delivery",
    "Delivered",
)
KIGALI_AREAS = (
    "Remera",
    "Kimironko",
    "Kacyiru",
    "Nyarutarama",
    "Gisozi",
    "Kicukiro",
    "Nyamirambo",
    "Kanombe",
    "Kibagabaga",
    "Nyabugogo",
    "Gikondo",
    "CBD / Town",
)
MAX_QTY_PER_ITEM = 99
MAX_TEXT_FIELD_LEN = 120


def _sanitize_line(text, max_len=MAX_TEXT_FIELD_LEN):
    """Strip control characters and collapse whitespace for safe WhatsApp text output."""
    cleaned = re.sub(r"[\r\n\t\x00-\x1f\x7f]+", " ", str(text or "")).strip()
    return cleaned[:max_len]


def parse_sizes(raw_sizes):
    """Split comma-separated size/option string into a clean list of non-empty labels."""
    if not raw_sizes:
        return []
    return [part.strip()[:40] for part in str(raw_sizes).split(",") if part.strip()][:20]


def parse_price_rwf(raw_price, allow_zero=True):
    """Parse an RWF price string into a validated integer. Raises ValueError if invalid."""
    if raw_price is None:
        return 0 if allow_zero else _raise_invalid_price(allow_zero)

    cleaned = str(raw_price).replace(",", "").strip()
    if cleaned == "":
        if allow_zero:
            return 0
        return _raise_invalid_price(allow_zero)

    value = int(cleaned)
    if value > 100_000_000:
        raise ValueError("Price exceeds maximum allowed value.")
    if allow_zero and value < 0:
        return _raise_invalid_price(allow_zero)
    if not allow_zero and value <= 0:
        return _raise_invalid_price(allow_zero)
    return value


def _raise_invalid_price(allow_zero):
    if allow_zero:
        raise ValueError("Price must be a non-negative whole number in RWF (use 0 for Price TBA).")
    raise ValueError("Price must be a positive whole number in RWF.")


def format_rwf(amount):
    """Format an RWF amount with comma separators, or 'Price TBA' when <= 0 or invalid."""
    try:
        value = int(amount)
    except (TypeError, ValueError):
        return "Price TBA"
    if value <= 0:
        return "Price TBA"
    return f"{value:,} RWF"


def format_subtotal_label(subtotal_rwf, has_tba_items):
    """Produce a transparent cart total label handling priced, TBA, and mixed bags."""
    numeric_total = int(subtotal_rwf or 0)
    if numeric_total <= 0 and has_tba_items:
        return "To Be Confirmed on WhatsApp"
    formatted = f"{numeric_total:,} RWF"
    if has_tba_items:
        return f"{formatted} + TBA items"
    return formatted


def compute_delivery_status(items, has_free_delivery):
    """Return the cart-level Kigali delivery banner copy."""
    if not items:
        return EMPTY_DELIVERY_STATUS
    if has_free_delivery:
        return FREE_DELIVERY_STATUS
    return PAID_DELIVERY_STATUS


def build_delivery_agreement(delivery_method, has_free_delivery, shop_name="AuraMart"):
    """Return the checkout delivery agreement line for the WhatsApp order message."""
    if delivery_method == "Store Pickup":
        return f"Store Pickup (Free — Pickup at {shop_name} Kigali)"
    if has_free_delivery:
        return "FREE Delivery across Kigali (Qualified item in cart)"
    return PAID_DELIVERY_STATUS


def validate_product_selection(product, selected_size):
    """Validate stock availability and required option/size selection before adding to cart."""
    if not product or not product["in_stock"]:
        return False, "This item is currently out of stock."

    available_sizes = parse_sizes(product["sizes"])
    if available_sizes and selected_size not in available_sizes:
        return (
            False,
            f"Please select an option/size ({', '.join(available_sizes)}) before adding to bag.",
        )

    return True, ""


def apply_cart_action(raw_cart, cart_key, action):
    """Mutate a copy of the session cart dictionary for inc/dec/remove actions."""
    cart = {k: dict(v) for k, v in (raw_cart or {}).items()}
    if cart_key not in cart:
        return cart

    if action == "inc":
        current_qty = max(1, int(cart[cart_key].get("qty", 1)))
        cart[cart_key]["qty"] = min(MAX_QTY_PER_ITEM, current_qty + 1)
    elif action == "dec":
        current_qty = int(cart[cart_key].get("qty", 1))
        if current_qty > 1:
            cart[cart_key]["qty"] = current_qty - 1
        else:
            del cart[cart_key]
    elif action == "remove":
        del cart[cart_key]

    return cart


def calculate_cart_summary(raw_cart, fetch_product):
    """Compute a normalized cart summary and cleaned cart dict without Flask globals."""
    if not raw_cart:
        return (
            {
                "items": [],
                "total_items": 0,
                "subtotal_rwf": 0,
                "has_tba_items": False,
                "subtotal_label": "0 RWF",
                "has_free_delivery": False,
                "delivery_status_label": EMPTY_DELIVERY_STATUS,
            },
            {},
        )

    items = []
    cleaned_cart = {}
    subtotal_rwf = 0
    total_items = 0
    has_free_delivery = False
    has_tba_items = False

    for key, entry in raw_cart.items():
        try:
            product_id = int(entry.get("product_id"))
            qty = min(MAX_QTY_PER_ITEM, max(1, int(entry.get("qty", 1))))
            size = _sanitize_line(entry.get("size", ""), max_len=40)
        except (TypeError, ValueError, AttributeError):
            continue

        product = fetch_product(product_id)
        if not product or not bool(product["in_stock"]):
            continue

        unit_price = int(product["price_rwf"] or 0)
        if unit_price <= 0:
            has_tba_items = True
            line_total = 0
        else:
            line_total = unit_price * qty
            subtotal_rwf += line_total

        total_items += qty
        is_free = bool(product["free_delivery"])
        if is_free:
            has_free_delivery = True

        cleaned_cart[key] = {"product_id": product_id, "qty": qty, "size": size}
        items.append(
            {
                "key": key,
                "product_id": product_id,
                "name": product["name"],
                "category": product["category"],
                "price_rwf": unit_price,
                "unit_price_label": format_rwf(unit_price),
                "qty": qty,
                "size": size,
                "line_total": line_total,
                "line_total_label": format_rwf(line_total),
                "free_delivery": is_free,
                "image_filename": product["image_filename"],
            }
        )

    summary = {
        "items": items,
        "total_items": total_items,
        "subtotal_rwf": subtotal_rwf,
        "has_tba_items": has_tba_items,
        "subtotal_label": format_subtotal_label(subtotal_rwf, has_tba_items),
        "has_free_delivery": has_free_delivery,
        "delivery_status_label": compute_delivery_status(items, has_free_delivery),
    }
    return summary, cleaned_cart


def normalize_phone(raw_phone):
    """Clean a phone number to optional '+' followed by digits, max 16 chars."""
    text = _sanitize_line(raw_phone, max_len=24)
    has_plus = text.startswith("+")
    digits = re.sub(r"\D", "", text)
    if not digits:
        return ""
    return f"+{digits}" if has_plus else digits


def phone_to_whatsapp_digits(raw_phone):
    """Convert a Rwandan local phone number (07...) or intl number into wa.me digits."""
    digits = re.sub(r"\D", "", str(raw_phone or ""))
    if len(digits) == 10 and digits.startswith("07"):
        return "250" + digits[1:]
    if len(digits) == 9 and digits.startswith("7"):
        return "250" + digits
    return digits


def validate_checkout_form(
    customer_name,
    delivery_method,
    neighborhood,
    customer_phone="",
    payment_method="",
    order_note="",
    require_phone=False,
):
    """Validate and normalize customer checkout fields."""
    name = _sanitize_line(customer_name, max_len=80)
    method = _sanitize_line(delivery_method or "Delivery", max_len=20)
    area = _sanitize_line(neighborhood, max_len=120)
    phone = normalize_phone(customer_phone)
    payment = _sanitize_line(payment_method or VALID_PAYMENT_METHODS[0], max_len=40)
    note = _sanitize_line(order_note, max_len=240)

    if not name:
        return None, "Please enter your full name to complete your order."

    phone_digits = re.sub(r"\D", "", phone)
    if require_phone and (len(phone_digits) < 9 or len(phone_digits) > 15):
        return None, "Please enter a valid phone number (e.g., 0788 123 456)."
    if phone and (len(phone_digits) < 9 or len(phone_digits) > 15):
        return None, "Please enter a valid phone number (e.g., 0788 123 456)."

    if method not in VALID_DELIVERY_METHODS:
        method = "Delivery"

    if method == "Delivery" and not area:
        return None, "Please enter your Kigali neighborhood or landmark for delivery."

    if payment not in VALID_PAYMENT_METHODS:
        payment = VALID_PAYMENT_METHODS[0]

    return {
        "customer_name": name,
        "customer_phone": phone,
        "delivery_method": method,
        "neighborhood": area,
        "payment_method": payment,
        "order_note": note,
    }, ""


def build_whatsapp_order_message(
    cart_summary,
    customer_name,
    delivery_method,
    neighborhood,
    shop_name="AuraMart",
    order_code="",
    customer_phone="",
    payment_method="",
    order_note="",
    payment_status="",
    payment_reference="",
):
    """Format a structured WhatsApp order receipt matching AuraMart delivery rules."""
    safe_shop = _sanitize_line(shop_name, max_len=60)
    safe_name = _sanitize_line(customer_name, max_len=80)
    safe_area = _sanitize_line(neighborhood, max_len=120)
    safe_code = _sanitize_line(order_code, max_len=24)
    safe_phone = _sanitize_line(customer_phone, max_len=24)
    safe_payment = _sanitize_line(payment_method, max_len=40)
    safe_note = _sanitize_line(order_note, max_len=240)
    safe_pay_status = _sanitize_line(payment_status, max_len=40)
    safe_pay_ref = _sanitize_line(payment_reference, max_len=60)

    header = f"Hello {safe_shop}! I would like to place an order:"
    if safe_code:
        header = f"Hello {safe_shop}! Order *{safe_code}*:"

    lines = [
        header,
        "",
        "*Order Items:*",
    ]
    for idx, item in enumerate(cart_summary["items"], start=1):
        size_part = f" ({item['size']})" if item["size"] else ""
        free_tag = " [Free Delivery]" if item["free_delivery"] else ""
        lines.append(
            f"{idx}. {item['qty']}x {item['name']}{size_part} — {item['line_total_label']}{free_tag}"
        )

    lines.append("")
    lines.append(f"*Total Product Cost:* {cart_summary['subtotal_label']}")

    delivery_agreement = cart_summary.get("delivery_agreement") or build_delivery_agreement(
        delivery_method, cart_summary["has_free_delivery"], shop_name=safe_shop
    )
    location_line = "Store Pickup" if delivery_method == "Store Pickup" else safe_area

    lines.append(f"*Delivery & Transport Agreement:* {delivery_agreement}")
    if safe_payment:
        lines.append(f"*Payment Method:* {safe_payment}")
    if safe_pay_status:
        lines.append(f"*Payment Status:* {safe_pay_status}")
    if safe_pay_ref:
        lines.append(f"*MoMo Ref / Transaction ID:* {safe_pay_ref}")
    lines.append(f"*Customer Name:* {safe_name}")
    if safe_phone:
        lines.append(f"*Phone:* {safe_phone}")
    lines.append(f"*Delivery Method:* {delivery_method}")
    lines.append(f"*Location / Landmark:* {location_line}")
    if safe_note:
        lines.append(f"*Note:* {safe_note}")
    return "\n".join(lines)


def build_whatsapp_order_url(shop_whatsapp, message):
    """Build a properly URL-encoded wa.me checkout link with digits-only phone validation."""
    digits = re.sub(r"\D", "", str(shop_whatsapp or ""))
    return f"https://wa.me/{digits}?text={quote(message)}"


def build_customer_whatsapp_url(customer_phone, message):
    """Build a wa.me link to message a customer using Rwandan or international number format."""
    digits = phone_to_whatsapp_digits(customer_phone)
    return f"https://wa.me/{digits}?text={quote(message)}"
