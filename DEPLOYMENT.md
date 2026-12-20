# AuraMart — Setup, Testing & Deployment Guide

This workspace contains two synchronized versions of **AuraMart Kigali**:

1. **Interactive Web Preview (`src/`)** — React + Vite + Tailwind storefront with local state persistence (`localStorage`).
2. **Standalone Production App (`flask_app/`)** — Modular Python Flask + SQLite storefront ready for Render, Railway, or a Linux VPS, also packaged at `public/auramart-kigali.zip`.

## Interactive Preview (Node / Vite)

```bash
npm install
npm run dev      # Local dev server on port 3000
npm test         # Run automated cart, pricing, stock & checkout tests
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Production bundle in dist/
```

Shared commerce logic lives in `src/utils/commerce.ts` and is covered by `src/__tests__/commerce.test.ts`.
Design tokens (`--am-*`), `:focus-visible` states, and reduced-motion rules are centralized in `src/index.css`.

## Standalone Flask Storefront (`flask_app/`)

See [`flask_app/README.md`](flask_app/README.md) for full local setup, environment variable reference, Render Blueprint (`flask_app/render.yaml`), and Linux VPS (Gunicorn + systemd + Nginx) deployment instructions.

Quick start:

```bash
cd flask_app
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python3 -m unittest discover -s tests -v
python app.py
```

Key environment variables:
- `ADMIN_PASSWORD` — Owner dashboard password (default `admin123`; change before deploying).
- `SECRET_KEY` — Persistent random key for sessions & CSRF protection.
- `SHOP_WHATSAPP` — Order destination number (`250781555266`).
- `DATABASE_PATH` — Optional persistent path for `boutique.db`.
