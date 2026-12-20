"""AuraMart Flask application factory."""

import os


def create_app(test_config=None):
    """Create and configure the AuraMart Flask application.

    Flask and blueprint imports stay inside the factory so pure modules
    (``auramart.commerce``, ``auramart.db``, ``auramart.config``) can be
    imported and unit-tested without requiring Flask at module load time.
    """
    from flask import Flask, flash, redirect, render_template, session, url_for

    from .commerce import format_rwf
    from .config import BASE_DIR, load_config
    from .db import init_app as init_db_app
    from .routes import admin as admin_routes
    from .routes import storefront as storefront_routes
    from .security import get_csrf_token

    app = Flask(
        __name__,
        template_folder=os.path.join(BASE_DIR, "templates"),
        static_folder=os.path.join(BASE_DIR, "static"),
    )
    app.config.update(load_config(test_config))

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)
    init_db_app(app)

    app.add_template_filter(format_rwf, name="rwf")

    @app.context_processor
    def inject_globals():
        cart_summary = storefront_routes.build_session_cart_summary()
        return {
            "csrf_token": get_csrf_token(),
            "categories": app.config["CATEGORIES"],
            "cart_count": cart_summary["total_items"],
            "is_admin": bool(session.get("is_admin")),
            "shop_name": app.config["SHOP_NAME"],
            "shop_whatsapp": app.config["SHOP_WHATSAPP"],
        }

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data:; "
            "form-action 'self'; "
            "frame-ancestors 'self'; "
            "base-uri 'self'",
        )
        return response

    @app.errorhandler(404)
    def not_found(_err):
        return render_template("error.html", code=404, message="We couldn't find that page."), 404

    @app.errorhandler(413)
    def file_too_large(_err):
        flash("That image is too large. Please upload a photo smaller than 5 MB.", "error")
        if session.get("is_admin"):
            return redirect(url_for("admin.dashboard"))
        return redirect(url_for("storefront.index"))

    app.register_blueprint(storefront_routes.bp)
    app.register_blueprint(admin_routes.bp)

    return app
