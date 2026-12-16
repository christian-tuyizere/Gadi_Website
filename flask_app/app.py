import hmac
import os
import secrets
import sqlite3
import uuid
from functools import wraps
from urllib.parse import quote

from flask import (
    Flask,
    flash,
    g,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
from werkzeug.utils import secure_filename

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_PATH = os.environ.get("DATABASE_PATH", os.path.join(BASE_DIR, "boutique.db"))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "static", "uploads")
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}

ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")
SHOP_WHATSAPP = os.environ.get("SHOP_WHATSAPP", "250781555266").lstrip("+").strip()
CATEGORIES = ["Perfumes", "Body Mists", "Undergarments"]

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024  # 5 MB max upload
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


# ---------------------------------------------------------------------------
# Database Helpers & Auto-Seed
# ---------------------------------------------------------------------------

def get_db():
    if "db" not in g:
        conn = sqlite3.connect(DATABASE_PATH)
        conn.row_factory = sqlite3.Row
        g.db = conn
    return g.db


@app.teardown_appcontext
def close_db(_exception=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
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
        )
        """
    )
    count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    if count == 0:
        seed_products = [
            (
                "Kiss Me Eau de Parfum (100ml)",
                "Perfumes",
                15000,
                "Signature glossy golden-yellow bottle with sweet floral, fruity nectar, and warm vanilla musk notes.",
                "",
                "kiss_me.jpg",
                1,
                1,
            ),
            (
                "Elixir Luxury Perfume (100ml)",
                "Perfumes",
                22000,
                "Deep sapphire and gold Eau de Parfum with rich amber, spiced woods, and long-lasting projection.",
                "",
                "elixir.jpg",
                1,
                1,
            ),
            (
                "Velvet Body Mist (250ml)",
                "Body Mists",
                8000,
                "Refreshing lush petals and praline cashmere body mist in a 250ml spray bottle for everyday wear.",
                "",
                "velvet_mist.jpg",
                0,
                1,
            ),
            (
                "Men's Plaid Cotton Boxers (3-Pack)",
                "Undergarments",
                10000,
                "Breathable 100% woven cotton checkered plaid boxer shorts with soft elastic waistband (3-pack assortment).",
                "M,L,XL",
                "mens_boxers.jpg",
                0,
                1,
            ),
        ]
        conn.executemany(
            """
            INSERT INTO products
                (name, category, price_rwf, description, sizes, image_filename, free_delivery, in_stock)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seed_products,
        )
        conn.commit()
    conn.close()


# ---------------------------------------------------------------------------
# Template Filters, Security & Cart Utilities
# ---------------------------------------------------------------------------

@app.template_filter("rwf")
def format_rwf(amount):
    try:
        return f"{int(amount):,} RWF"
    except (TypeError, ValueError):
        return "0 RWF"


def get_csrf_token():
    token = session.get("csrf_token")
    if not token:
        token = secrets.token_urlsafe(32)
        session["csrf_token"] = token
    return token


@app.context_processor
def inject_globals():
    cart_summary = build_cart_summary()
    return {
        "csrf_token": get_csrf_token(),
        "categories": CATEGORIES,
        "cart_count": cart_summary["total_items"],
        "is_admin": bool(session.get("is_admin")),
    }


def verify_csrf():
    submitted = request.form.get("csrf_token") or request.headers.get("X-CSRF-Token")
    expected = session.get("csrf_token")
    return bool(submitted and expected and hmac.compare_digest(submitted, expected))


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not session.get("is_admin"):
            flash("Please sign in to access the owner dashboard.", "error")
            return redirect(url_for("login"))
        return view(*args, **kwargs)

    return wrapped


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def parse_sizes(raw_sizes):
    if not raw_sizes:
        return []
    return [s.strip() for s in raw_sizes.split(",") if s.strip()]


def build_cart_summary():
    raw_cart = session.get("cart", {})
    if not raw_cart:
        return {
            "items": [],
            "total_items": 0,
            "subtotal_rwf": 0,
            "has_free_delivery": False,
            "delivery_status_label": "Add items to calculate Kigali delivery options",
        }

    db = get_db()
    items = []
    cleaned_cart = {}
    subtotal_rwf = 0
    total_items = 0
    has_free_delivery = False

    for key, entry in raw_cart.items():
        try:
            product_id = int(entry.get("product_id"))
            qty = max(1, int(entry.get("qty", 1)))
            size = str(entry.get("size", "")).strip()
        except (TypeError, ValueError, AttributeError):
            continue

        product = db.execute(
            "SELECT * FROM products WHERE id = ? AND in_stock = 1", (product_id,)
        ).fetchone()
        if not product:
            continue

        line_total = product["price_rwf"] * qty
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
                "price_rwf": product["price_rwf"],
                "qty": qty,
                "size": size,
                "line_total": line_total,
                "free_delivery": is_free,
                "image_filename": product["image_filename"],
            }
        )

    if cleaned_cart != raw_cart:
        session["cart"] = cleaned_cart
        session.modified = True

    if has_free_delivery:
        delivery_status_label = "FREE Delivery (Qualified item in cart)"
    elif items:
        delivery_status_label = (
            "Delivery Available — Buyer pays rider transport fee upon arrival"
        )
    else:
        delivery_status_label = "Add items to calculate Kigali delivery options"

    return {
        "items": items,
        "total_items": total_items,
        "subtotal_rwf": subtotal_rwf,
        "has_free_delivery": has_free_delivery,
        "delivery_status_label": delivery_status_label,
    }


# ---------------------------------------------------------------------------
# Storefront & Cart Routes
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    category = request.args.get("category", "All").strip()
    search_query = request.args.get("q", "").strip()

    sql = "SELECT * FROM products WHERE 1=1"
    params = []

    if category and category != "All" and category in CATEGORIES:
        sql += " AND category = ?"
        params.append(category)
    else:
        category = "All"

    if search_query:
        sql += " AND (name LIKE ? OR description LIKE ? OR category LIKE ?)"
        like_term = f"%{search_query}%"
        params.extend([like_term, like_term, like_term])

    sql += " ORDER BY in_stock DESC, free_delivery DESC, id ASC"

    db = get_db()
    rows = db.execute(sql, params).fetchall()

    products = []
    for row in rows:
        item = dict(row)
        item["size_list"] = parse_sizes(row["sizes"])
        item["free_delivery"] = bool(row["free_delivery"])
        item["in_stock"] = bool(row["in_stock"])
        products.append(item)

    cart_summary = build_cart_summary()
    return render_template(
        "index.html",
        products=products,
        active_category=category,
        search_query=search_query,
        cart=cart_summary,
    )


@app.route("/cart/data")
def cart_data():
    return jsonify(build_cart_summary())


@app.route("/cart/add", methods=["POST"])
def add_to_cart():
    wants_json = "application/json" in request.headers.get("Accept", "") or request.is_json
    if not verify_csrf():
        if wants_json:
            return jsonify({"error": "Session expired. Please refresh the page."}), 403
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("index"))

    payload = request.get_json(silent=True) if request.is_json else request.form
    try:
        product_id = int(payload.get("product_id"))
        qty = max(1, int(payload.get("qty", 1)))
    except (TypeError, ValueError):
        if wants_json:
            return jsonify({"error": "Invalid product selection."}), 400
        flash("Invalid product selection.", "error")
        return redirect(url_for("index"))

    selected_size = str(payload.get("size", "")).strip()

    db = get_db()
    product = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
    if not product or not product["in_stock"]:
        msg = "This item is currently out of stock."
        if wants_json:
            return jsonify({"error": msg}), 400
        flash(msg, "error")
        return redirect(url_for("index"))

    available_sizes = parse_sizes(product["sizes"])
    if available_sizes and selected_size not in available_sizes:
        msg = f"Please select a size ({', '.join(available_sizes)}) before adding to cart."
        if wants_json:
            return jsonify({"error": msg}), 400
        flash(msg, "error")
        return redirect(url_for("index"))

    cart = session.get("cart", {})
    cart_key = f"{product_id}:{selected_size}"
    if cart_key in cart:
        cart[cart_key]["qty"] += qty
    else:
        cart[cart_key] = {
            "product_id": product_id,
            "qty": qty,
            "size": selected_size,
        }

    session["cart"] = cart
    session.modified = True

    if wants_json:
        summary = build_cart_summary()
        summary["message"] = f"Added {product['name']} to your bag."
        return jsonify(summary)

    flash(f"Added {product['name']} to your bag.", "success")
    return redirect(url_for("index"))


@app.route("/cart/update", methods=["POST"])
def update_cart():
    wants_json = "application/json" in request.headers.get("Accept", "") or request.is_json
    if not verify_csrf():
        if wants_json:
            return jsonify({"error": "Session expired. Please refresh."}), 403
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("index"))

    payload = request.get_json(silent=True) if request.is_json else request.form
    cart_key = str(payload.get("key", "")).strip()
    action = str(payload.get("action", "")).strip()

    cart = session.get("cart", {})
    if cart_key in cart:
        if action == "inc":
            cart[cart_key]["qty"] += 1
        elif action == "dec":
            if cart[cart_key]["qty"] > 1:
                cart[cart_key]["qty"] -= 1
            else:
                del cart[cart_key]
        elif action == "remove":
            del cart[cart_key]
        session["cart"] = cart
        session.modified = True

    if wants_json:
        return jsonify(build_cart_summary())
    return redirect(url_for("index"))


@app.route("/checkout", methods=["POST"])
def checkout():
    if not verify_csrf():
        flash("Session expired. Please refresh and submit again.", "error")
        return redirect(url_for("index"))

    cart = build_cart_summary()
    if not cart["items"]:
        flash("Your shopping bag is empty.", "error")
        return redirect(url_for("index"))

    customer_name = request.form.get("customer_name", "").strip()
    delivery_method = request.form.get("delivery_method", "Delivery").strip()
    neighborhood = request.form.get("neighborhood", "").strip()

    if not customer_name:
        flash("Please enter your full name to complete your order.", "error")
        return redirect(url_for("index"))

    if delivery_method not in {"Delivery", "Store Pickup"}:
        delivery_method = "Delivery"

    if delivery_method == "Delivery" and not neighborhood:
        flash("Please enter your Kigali neighborhood or landmark for delivery.", "error")
        return redirect(url_for("index"))

    lines = [
        "Hello AuraMart! I would like to place an order:",
        "",
        "*Order Items:*",
    ]
    for idx, item in enumerate(cart["items"], start=1):
        size_part = f" (Size: {item['size']})" if item["size"] else ""
        free_tag = " [Free Delivery]" if item["free_delivery"] else ""
        lines.append(
            f"{idx}. {item['qty']}x {item['name']}{size_part} — {format_rwf(item['line_total'])}{free_tag}"
        )

    lines.append("")
    lines.append(f"*Total Product Cost:* {format_rwf(cart['subtotal_rwf'])}")

    if delivery_method == "Store Pickup":
        delivery_agreement = "Store Pickup (Free — Pickup at AuraMart Kigali)"
        location_line = "Store Pickup"
    else:
        if cart["has_free_delivery"]:
            delivery_agreement = (
                "FREE Delivery across Kigali (Qualified item in cart)"
            )
        else:
            delivery_agreement = (
                "Delivery Available — Buyer pays rider transport fee upon arrival"
            )
        location_line = neighborhood

    lines.append(f"*Delivery & Transport Agreement:* {delivery_agreement}")
    lines.append(f"*Customer Name:* {customer_name}")
    lines.append(f"*Delivery Method:* {delivery_method}")
    lines.append(f"*Location / Landmark:* {location_line}")

    whatsapp_message = "\n".join(lines)
    whatsapp_url = f"https://wa.me/{SHOP_WHATSAPP}?text={quote(whatsapp_message)}"

    # Clear cart after generating WhatsApp checkout redirect
    session["cart"] = {}
    session.modified = True

    return redirect(whatsapp_url)


# ---------------------------------------------------------------------------
# Owner Authentication & Admin Dashboard (/admin)
# ---------------------------------------------------------------------------

@app.route("/login", methods=["GET", "POST"])
def login():
    if session.get("is_admin"):
        return redirect(url_for("admin_dashboard"))

    if request.method == "POST":
        if not verify_csrf():
            flash("Invalid form session. Please try again.", "error")
            return redirect(url_for("login"))

        password = request.form.get("password", "")
        if hmac.compare_digest(password, ADMIN_PASSWORD):
            session["is_admin"] = True
            session.modified = True
            flash("Welcome back to the Owner Dashboard.", "success")
            return redirect(url_for("admin_dashboard"))

        flash("Incorrect password. Please try again.", "error")

    return render_template("login.html")


@app.route("/logout")
def logout():
    session.pop("is_admin", None)
    flash("Signed out successfully.", "success")
    return redirect(url_for("index"))


@app.route("/admin")
@login_required
def admin_dashboard():
    db = get_db()
    rows = db.execute("SELECT * FROM products ORDER BY id DESC").fetchall()
    products = []
    for row in rows:
        item = dict(row)
        item["size_list"] = parse_sizes(row["sizes"])
        item["free_delivery"] = bool(row["free_delivery"])
        item["in_stock"] = bool(row["in_stock"])
        products.append(item)
    return render_template("admin.html", products=products)


@app.route("/admin/add", methods=["POST"])
@login_required
def admin_add_product():
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin_dashboard"))

    name = request.form.get("name", "").strip()
    category = request.form.get("category", "").strip()
    raw_price = request.form.get("price_rwf", "").replace(",", "").strip()
    description = request.form.get("description", "").strip()
    sizes = request.form.get("sizes", "").strip()
    free_delivery = 1 if request.form.get("free_delivery") == "on" else 0

    if not name or category not in CATEGORIES:
        flash("Please provide a valid product name and category.", "error")
        return redirect(url_for("admin_dashboard"))

    try:
        price_rwf = int(raw_price)
        if price_rwf <= 0:
            raise ValueError
    except ValueError:
        flash("Price must be a positive whole number in RWF.", "error")
        return redirect(url_for("admin_dashboard"))

    image_filename = ""
    uploaded_file = request.files.get("image")
    if uploaded_file and uploaded_file.filename:
        if not allowed_file(uploaded_file.filename):
            flash("Unsupported image format. Use PNG, JPG, JPEG, or WEBP.", "error")
            return redirect(url_for("admin_dashboard"))

        safe_name = secure_filename(uploaded_file.filename)
        unique_name = f"{uuid.uuid4().hex[:10]}_{safe_name}"
        upload_root = os.path.realpath(app.config["UPLOAD_FOLDER"])
        dest_path = os.path.realpath(os.path.join(upload_root, unique_name))
        if not dest_path.startswith(upload_root + os.sep):
            flash("Invalid upload path.", "error")
            return redirect(url_for("admin_dashboard"))

        uploaded_file.save(dest_path)
        image_filename = unique_name

    # Normalize comma-separated sizes cleanly
    normalized_sizes = ",".join(parse_sizes(sizes))

    db = get_db()
    db.execute(
        """
        INSERT INTO products
            (name, category, price_rwf, description, sizes, image_filename, free_delivery, in_stock)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        """,
        (name, category, price_rwf, description, normalized_sizes, image_filename, free_delivery),
    )
    db.commit()
    flash(f"Added '{name}' to your boutique catalog.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/toggle-stock/<int:product_id>", methods=["POST"])
@login_required
def admin_toggle_stock(product_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin_dashboard"))

    db = get_db()
    db.execute(
        "UPDATE products SET in_stock = CASE WHEN in_stock = 1 THEN 0 ELSE 1 END WHERE id = ?",
        (product_id,),
    )
    db.commit()
    flash("Updated stock availability.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/toggle-delivery/<int:product_id>", methods=["POST"])
@login_required
def admin_toggle_delivery(product_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin_dashboard"))

    db = get_db()
    db.execute(
        "UPDATE products SET free_delivery = CASE WHEN free_delivery = 1 THEN 0 ELSE 1 END WHERE id = ?",
        (product_id,),
    )
    db.commit()
    flash("Updated product delivery rule.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/delete/<int:product_id>", methods=["POST"])
@login_required
def admin_delete_product(product_id):
    if not verify_csrf():
        flash("Session expired. Please try again.", "error")
        return redirect(url_for("admin_dashboard"))

    db = get_db()
    product = db.execute(
        "SELECT image_filename FROM products WHERE id = ?", (product_id,)
    ).fetchone()
    if product and product["image_filename"]:
        upload_root = os.path.realpath(app.config["UPLOAD_FOLDER"])
        img_path = os.path.realpath(os.path.join(upload_root, product["image_filename"]))
        if img_path.startswith(upload_root + os.sep) and os.path.exists(img_path):
            os.remove(img_path)

    db.execute("DELETE FROM products WHERE id = ?", (product_id,))
    db.commit()
    flash("Product removed from catalog.", "success")
    return redirect(url_for("admin_dashboard"))


# Ensure database & seed items exist on import (important for Gunicorn/Render)
init_db()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
