# AuraMart — Beginner Guide (VS Code + Going Live)

This guide is written for **zero programming experience**. You do not need to write any code — just copy and paste the commands below.

---

## Part 1: Run AuraMart on Your Computer (VS Code)

### Step 1: Install two free tools
1. **Python 3** — Download from [https://www.python.org/downloads/](https://www.python.org/downloads/)
   - **Important on Windows:** On the very first screen of the installer, check the box that says **"Add Python to PATH"** before clicking Install Now.
2. **Visual Studio Code (VS Code)** — Download from [https://code.visualstudio.com/](https://code.visualstudio.com/) and install it with default settings.

### Step 2: Unzip and open the folder in VS Code
1. Right-click **`auramart-kigali-production.zip`** and extract/unzip it.
2. Open **VS Code**.
3. Click **File -> Open Folder...** and select the extracted **`flask_app`** folder.
4. If VS Code asks "Do you trust the authors of the files in this folder?", click **Yes, I trust the authors**.

### Step 3: Open the built-in Terminal
In VS Code's top menu, click **Terminal -> New Terminal**. A small command panel opens at the bottom.

### Step 4: Copy & paste these commands (one at a time, press Enter)

**On Windows:**
```powershell
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

**On Mac or Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app.py
```

You should see a line ending with:
`Running on http://127.0.0.1:5000`

*(Keep that terminal open while you view the shop. Press `Ctrl + C` whenever you want to stop it.)*

### Step 5: Open your shop in a browser
- **Customer store:** [http://localhost:5000](http://localhost:5000)
- **Private Owner Dashboard:** [http://localhost:5000/admin](http://localhost:5000/admin)

Notice there is **no Admin button** and **no zip download** anywhere on the customer store — shoppers only see your products, delivery rules, shopping bag, and WhatsApp link.

### Step 6: Create your secret Owner Password (first time only)
1. Go to `http://localhost:5000/admin`.
2. You will see a **Create Owner Password** screen.
3. Choose a strong password (at least 8 characters), type it twice, and click **Save Password & Enter Dashboard**.
4. Your password is stored safely as a scrambled hash in the database — never in plain text, and never in the website code.
5. **Bookmark `http://localhost:5000/admin`** so you can return anytime.

---

## Part 2: Put AuraMart Online So Customers Can Visit It (Render)

### Step 1: Create a free GitHub account and upload `flask_app`
1. Sign up at [https://github.com](https://github.com).
2. Click the **+** button (top right) -> **New repository**.
3. Name it `auramart-kigali`, choose **Private** (recommended so your code stays private), and click **Create repository**.
4. Upload the **contents** of the `flask_app` folder into the repository (do **not** upload `venv/`, `.env`, or `boutique.db` — leave those out).

### Step 2: Deploy on Render
1. Sign up at [https://render.com](https://render.com) (you can sign in with your GitHub account).
2. Click **New + -> Web Service**.
3. Select your `auramart-kigali` repository.
4. Fill in these settings:
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
5. Click **Advanced -> Add Environment Variable** and add these 4 settings:
   - `SHOP_WHATSAPP` = `250781555266`
   - `SHOP_NAME` = `AuraMart`
   - `ADMIN_PASSWORD` = *(your strong secret password — only you know this)*
   - `SECRET_KEY` = *(click "Generate" if available, or paste a long random sentence/string of 40+ characters)*
   - `FLASK_ENV` = `production`
6. Click **Create Web Service** and wait 2–3 minutes for it to build.

### Step 3: Visit your live store
Render gives you a link like `https://auramart-kigali.onrender.com`:
- Share `https://auramart-kigali.onrender.com` with customers on WhatsApp and Instagram.
- Keep `https://auramart-kigali.onrender.com/admin` private for yourself (bookmark it on your phone). Sign in with the `ADMIN_PASSWORD` you entered on Render.

### Important Note About Saving Edits Online
On Render's **free** plan, the server resets its temporary storage whenever it restarts or redeploys.
- That means the 76 built-in products always stay safe, **but** any new prices or photos you change in `/admin` can reset after a redeploy unless you attach a **Persistent Disk** on a paid Render plan (mounted at `/var/data`) with:
  - `DATABASE_PATH` = `/var/data/boutique.db`
  - `UPLOAD_FOLDER` = `/var/data/uploads`
- When you start getting regular orders, adding that small disk keeps every price edit and new product photo permanently saved.

---

## Need to Change Something Later?
- **Change prices or stock:** Visit `/admin` on your store, filter by **Price TBA Only**, type the RWF amount, and click **Set Price**.
- **Toggle Free Delivery:** Click **Enable Free Delivery** / **Disable Free Delivery** on any product. One qualifying item in a customer's bag automatically upgrades their entire Kigali order to free delivery.
- **Stop the local server in VS Code:** Click inside the Terminal and press **`Ctrl + C`**.
- **Start it again another day:** Open `flask_app` in VS Code -> open Terminal -> run `venv\Scripts\activate` (Windows) or `source venv/bin/activate` (Mac) -> run `python app.py`.

---

## Part 3: Turn On Hosted Payment Link (Easiest — Zero API Keys)

Want customers to get a real MTN MoMo, Airtel Money, or Card payment prompt **without touching any API keys or code**?

1. Create a merchant account with **Flutterwave**, **Pesapal**, or **IremboPay**.
2. Create a **Payment Link** in their dashboard and copy the link (it starts with `https://...`).
3. Open your private Owner Dashboard (`/admin`), paste the link inside **Hosted Payment Link (No API Keys Needed)**, and click **Save Payment Link**.
4. Done! Customers now see a clean **Pay Now** button on their order confirmation page (no `*182#` numbers shown). When you receive their payment email/SMS, click **Confirm Payment Received** inside `/admin`.

*(Tip: If you host on Render's free plan, also add `PAYMENT_LINK_URL` = your link inside Render -> Environment Variables so it stays saved after redeploys.)*

### Optional Advanced Upgrade: Automatic API Push Confirmation (Flutterwave v3)
If you later want orders to mark themselves **Paid** automatically without checking emails/SMS:
1. In your Flutterwave Dashboard: copy your **Secret Key** (`Settings -> API Keys`), create a random **Secret Hash** (`Settings -> Webhooks`), and set Webhook URL to `https://YOUR-SITE-LINK/webhooks/flutterwave`.
2. Add these 3 settings in `.env` or **Render -> Environment Variables**:
   - `FLW_SECRET_KEY` = *(your Flutterwave Secret Key)*
   - `FLW_SECRET_HASH` = *(the exact Secret Hash you created)*
   - `FLW_DEFAULT_EMAIL` = *(your email address for receipts)*
3. Restart your app. The order page switches automatically to **Instant Pay — MTN MoMo / Airtel Money** with live automatic confirmation.

---

## Security Built Into Your Store
- No public Admin buttons or source-code download links on the customer storefront.
- No default weak password baked into the code (you set your own secret password on first launch or via `ADMIN_PASSWORD`).
- Passwords are stored securely hashed (never readable plain text).
- Automatic lockout after 5 wrong sign-in attempts in 10 minutes.
- Session rotation on sign-in, protected form tokens on every action, and POST-only sign-out.
- Payment gateway secret keys stay strictly on the server; every webhook and confirmation is verified directly with Flutterwave before marking an order Paid.
- Uploaded photos are verified by real file contents (PNG, JPG, WEBP only) and capped at 5 MB.
- Browser security headers and a strict Content Security Policy (zero inline scripts or styles).
- Control characters stripped from WhatsApp receipts and phone numbers sanitized to digits only.
