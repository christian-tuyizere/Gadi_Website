"""Owner authentication and inventory management routes."""

import os

from flask import (
    Blueprint,
    current_app,
    flash,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from ..commerce import (
    ORDER_STATUSES,
    build_customer_whatsapp_url,
    parse_price_rwf,
    parse_sizes,
)
from ..db import (
    get_app_setting,
    get_db,
    list_orders,
    row_to_product,
    save_initial_admin_hash,
    set_app_setting,
    update_order_payment_status,
    update_order_status,
)
from ..payments import PAYMENT_STATUSES, is_safe_https_url
from .. import otp
from ..security import (
    check_admin_password,
    get_client_ip,
    hash_password,
    is_admin_setup_required,
    is_login_rate_limited,
    login_required,
    record_failed_login,
    remove_uploaded_image,
    reset_login_attempts,
    rotate_admin_session,
    save_uploaded_image,
    verify_csrf,
)

bp = Blueprint("admin", __name__)

MIN_PASSWORD_LEN = 8
MAX_NAME_LEN = 120
MAX_DESC_LEN = 500
MAX_SIZES_LEN = 240


@bp.context_processor
def login_fields():
    return {"ask_email": bool(os.environ.get("ADMIN_EMAIL", "").strip())}


@bp.route("/login", methods=["GET", "POST"])
def login():
    if session.get("is_admin"):
        return redirect(url_for("admin.dashboard"))

    db = get_db()
    setup_required = is_admin_setup_required(db)

    if request.method == "POST":
        if not verify_csrf():
            flash("Invalid form session. Please try again.", "error")
            return redirect(url_for("admin.login"))

        client_ip = get_client_ip()
        if not setup_required and is_login_rate_limited(client_ip):
            flash(
                "Too many incorrect attempts. Please wait 10 minutes before trying again.",
                "error",
            )
            return render_template("login.html", setup_required=False), 429

        if setup_required:
            new_password = request.form.get("password", "")
            confirm_password = request.form.get("confirm_password", "")
            if len(new_password) < MIN_PASSWORD_LEN:
                flash(
                    f"Please choose a password of at least {MIN_PASSWORD_LEN} characters.",
                    "error",
                )
                return render_template("login.html", setup_required=True), 400
            if new_password != confirm_password:
                flash("Passwords did not match. Please try again.", "error")
                return render_template("login.html", setup_required=True), 400

            claimed = save_initial_admin_hash(db, hash_password(new_password))
            if not claimed:
                flash("An owner password has already been set. Please sign in.", "error")
                return redirect(url_for("admin.login"))

            rotate_admin_session()
            flash("Owner password saved securely. Welcome to your dashboard!", "success")
            return redirect(url_for("admin.dashboard"))

        password = request.form.get("password", "")
        expected = os.environ.get("ADMIN_EMAIL", "").strip().lower()
        email_ok = not expected or request.form.get("email", "").strip().lower() == expected
        if check_admin_password(password, db) and email_ok:
            if otp.misconfigured():
                flash("Email code settings are incomplete. Sign-in is blocked until they are fixed.", "error")
                return redirect(url_for("admin.login"))
            if otp.enabled():
                session.clear()
                error = otp.issue(db, current_app.config["SECRET_KEY"])
                if error:
                    flash(error, "error")
                    return redirect(url_for("admin.login"))
                session["otp_pending"] = True
                return redirect(url_for("admin.verify_code"))
            reset_login_attempts(client_ip)
            rotate_admin_session()
            flash("Welcome back to the Owner Dashboard.", "success")
            return redirect(url_for("admin.dashboard"))

        record_failed_login(client_ip)
        flash("Incorrect sign-in details. Please try again.", "error")
        return render_template("login.html", setup_required=False), 401

    return render_template("login.html", setup_required=setup_required)


@bp.route("/login/verify", methods=["GET", "POST"])
def verify_code():
    if not session.get("otp_pending"):
        return redirect(url_for("admin.login"))
    if request.method == "POST":
        if not verify_csrf():
            flash("Invalid form session. Please try again.", "error")
        elif otp.verify(get_db(), current_app.config["SECRET_KEY"], request.form.get("code", "").strip()):
            reset_login_attempts(get_client_ip())
            rotate_admin_session()
            return redirect(url_for("admin.dashboard"))
        else:
            flash("That code is wrong or expired.", "error")
    return render_template("otp.html")


@bp.route("/logout", methods=["POST"])
def logout():
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))
    session.clear()
    flash("Signed out successfully.", "success")
    return redirect(url_for("storefront.index"))


@bp.route("/admin")
@login_required
def dashboard():
    db = get_db()
    rows = db.execute("SELECT * FROM products ORDER BY id DESC").fetchall()
    products = [row_to_product(row) for row in rows]
    tba_count = sum(1 for p in products if p["price_rwf"] <= 0)

    orders = list_orders(db)
    shop_name = current_app.config["SHOP_NAME"]
    for order in orders:
        reply_msg = (
            f"Hello {order['customer_name']}! Update on your {shop_name} order "
            f"{order['order_code']} ({order['subtotal_label']}): Status is now {order['status']}."
        )
        order["customer_whatsapp_url"] = build_customer_whatsapp_url(
            order["customer_phone"], reply_msg
        )
    pending_orders_count = sum(
        1 for order in orders if order["status"] in ("Pending", "Confirmed", "Out for Delivery")
    )
    awaiting_payment_count = sum(
        1 for order in orders if order["payment_status"] == "Awaiting Verification"
    )

    payment_link_url = get_app_setting(db, "payment_link_url", "") or current_app.config.get(
        "PAYMENT_LINK_URL", ""
    )
    if not is_safe_https_url(payment_link_url):
        payment_link_url = ""

    return render_template(
        "admin.html",
        products=products,
        tba_count=tba_count,
        orders=orders,
        pending_orders_count=pending_orders_count,
        awaiting_payment_count=awaiting_payment_count,
        order_statuses=ORDER_STATUSES,
        payment_statuses=PAYMENT_STATUSES,
        payment_link_url=payment_link_url,
    )


@bp.route("/admin/settings/payment-link", methods=["POST"])
@login_required
def save_payment_link():
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    raw_url = request.form.get("payment_link_url", "").strip()[:300]
    db = get_db()
    if not raw_url:
        set_app_setting(db, "payment_link_url", "")
        flash("Hosted payment link cleared.", "success")
        return redirect(url_for("admin.dashboard"))

    if any(ch.isspace() for ch in raw_url) or not is_safe_https_url(raw_url):
        flash(
            "Please paste a valid secure payment link starting with https:// (for example from Flutterwave, Pesapal, or IremboPay).",
            "error",
        )
        return redirect(url_for("admin.dashboard"))

    set_app_setting(db, "payment_link_url", raw_url)
    flash(
        "Hosted payment link saved! Customers now see a clean 'Pay Now' button on their order page.",
        "success",
    )
    return redirect(url_for("admin.dashboard"))


@bp.route("/admin/orders/<int:order_id>/payment", methods=["POST"])
@login_required
def set_order_payment(order_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    new_payment_status = request.form.get("payment_status", "").strip()
    if new_payment_status not in PAYMENT_STATUSES:
        flash("Invalid payment status.", "error")
        return redirect(url_for("admin.dashboard"))

    db = get_db()
    if update_order_payment_status(
        db, order_id, new_payment_status, auto_confirm=(new_payment_status == "Paid")
    ):
        if new_payment_status == "Paid":
            flash("Payment confirmed! Order moved to Confirmed and ready for dispatch.", "success")
        else:
            flash(f"Payment status updated to {new_payment_status}.", "success")
    else:
        flash("Order not found.", "error")
    return redirect(url_for("admin.dashboard"))


@bp.route("/admin/orders/<int:order_id>/status", methods=["POST"])
@login_required
def set_order_status(order_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    new_status = request.form.get("status", "").strip()
    if new_status not in ORDER_STATUSES:
        flash("Invalid order status.", "error")
        return redirect(url_for("admin.dashboard"))

    db = get_db()
    if update_order_status(db, order_id, new_status):
        flash(f"Order status updated to {new_status}.", "success")
    else:
        flash("Order not found.", "error")
    return redirect(url_for("admin.dashboard"))


@bp.route("/admin/add", methods=["POST"])
@login_required
def add_product():
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    name = request.form.get("name", "").strip()[:MAX_NAME_LEN]
    category = request.form.get("category", "").strip()
    description = request.form.get("description", "").strip()[:MAX_DESC_LEN]
    sizes = request.form.get("sizes", "").strip()[:MAX_SIZES_LEN]
    free_delivery = 1 if request.form.get("free_delivery") == "on" else 0

    if not name or category not in current_app.config["CATEGORIES"]:
        flash("Please provide a valid product name and category.", "error")
        return redirect(url_for("admin.dashboard"))

    try:
        price_rwf = parse_price_rwf(request.form.get("price_rwf", ""), allow_zero=True)
    except ValueError as exc:
        flash(str(exc), "error")
        return redirect(url_for("admin.dashboard"))

    image_filename, upload_error = save_uploaded_image(request.files.get("image"))
    if upload_error:
        flash(upload_error, "error")
        return redirect(url_for("admin.dashboard"))

    normalized_sizes = ",".join(parse_sizes(sizes))
    db = get_db()
    db.execute(
        """
        INSERT INTO products
            (name, category, price_rwf, description, sizes, image_filename, free_delivery, in_stock)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        """,
        (
            name,
            category,
            price_rwf,
            description,
            normalized_sizes,
            image_filename,
            free_delivery,
        ),
    )
    db.commit()
    flash(f"Added '{name}' to your boutique catalog.", "success")
    return redirect(url_for("admin.dashboard"))


@bp.route("/admin/update-price/<int:product_id>", methods=["POST"])
@login_required
def update_price(product_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    try:
        price_rwf = parse_price_rwf(request.form.get("price_rwf", ""), allow_zero=True)
    except ValueError as exc:
        flash(str(exc), "error")
        return redirect(url_for("admin.dashboard"))

    db = get_db()
    db.execute("UPDATE products SET price_rwf = ? WHERE id = ?", (price_rwf, product_id))
    db.commit()
    flash("Updated product price.", "success")
    return redirect(url_for("admin.dashboard"))


@bp.route("/admin/toggle-stock/<int:product_id>", methods=["POST"])
@login_required
def toggle_stock(product_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    db = get_db()
    db.execute(
        "UPDATE products SET in_stock = CASE WHEN in_stock = 1 THEN 0 ELSE 1 END WHERE id = ?",
        (product_id,),
    )
    db.commit()
    flash("Updated stock availability.", "success")
    return redirect(url_for("admin.dashboard"))


@bp.route("/admin/toggle-delivery/<int:product_id>", methods=["POST"])
@login_required
def toggle_delivery(product_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    db = get_db()
    db.execute(
        "UPDATE products SET free_delivery = CASE WHEN free_delivery = 1 THEN 0 ELSE 1 END WHERE id = ?",
        (product_id,),
    )
    db.commit()
    flash("Updated product delivery rule.", "success")
    return redirect(url_for("admin.dashboard"))


@bp.route("/admin/delete/<int:product_id>", methods=["POST"])
@login_required
def delete_product(product_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin.dashboard"))

    db = get_db()
    product = db.execute(
        "SELECT image_filename FROM products WHERE id = ?", (product_id,)
    ).fetchone()
    db.execute("DELETE FROM products WHERE id = ?", (product_id,))
    db.commit()

    if product and product["image_filename"]:
        other_ref = db.execute(
            "SELECT 1 FROM products WHERE image_filename = ? LIMIT 1",
            (product["image_filename"],),
        ).fetchone()
        if not other_ref:
            remove_uploaded_image(product["image_filename"])

    flash("Product removed from catalog.", "success")
    return redirect(url_for("admin.dashboard"))
