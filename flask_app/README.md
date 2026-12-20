# AuraMart — Kigali Boutique Storefront (Flask + SQLite)

Mobile-first e-commerce storefront for **AuraMart** in Kigali, Rwanda — covering **Perfumes, Body Mists, Undergarments, Caps & Hats, Hair Bonnets, Belts & Jewelry, and Essentials**. Prices are displayed in Rwandan Francs (`RWF`), pending items show **Price TBA** until set in the owner dashboard, delivery upgrades automatically when a qualifying item is in the bag, and orders finish with a pre-formatted WhatsApp receipt (`+250781555266`).

## Project Architecture

```text
flask_app/
├── app.py                     # Thin WSGI / CLI entry point (exports `app`)
├── auramart/
│   ├── __init__.py            # Application factory (`create_app`)
│   ├── config.py              # Environment config & category definitions
│   ├── db.py                  # SQLite connection lifecycle & idempotent seeding
│   ├── seed_data.py           # 76 verified boutique products & image references
│   ├── commerce.py            # Pure pricing, cart, stock, delivery & WhatsApp logic
│   ├── security.py            # CSRF verification, admin auth & safe file uploads
│   └── routes/
│       ├── storefront.py      # `/`, `/cart/data`, `/cart/add`, `/cart/update`, `/checkout`
│       └── admin.py           # `/login`, `/logout`, `/admin`, CRUD & inline pricing
├── static/
│   ├── styles.css             # Standardized AuraMart design tokens (mobile & desktop)
│   ├── storefront.js          # CSP-clean storefront & bag interactions
│   ├── admin.js               # CSP-clean owner dashboard filter & confirm helpers
│   └── uploads/               # Product photos (auto-seeded + admin uploads)
├── templates/
│   ├── base.html              # Shared layout, delivery banner, customer-only nav & footer
│   ├── index.html             # Catalog grid, category tabs, search & cart drawer
│   ├── admin.html             # Owner dashboard with inline price editor & TBA filter
│   ├── login.html             # First-run password setup & owner sign-in page
│   └── error.html             # Friendly 404 page
├── tests/
│   ├── test_commerce.py       # Unit tests for pricing, cart, stock & WhatsApp checkout
│   ├── test_db.py             # SQLite seeding, auth claim & template hygiene tests
│   └── test_routes.py         # Flask test-client integration & security tests
├── .env.example
├── render.yaml                # Render deployment blueprint
├── requirements.txt
├── START_HERE_VSCODE.md       # Zero-experience step-by-step VS Code & Render guide
└── README.md
```

> **New to coding?** Open [`START_HERE_VSCODE.md`](START_HERE_VSCODE.md) for copy-paste instructions to run AuraMart in VS Code and publish it online.

## Local Setup

1. **Create a virtual environment and install dependencies:**
   ```bash
   cd flask_app
   python3 -m venv venv
   source venv/bin/activate       # Windows: venv\Scripts\activate
   pip install -r requirements.txt
   ```

2. **Optional — configure environment variables:**
   Copy `.env.example` or export values in your shell:
   ```bash
   export SHOP_WHATSAPP="250781555266"
   export SHOP_NAME="AuraMart"
   export ADMIN_PASSWORD="change-me-to-a-strong-password"
   export SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
   ```
   If `ADMIN_PASSWORD` is left blank locally, visiting `/admin` for the first time shows a one-time **Create Owner Password** screen that stores a hashed password in SQLite.

3. **Run the server:**
   ```bash
   python app.py
   ```
   - Storefront: `http://localhost:5000`
   - Owner Admin (unlisted, bookmark it privately): `http://localhost:5000/admin`

On first startup, `boutique.db` is created and seeded automatically with all 76 products. Re-running startup only inserts missing seed product names and never overwrites prices, stock status, or edits made in the dashboard.

## Security Safeguards

- Customer pages contain **no** public Admin links and **no** source-code download links.
- **No** hardcoded default password; uses `ADMIN_PASSWORD` env var or one-time hashed setup saved in SQLite.
- IP-based failed login rate limiting (5 attempts per 10 minutes), session rotation on login, and `POST`-only CSRF-protected `/logout`.
- CSRF protection on every cart, checkout, login, logout, and admin mutation route.
- Magic-byte verification for PNG, JPEG, and WEBP image uploads (5 MB cap) and path containment checks.
- Strict Content Security Policy (zero inline scripts or styles), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` headers.
- Automatic `HttpOnly`, `SameSite=Lax`, and production `Secure` session cookies.
- Input length bounds, max quantity cap (`99`), control-character stripping on WhatsApp receipts, and digits-only phone URL sanitization.

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Empty (triggers one-time setup) | Owner dashboard sign-in password (**set a strong value in production**). |
| `SECRET_KEY` | Random per process | Flask session & CSRF signing key. Always set a persistent secret in production. |
| `SHOP_WHATSAPP` | `250781555266` | Destination WhatsApp number (digits, with country code, no `+` required). |
| `SHOP_NAME` | `AuraMart` | Brand name shown in headers, footer, and WhatsApp receipts. |
| `DATABASE_PATH` | `flask_app/boutique.db` | Path to the SQLite database file (point to a persistent disk in production). |
| `UPLOAD_FOLDER` | `flask_app/static/uploads` | Directory for product photos (point to persistent storage if owners upload new images). |
| `FLASK_ENV` | Development | Set to `production` when deployed over HTTPS to enable `Secure` session cookies. |
| `PORT` | `5000` | Port used when running `python app.py`. |

## Automated Tests

Run the full test suite from inside `flask_app/`:

```bash
python3 -m unittest discover -s tests -v
```

- `test_commerce.py` and `test_db.py` use only the Python standard library and run anywhere.
- `test_routes.py` executes end-to-end HTTP checks (CSRF enforcement, required variant checks, out-of-stock rejection, free-delivery cart upgrade, WhatsApp redirect, and admin pricing/stock updates) once Flask is installed from `requirements.txt`.

## Production Deployment

### Option A: Render

1. Push the contents of `flask_app/` to a GitHub repository.
2. Create a new **Web Service** on Render (or deploy using `render.yaml`).
3. Configure:
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
4. Set environment variables:
   - `SHOP_WHATSAPP=250781555266`
   - `ADMIN_PASSWORD=<strong-password>`
   - `SECRET_KEY=<random-hex-secret>`
5. **Persistent storage note:** Render's free filesystem is ephemeral. Attach a persistent disk (e.g. mounted at `/var/data`) and set `DATABASE_PATH=/var/data/boutique.db` and `UPLOAD_FOLDER=/var/data/uploads` (copy initial photos into it) if you want owner edits and uploaded photos to survive redeploys.

### Option B: Linux VPS (Ubuntu + Gunicorn + Nginx)

1. Install dependencies:
   ```bash
   sudo apt update && sudo apt install -y python3-venv nginx
   python3 -m venv /opt/auramart/venv
   /opt/auramart/venv/bin/pip install -r /opt/auramart/requirements.txt
   ```
2. Run Gunicorn bound to localhost via systemd (`/etc/systemd/system/auramart.service`):
   ```ini
   [Unit]
   Description=AuraMart Kigali Storefront
   After=network.target

   [Service]
   User=www-data
   WorkingDirectory=/opt/auramart
   Environment="ADMIN_PASSWORD=replace-with-strong-password"
   Environment="SECRET_KEY=replace-with-random-hex"
   Environment="SHOP_WHATSAPP=250781555266"
   Environment="DATABASE_PATH=/opt/auramart/data/boutique.db"
   ExecStart=/opt/auramart/venv/bin/gunicorn --workers 2 --bind 127.0.0.1:8000 app:app
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```
3. Enable and start the service:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now auramart
   ```
4. Proxy port `80`/`443` in Nginx to `http://127.0.0.1:8000` and enable HTTPS with Certbot.

## Updating Prices & Inventory

- **Via Owner Dashboard:** Visit `/admin`, use **Price TBA Only** to locate unpriced items, enter the amount in RWF, and click **Set Price**.
- **Delivery Eligibility:** Toggle **Enable Free Delivery** / **Disable Free Delivery** per product. Having even one free-delivery item in a customer's bag automatically upgrades their entire Kigali order to free delivery.
- **Hygiene Policy:** Opened perfumes, body mists, and undergarments are non-returnable and displayed in the footer of every page.
