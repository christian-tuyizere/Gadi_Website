"""Public storefront, shopping bag, and WhatsApp checkout routes."""

import time

from flask import (
    Blueprint,
    current_app,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from ..commerce import (
    KIGALI_AREAS,
    MAX_QTY_PER_ITEM,
    ORDER_PROGRESS_STEPS,
    VALID_PAYMENT_METHODS,
    apply_cart_action,
    build_delivery_agreement,
    build_whatsapp_order_message,
    build_whatsapp_order_url,
    calculate_cart_summary,
    normalize_phone,
    validate_checkout_form,
    validate_product_selection,
)
from ..db import (
    create_order,
    get_app_setting,
    get_db,
    get_order_by_code_and_token,
    get_order_by_gateway_tx_ref,
    mark_order_paid_by_gateway,
    record_gateway_charge_attempt,
    row_to_product,
    submit_order_payment_reference,
)
from ..payments import (
    build_airtel_ussd_code,
    build_flutterwave_tx_ref,
    build_momo_ussd_code,
    build_tel_uri,
    initiate_flutterwave_momo_charge,
    is_flutterwave_configured,
    is_safe_https_url,
    validate_optional_email,
    validate_payment_reference,
    validate_rwanda_momo_phone,
    verify_flutterwave_transaction,
    verify_flutterwave_webhook_signature,
)
from ..security import get_client_ip, verify_csrf

bp = Blueprint("storefront", __name__)


def build_session_cart_summary():
    """Load the active Flask session cart, pruning stale/out-of-stock items."""
    raw_cart = session.get("cart", {})
    db = get_db()

    def fetch_product(product_id):
        row = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        return dict(row) if row else None

    summary, cleaned_cart = calculate_cart_summary(raw_cart, fetch_product)
    if cleaned_cart != raw_cart:
        session["cart"] = cleaned_cart
        session.modified = True
    return summary


def _wants_json():
    return "application/json" in request.headers.get("Accept", "") or request.is_json


@bp.route("/")
def index():
    categories = current_app.config["CATEGORIES"]
    category = request.args.get("category", "All").strip()
    search_query = request.args.get("q", "").strip()[:100]

    db = get_db()
    count_rows = db.execute(
        "SELECT category, COUNT(*) AS total FROM products GROUP BY category"
    ).fetchall()
    category_counts = {"All": sum(row["total"] for row in count_rows)}
    for row in count_rows:
        category_counts[row["category"]] = row["total"]

    sql = "SELECT * FROM products WHERE 1=1"
    params = []

    if category and category != "All" and category in categories:
        sql += " AND category = ?"
        params.append(category)
    else:
        category = "All"

    if search_query:
        sql += " AND (name LIKE ? OR description LIKE ? OR category LIKE ?)"
        like_term = f"%{search_query}%"
        params.extend([like_term, like_term, like_term])

    sql += " ORDER BY in_stock DESC, free_delivery DESC, id ASC"
    rows = db.execute(sql, params).fetchall()
    products = [row_to_product(row) for row in rows]

    return render_template(
        "index.html",
        products=products,
        active_category=category,
        category_counts=category_counts,
        search_query=search_query,
        cart=build_session_cart_summary(),
        kigali_areas=KIGALI_AREAS,
        payment_methods=VALID_PAYMENT_METHODS,
    )


@bp.route("/cart/data")
def cart_data():
    return jsonify(build_session_cart_summary())


@bp.route("/cart/add", methods=["POST"])
def add_to_cart():
    wants_json = _wants_json()
    if not verify_csrf():
        if wants_json:
            return jsonify({"error": "Session expired. Please refresh the page."}), 403
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("storefront.index"))

    payload = request.get_json(silent=True) if request.is_json else request.form
    try:
        product_id = int(payload.get("product_id"))
        qty = min(MAX_QTY_PER_ITEM, max(1, int(payload.get("qty", 1))))
    except (TypeError, ValueError, AttributeError):
        if wants_json:
            return jsonify({"error": "Invalid product selection."}), 400
        flash("Invalid product selection.", "error")
        return redirect(url_for("storefront.index"))

    selected_size = str(payload.get("size", "")).strip()[:40]
    db = get_db()
    product = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
    valid, error_msg = validate_product_selection(
        dict(product) if product else None, selected_size
    )
    if not valid:
        if wants_json:
            return jsonify({"error": error_msg}), 400
        flash(error_msg, "error")
        return redirect(url_for("storefront.index"))

    cart = dict(session.get("cart", {}))
    cart_key = f"{product_id}:{selected_size}"
    if cart_key in cart:
        cart[cart_key] = {
            **cart[cart_key],
            "qty": min(MAX_QTY_PER_ITEM, int(cart[cart_key].get("qty", 1)) + qty),
        }
    else:
        cart[cart_key] = {
            "product_id": product_id,
            "qty": qty,
            "size": selected_size,
        }

    session["cart"] = cart
    session.modified = True

    if wants_json:
        summary = build_session_cart_summary()
        summary["message"] = f"Added {product['name']} to your bag."
        return jsonify(summary)

    flash(f"Added {product['name']} to your bag.", "success")
    return redirect(url_for("storefront.index"))


@bp.route("/cart/update", methods=["POST"])
def update_cart():
    wants_json = _wants_json()
    if not verify_csrf():
        if wants_json:
            return jsonify({"error": "Session expired. Please refresh."}), 403
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("storefront.index"))

    payload = request.get_json(silent=True) if request.is_json else request.form
    cart_key = str((payload or {}).get("key", "")).strip()[:60]
    action = str((payload or {}).get("action", "")).strip()

    session["cart"] = apply_cart_action(session.get("cart", {}), cart_key, action)
    session.modified = True

    if wants_json:
        return jsonify(build_session_cart_summary())
    return redirect(url_for("storefront.index"))


@bp.route("/checkout", methods=["POST"])
def checkout():
    if not verify_csrf():
        flash("Session expired. Please refresh and submit again.", "error")
        return redirect(url_for("storefront.index"))

    cart = build_session_cart_summary()
    if not cart["items"]:
        flash("Your shopping bag is empty.", "error")
        return redirect(url_for("storefront.index"))

    cleaned, error_msg = validate_checkout_form(
        request.form.get("customer_name", ""),
        request.form.get("delivery_method", "Delivery"),
        request.form.get("neighborhood", ""),
        customer_phone=request.form.get("customer_phone", ""),
        payment_method=request.form.get("payment_method", ""),
        order_note=request.form.get("order_note", ""),
        require_phone=True,
    )
    if error_msg:
        flash(error_msg, "error")
        return redirect(url_for("storefront.index"))

    now = time.time()
    log = current_app.extensions.setdefault("order_log", {})
    ip = get_client_ip()
    recent = [x for x in log.get(ip, []) if now - x < 600]
    if len(recent) >= 5:
        return "Too many orders. Please wait 10 minutes.", 429, {"Retry-After": "600"}
    log[ip] = recent + [now]

    delivery_agreement = build_delivery_agreement(
        cleaned["delivery_method"],
        cart["has_free_delivery"],
        shop_name=current_app.config["SHOP_NAME"],
    )
    db = get_db()
    order_code, tracking_token = create_order(db, cart, cleaned, delivery_agreement)

    session["cart"] = {}
    session.modified = True
    flash(f"Order {order_code} placed! Track it below or send it on WhatsApp.", "success")
    return redirect(url_for("storefront.order_detail", order_code=order_code, t=tracking_token))


@bp.route("/order/<order_code>")
def order_detail(order_code):
    tracking_token = request.args.get("t", "").strip()
    db = get_db()
    order = get_order_by_code_and_token(db, order_code.strip().upper(), tracking_token)
    if not order:
        return (
            render_template(
                "error.html",
                code=404,
                message="Order not found or the tracking link is invalid.",
            ),
            404,
        )

    whatsapp_message = build_whatsapp_order_message(
        order,
        customer_name=order["customer_name"],
        delivery_method=order["delivery_method"],
        neighborhood=order["neighborhood"],
        shop_name=current_app.config["SHOP_NAME"],
        order_code=order["order_code"],
        customer_phone=order["customer_phone"],
        payment_method=order["payment_method"],
        order_note=order["order_note"],
        payment_status=order["payment_status"],
        payment_reference=order["payment_reference"],
    )
    whatsapp_url = build_whatsapp_order_url(current_app.config["SHOP_WHATSAPP"], whatsapp_message)

    momo_phone = current_app.config["MOMO_PHONE"]
    airtel_phone = current_app.config.get("AIRTEL_PHONE") or momo_phone
    momo_merchant_code = current_app.config["MOMO_MERCHANT_CODE"]
    can_pay_momo_now = (
        order["subtotal_rwf"] > 0
        and not order["has_tba_items"]
        and order["status"] != "Cancelled"
        and order["payment_status"] != "Paid"
    )
    momo_ussd_code = (
        build_momo_ussd_code(order["subtotal_rwf"], momo_phone, momo_merchant_code)
        if can_pay_momo_now
        else ""
    )
    momo_tel_uri = build_tel_uri(momo_ussd_code)
    airtel_ussd_code = build_airtel_ussd_code(airtel_phone) if can_pay_momo_now else ""
    airtel_tel_uri = build_tel_uri(airtel_ussd_code)

    try:
        current_step_index = ORDER_PROGRESS_STEPS.index(order["status"])
    except ValueError:
        current_step_index = -1

    flutterwave_enabled = is_flutterwave_configured(current_app.config)
    raw_payment_link = get_app_setting(db, "payment_link_url", "") or current_app.config.get(
        "PAYMENT_LINK_URL", ""
    )
    payment_link_url = raw_payment_link if is_safe_https_url(raw_payment_link) else ""
    pending_auth_map = session.get("pending_auth_urls") or {}
    pending_auth_url = ""
    if order["order_code"] in pending_auth_map:
        candidate_url = pending_auth_map.get(order["order_code"], "")
        if is_safe_https_url(candidate_url) and order["payment_status"] != "Paid":
            pending_auth_url = candidate_url
        else:
            pending_auth_map.pop(order["order_code"], None)
            session["pending_auth_urls"] = pending_auth_map
            session.modified = True
    poll_status_url = (
        url_for("storefront.payment_status", order_code=order["order_code"], t=tracking_token)
        if (
            flutterwave_enabled
            and order["payment_status"] != "Paid"
            and order.get("payment_provider") == "flutterwave"
            and order.get("gateway_tx_id")
        )
        else ""
    )
    return render_template(
        "order_confirmation.html",
        order=order,
        tracking_token=tracking_token,
        whatsapp_message=whatsapp_message,
        whatsapp_url=whatsapp_url,
        progress_steps=ORDER_PROGRESS_STEPS,
        current_step_index=current_step_index,
        momo_phone=momo_phone,
        airtel_phone=airtel_phone,
        momo_merchant_code=momo_merchant_code,
        momo_ussd_code=momo_ussd_code,
        momo_tel_uri=momo_tel_uri,
        airtel_ussd_code=airtel_ussd_code,
        airtel_tel_uri=airtel_tel_uri,
        can_pay_momo_now=can_pay_momo_now,
        flutterwave_enabled=flutterwave_enabled,
        payment_link_url=payment_link_url,
        pending_auth_url=pending_auth_url,
        poll_status_url=poll_status_url,
    )


@bp.route("/order/<order_code>/payment-proof", methods=["POST"])
def submit_payment_proof(order_code):
    tracking_token = request.form.get("t", "").strip()
    if not verify_csrf():
        flash("Session expired. Please refresh and submit again.", "error")
        return redirect(url_for("storefront.order_detail", order_code=order_code, t=tracking_token))

    db = get_db()
    order = get_order_by_code_and_token(db, order_code.strip().upper(), tracking_token)
    if not order:
        return (
            render_template(
                "error.html",
                code=404,
                message="Order not found or the tracking link is invalid.",
            ),
            404,
        )

    payment_ref, err = validate_payment_reference(request.form.get("payment_reference", ""))
    if err:
        flash(err, "error")
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    payer_phone = normalize_phone(request.form.get("payment_phone", "") or order["customer_phone"])
    submit_order_payment_reference(db, order["id"], payment_ref, payer_phone)
    flash(
        "Payment reference saved! Tap 'Send Payment Proof on WhatsApp' below so we can confirm your MoMo SMS and dispatch your order.",
        "success",
    )
    return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))


@bp.route("/order/<order_code>/momo-push", methods=["POST"])
def initiate_momo_push(order_code):
    """Trigger an instant MTN MoMo / Airtel Money PIN prompt via Flutterwave v3."""
    tracking_token = request.form.get("t", "").strip()
    if not verify_csrf():
        flash("Session expired. Please refresh and try again.", "error")
        return redirect(url_for("storefront.order_detail", order_code=order_code, t=tracking_token))

    db = get_db()
    order = get_order_by_code_and_token(db, order_code.strip().upper(), tracking_token)
    if not order:
        return (
            render_template(
                "error.html",
                code=404,
                message="Order not found or the tracking link is invalid.",
            ),
            404,
        )

    if not is_flutterwave_configured(current_app.config):
        flash("Instant push payment is not enabled yet. Please use the MoMo dial code below.", "error")
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    if order["payment_status"] == "Paid":
        flash("This order is already paid!", "success")
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    if order["status"] == "Cancelled" or order["has_tba_items"] or order["subtotal_rwf"] <= 0:
        flash("This order is not eligible for online push payment yet.", "error")
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    phone_local, phone_err = validate_rwanda_momo_phone(
        request.form.get("payment_phone", "") or order["customer_phone"]
    )
    if phone_err:
        flash(phone_err, "error")
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    customer_email, email_err = validate_optional_email(
        request.form.get("customer_email", ""),
        fallback_email=current_app.config.get("FLW_DEFAULT_EMAIL", "orders@auramart.rw"),
    )
    if email_err:
        flash(email_err, "error")
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    tx_ref = build_flutterwave_tx_ref(order["order_code"])
    return_url = url_for(
        "storefront.payment_return",
        order_code=order["order_code"],
        t=tracking_token,
        _external=True,
    )
    result = initiate_flutterwave_momo_charge(
        secret_key=current_app.config["FLW_SECRET_KEY"],
        tx_ref=tx_ref,
        amount_rwf=order["subtotal_rwf"],
        phone_number=phone_local,
        email=customer_email,
        customer_name=order["customer_name"],
        order_code=order["order_code"],
        redirect_url=return_url if is_safe_https_url(return_url) else "",
    )
    if not result.get("ok"):
        flash(result.get("error") or "Could not trigger the payment prompt.", "error")
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    record_gateway_charge_attempt(
        db,
        order["id"],
        provider="flutterwave",
        tx_ref=result["tx_ref"],
        payment_phone=phone_local,
        tx_id=result.get("tx_id", ""),
    )

    if result.get("redirect_url") and is_safe_https_url(result["redirect_url"]):
        auth_map = dict(session.get("pending_auth_urls") or {})
        auth_map[order["order_code"]] = result["redirect_url"]
        session["pending_auth_urls"] = auth_map
        session.modified = True
        flash(
            "Almost done! Tap 'Finish Payment Authorization' below to approve your Mobile Money payment.",
            "success",
        )
        return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))

    flash(
        f"PIN prompt sent to {phone_local}! Check your phone and enter your Mobile Money PIN. This page updates automatically once approved.",
        "success",
    )
    return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))


@bp.route("/order/<order_code>/payment-return")
def payment_return(order_code):
    """Handle optional browser redirect back from Flutterwave and verify server-side."""
    tracking_token = request.args.get("t", "").strip()
    db = get_db()
    order = get_order_by_code_and_token(db, order_code.strip().upper(), tracking_token)
    if not order:
        return (
            render_template(
                "error.html",
                code=404,
                message="Order not found or the tracking link is invalid.",
            ),
            404,
        )

    tx_id = request.args.get("transaction_id", "").strip() or order.get("gateway_tx_id", "")
    if (
        order["payment_status"] != "Paid"
        and tx_id
        and order.get("gateway_tx_ref")
        and is_flutterwave_configured(current_app.config)
    ):
        verification = verify_flutterwave_transaction(
            secret_key=current_app.config["FLW_SECRET_KEY"],
            transaction_id=tx_id,
            expected_tx_ref=order["gateway_tx_ref"],
            expected_amount_rwf=order["subtotal_rwf"],
        )
        if verification.get("verified"):
            mark_order_paid_by_gateway(
                db,
                order["id"],
                tx_id=verification["tx_id"],
                payment_ref=verification["flw_ref"],
                provider="flutterwave",
            )
            flash("Payment confirmed! Your order is ready for dispatch across Kigali.", "success")
        else:
            flash("We are still waiting for payment confirmation from your phone.", "error")

    return redirect(url_for("storefront.order_detail", order_code=order["order_code"], t=tracking_token))


@bp.route("/order/<order_code>/payment-status")
def payment_status(order_code):
    """Return live payment status JSON and verify pending gateway transactions."""
    tracking_token = request.args.get("t", "").strip()
    db = get_db()
    order = get_order_by_code_and_token(db, order_code.strip().upper(), tracking_token)
    if not order:
        return jsonify({"error": "Order not found."}), 404

    updated = False
    if (
        order["payment_status"] != "Paid"
        and order.get("payment_provider") == "flutterwave"
        and order.get("gateway_tx_id")
        and order.get("gateway_tx_ref")
        and is_flutterwave_configured(current_app.config)
    ):
        verification = verify_flutterwave_transaction(
            secret_key=current_app.config["FLW_SECRET_KEY"],
            transaction_id=order["gateway_tx_id"],
            expected_tx_ref=order["gateway_tx_ref"],
            expected_amount_rwf=order["subtotal_rwf"],
        )
        if verification.get("verified"):
            updated = mark_order_paid_by_gateway(
                db,
                order["id"],
                tx_id=verification["tx_id"],
                payment_ref=verification["flw_ref"],
                provider="flutterwave",
            )
            order = get_order_by_code_and_token(db, order["order_code"], tracking_token)

    return jsonify(
        {
            "order_code": order["order_code"],
            "status": order["status"],
            "payment_status": order["payment_status"],
            "payment_reference": order["payment_reference"],
            "updated": updated,
        }
    )


@bp.route("/webhooks/flutterwave", methods=["POST"])
def flutterwave_webhook():
    """Receive Flutterwave payment webhooks, check verif-hash, and verify via API."""
    expected_hash = current_app.config.get("FLW_SECRET_HASH", "")
    if not expected_hash or not is_flutterwave_configured(current_app.config):
        return jsonify({"error": "Webhook not configured."}), 503

    provided_hash = request.headers.get("verif-hash", "")
    if not verify_flutterwave_webhook_signature(provided_hash, expected_hash):
        return jsonify({"error": "Unauthorized."}), 401

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"status": "ignored"}), 200

    event = str(payload.get("event") or "")
    data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
    if event != "charge.completed" or str(data.get("status") or "").lower() != "successful":
        return jsonify({"status": "ignored"}), 200

    tx_ref = str(data.get("tx_ref") or "").strip()
    tx_id = str(data.get("id") or "").strip()
    if not tx_ref or not tx_id:
        return jsonify({"status": "ignored"}), 200

    db = get_db()
    order = get_order_by_gateway_tx_ref(db, tx_ref)
    if not order:
        return jsonify({"status": "unknown_order"}), 200

    if order["payment_status"] == "Paid":
        return jsonify({"status": "already_paid"}), 200

    verification = verify_flutterwave_transaction(
        secret_key=current_app.config["FLW_SECRET_KEY"],
        transaction_id=tx_id,
        expected_tx_ref=order["gateway_tx_ref"],
        expected_amount_rwf=order["subtotal_rwf"],
    )
    if verification.get("verified"):
        mark_order_paid_by_gateway(
            db,
            order["id"],
            tx_id=verification["tx_id"],
            payment_ref=verification["flw_ref"],
            provider="flutterwave",
        )
        return jsonify({"status": "confirmed"}), 200

    return jsonify({"status": "unverified"}), 200

