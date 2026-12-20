"""WSGI and local development entry point for AuraMart Kigali."""

import os

from auramart import create_app

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
