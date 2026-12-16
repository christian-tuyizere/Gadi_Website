# AuraMart — Kigali Boutique Storefront (Flask + SQLite)

Lightweight, mobile-first e-commerce storefront for perfumes, body mists, and men's undergarments priced in RWF with transparent Kigali delivery rules and WhatsApp checkout (`+250781555266`).

## Local Setup

```bash
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
export SHOP_WHATSAPP="250781555266"
export ADMIN_PASSWORD="your_secure_password"
python app.py
```

Open `http://localhost:5000` for the storefront and `http://localhost:5000/admin` for the owner dashboard (default password: `admin123`).

## Deploying on Render (Free Web Service)

1. Push the contents of this folder to a GitHub repository.
2. Create a new **Web Service** on Render.
3. Set **Build Command** to `pip install -r requirements.txt` and **Start Command** to `gunicorn app:app`.
4. Add environment variables: `SHOP_WHATSAPP` (`250781555266`), `ADMIN_PASSWORD`, and `SECRET_KEY`.
