# AuraMart Rwanda
Online shop for AuraMart Kigali. The application is in `flask_app/`.

Render: root directory `flask_app`, build `pip install -r requirements.txt`, start `gunicorn app:app`.

## Settings (Render > Environment, never in Git)
- `ADMIN_PASSWORD`, `SECRET_KEY` (required, long and random)
- `DATABASE_PATH` (on a persistent disk, e.g. `/var/data/boutique.db`)
- Email sign-in code: `BREVO_API_KEY`, `ADMIN_EMAIL`, `OTP_SENDER_EMAIL` (verified in Brevo). All three turn it on.
