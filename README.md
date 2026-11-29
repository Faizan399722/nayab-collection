# Nayab Collection — Hosted Shop (Vercel + Supabase)

Black-and-gold luxury shop for **Nayab Collection** — Ladies Suits, Shoes,
Jewellery & More. Customers sign up / sign in, place orders, and track them.
The owner (Danish Ali) runs everything from the Admin panel. Orders, accounts
and products are saved in **Supabase**, so every visitor sees the same shop
and the admin sees every order — unlike the file version, where each person's
data lived only in their own browser.

**Payments: JazzCash / EasyPaisa and Bank Transfer ONLY (advance payment).
There is NO Cash on Delivery** — not on the site, and the database itself
rejects a COD order if one is ever attempted.

WhatsApp: **03706047273** · Chief Executive: **Danish Ali**

---

## What is in this folder

| File / folder | What it is |
|---|---|
| `index.html` | The whole shop — same design as the file version (black & gold, Cormorant Garamond, hero, categories, shop, bag, checkout, account, admin). |
| `assets/` | The 13 product/hero photos (extracted from the old single file, now real files). |
| `js/app.js` | All shop logic, wired to Supabase Auth + database. |
| `js/seed.js` | Sample catalogue (12 products, WELCOME10) — used **only** when Supabase is not connected yet (demo mode). |
| `js/config.js` | Supabase URL + anon key. Empty placeholder in git; Vercel generates it at build time from env vars. |
| `scripts/inject-config.js` | Build step that writes `js/config.js` from Vercel env vars. |
| `supabase/schema.sql` | Tables, Row Level Security, admin/ban rules, storage bucket. Run once. |
| `supabase/seed.sql` | The 12 starter products, WELCOME10, store settings. Run after schema.sql. |
| `vercel.json` | Vercel build settings (static site, no framework). |
| `.env.example` | The two values you need from Supabase. Never commit real keys. |

---

## Deploy — step by step (about 20–30 minutes)

### Step 1 — Create the Supabase project (free)

1. Go to <https://supabase.com> → **Start your project** → sign in with GitHub or Google.
2. **New project** → name it `nayab-collection` → set a strong **Database Password** (save it somewhere safe — you will need it only if you ever connect directly to the database) → pick a region near Pakistan (e.g. **Singapore / South Asia**) → **Create new project**. Wait ~2 minutes.
3. In the Supabase dashboard, go to **Authentication → Sign In / Providers → Email** and make sure **Email** is enabled. Then open **Authentication → Settings** and turn **OFF "Confirm email"** (otherwise every customer must click a link in their inbox before they can sign in — the shop handles that, but it is much smoother with it off, exactly like the Dukaan Desk setup).
4. Go to **SQL Editor → New query**, paste the whole contents of `supabase/schema.sql`, and click **Run**. It should say "Success. No rows returned."
5. Still in SQL Editor → **New query**, paste `supabase/seed.sql`, click **Run**.
6. Go to **Settings → API** and copy two values:
   - **Project URL** — looks like `https://abcdefghijklm.supabase.co`
   - **anon public key** — a long `eyJ...` token. This one is safe to use in the browser; Row Level Security protects the data. **Never copy the `service_role` key anywhere** — the website does not need it.

### Step 2 — Put the code on GitHub

1. On <https://github.com> create a new repository, e.g. `nayab-collection-shop` (Public or Private — either works).
2. Upload this whole folder to it (or from your computer):
   ```bash
   git init
   git add .
   git commit -m "Nayab Collection shop — Vercel + Supabase"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/nayab-collection-shop.git
   git push -u origin main
   ```
   **Check before pushing:** `js/config.js` must still have empty `url` / `anonKey` values, and there must be no `.env` file. The `.gitignore` already excludes them.

### Step 3 — Deploy on Vercel (free)

1. Go to <https://vercel.com> → sign up / sign in (with the same GitHub account is easiest).
2. **Add New → Project → Import** the `nayab-collection-shop` repository.
3. Vercel will detect the settings from `vercel.json` automatically (Framework: Other, Build Command: `node scripts/inject-config.js`, Output Directory: `.`). Leave them as they are.
4. Open **Environment Variables** and add exactly these two:
   - `NEXT_PUBLIC_SUPABASE_URL` = your Project URL from Step 1
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your anon public key from Step 1
5. Click **Deploy**. After ~1 minute you get a live link like
   `https://nayab-collection-shop.vercel.app` — that is your public shop.
   Share that link on TikTok, WhatsApp and Instagram.

### Step 4 — Make yourself the admin (one time)

The old file version used the passcode `nayab786`. On the hosted site the
admin is a real account, and the passcode is only used **once**, to claim
the very first admin — after that it stops working forever:

1. Open your live shop → **Sign In → Create Account** and make your own
   account (your name, email, phone, password).
2. Click **Admin** in the top-right. Enter the passcode `nayab786` and click
   **Open Admin Panel**.
3. You are now the admin. The Admin panel opens, and from now on the
   passcode gate will refuse everyone — including you — because an admin
   already exists. You get in simply by being signed in as your admin account.
4. To make a second person an admin later, run this in the Supabase SQL Editor
   (replace the email with theirs):
   ```sql
   update public.profiles set is_admin = true where email = 'their@email.com';
   ```

### Step 5 — Test it end to end (5 minutes)

1. As a **customer**: create a second (test) account, add a suit to the bag,
   apply `WELCOME10`, check out with **JazzCash / EasyPaisa**, and place the order.
2. As **admin**: sign in with your admin account → **Admin** → **Orders** —
   the test order must be there. Change its status to Confirmed, then
   Delivered. Go to **Products** and edit a price, then change it back.
3. Check the test customer's **My Account** — the order is listed there too.
4. Delete the test order from Admin → Orders when you are done testing.

---

## How the owner runs the shop (Admin panel)

Open the live site → **Admin** (top-right) while signed in as the admin.

| Tab | What you can do |
|---|---|
| **Dashboard** | Total revenue, total orders, customers, products live. |
| **Orders** | See every customer's order, change status (Pending → Confirmed → Shipped → Delivered / Cancelled), delete an order. |
| **Products** | **Add** a product (name, price, compare-at price, stock, category, description, photo), **Edit** any product, **Delete** a product — it disappears from the shop at once. For the photo you can pick a starter image, **upload a new photo** (saved in Supabase Storage, bucket `product-images`), or paste an image URL. |
| **Customers** | See every registered customer and how many orders they placed. **Ban User** with a reason — a banned customer cannot sign in or place an order, and is told the reason. **Unban** reverses it. |
| **Promo Codes** | Create a code (e.g. `EID20`, 20% off) or delete one. `WELCOME10` (10% off) is already there. |
| **Store Settings** | Announcement bar text, store phone / WhatsApp, delivery fee, "free delivery over Rs ___". **Payment details:** JazzCash number, EasyPaisa number, and bank details — these are shown to customers at checkout, and they pay in advance. **Cash on Delivery is not an option and cannot be added from here** — that is deliberate. |

**Payments — how money actually moves:** there is no card/bank gateway in
this shop. The customer chooses JazzCash / EasyPaisa or Bank Transfer,
places the order, then sends you the payment (to the number / bank details
you set in Store Settings) and confirms on WhatsApp (03706047273). You mark
the order **Paid** / **Confirmed** in Admin once the money arrives, then
dispatch. If you ever want automatic card payments, that is a separate
gateway setup (Stripe / a Pakistani gateway) — ask before adding one, it
needs a business account and has fees.

---

## Demo mode (before Supabase is connected)

If you open `index.html` without Supabase configured, a gold banner at the
top says **"Demo mode — Supabase is not connected yet"**. The 12 sample
products still show, but sign-in and ordering are switched off with a clear
message instead of failing silently. Connect Supabase (Step 1–3 above) and
the banner disappears. (Locally, `js/config.js` is intentionally not in git,
so a fresh clone may show a harmless 404 for it in the browser console —
the site falls back to demo mode. On Vercel the build step generates it.)

## Costs

- **Supabase free plan:** enough for a small shop (50,000 monthly active
  users, 500 MB database, 1 GB storage). You will only pay if the shop grows
  far past that.
- **Vercel free (Hobby) plan:** enough for this static site.
- **No other cost** for the website itself. Domain is optional — Vercel
  gives you a free `*.vercel.app` link; a custom domain (e.g.
  `nayabcollection.pk`) costs roughly $10–15/year from a registrar and can
  be added in Vercel → Settings → Domains later.

## Troubleshooting

- **"Demo mode" banner on the live site** → the two Vercel env vars are
  missing or wrong. Vercel → Project → Settings → Environment Variables →
  fix them → **Deployments → ⋯ → Redeploy**.
- **Sign-up says "confirm your email"** → you left "Confirm email" ON in
  Supabase (Step 1.3). Turn it off, or confirm from the inbox and sign in.
- **Admin button says "An admin already exists"** → someone already
  claimed the first admin. Use the SQL in Step 4 to promote your account.
- **Product photo upload fails** → the `product-images` bucket or its
  policies did not get created. Re-run `supabase/schema.sql` (it is safe to
  re-run) and check **Storage** in the Supabase dashboard.
- **Orders not appearing for admin** → make sure you are signed in with the
  admin account (the one that claimed first admin), not the test customer.
