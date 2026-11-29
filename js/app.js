"use strict";
/* ==========================================================================
   Nayab Collection — hosted version (Vercel + Supabase)
   Same black-and-gold shop as the static file, but accounts, orders,
   products, promos and settings live in Supabase, so every customer and
   the admin see the same data.
   - Bag + wishlist stay on the device (localStorage) — that is normal for
     a shop; the ORDER is what gets saved centrally when placed.
   - Payments: JazzCash / EasyPaisa and Bank Transfer ONLY. No Cash on
     Delivery anywhere (the database rejects it too).
   - If Supabase is not configured (empty js/config.js), the site runs in
     DEMO mode: the sample catalogue loads, and a banner says so clearly.
     Sign-in and orders are disabled in demo mode instead of failing
     silently or pretending to work.
   ========================================================================== */

var ADMIN_SETUP_PASSCODE = "nayab786"; /* first-admin claim only (see README) */
var CATS = { suits: "Ladies Suits", shoes: "Shoes", jewellery: "Jewellery", more: "& More" };
var PAYMENTS = ["JazzCash / EasyPaisa", "Bank Transfer"]; /* no COD, ever */

/* ---------- Supabase client ----------
 * The Supabase JS library is loaded dynamically (not as a blocking
 * <script> tag) so that a slow/unreachable CDN can never block the shop
 * from rendering: if it fails to load, the site falls back to demo mode
 * with a clear banner instead of a blank page. */
var CFG = (window.NAYAB_CONFIG || {});
var SUPABASE_URL = CFG.url || "";
var SUPABASE_ANON_KEY = CFG.anonKey || "";
var sb = null;
var DB_CONNECTED = false;
var DEMO_MODE = true; /* set by boot() once the library/config are checked */
function loadSupabaseLib() {
  return new Promise(function (resolve) {
    if (window.supabase) return resolve(true);
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    var done = false;
    var finish = function (ok) { if (!done) { done = true; resolve(ok); } };
    s.onload = function () { finish(!!window.supabase); };
    s.onerror = function () { finish(false); };
    setTimeout(function () { finish(!!window.supabase); }, 6000);
    document.head.appendChild(s);
  });
}
async function boot() {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    var libOk = await loadSupabaseLib();
    if (libOk) {
      try {
        sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        DB_CONNECTED = true; DEMO_MODE = false;
      } catch (e) { sb = null; DB_CONNECTED = false; DEMO_MODE = true; }
    } else {
      showBanner("Supabase is configured, but the Supabase library could not be loaded — check your internet connection and refresh the page.");
    }
  }
  await loadStorefront();
  await refreshAuth();
}

/* ---------- Data (loaded from Supabase, or from js/seed.js in demo) --- */
var products = [];
var orders = [];      /* orders visible to the current user (own, or all for admin) */
var promos = [];
var settings = {
  announce: "Free delivery across Pakistan on orders over Rs 10,000 · Use code WELCOME10 for 10% off",
  phone: "03706047273", fee: 300, freeOver: 10000,
  jazzcash_number: "", easypaisa_number: "", bank_details: ""
};
var IMG_OPTIONS = (window.NAYAB_SEED && window.NAYAB_SEED.img_options) || [];

/* ---------- State (this session / device only) ------------------------ */
var state = { cat: "all", bag: [], wish: [], user: null, profile: null, promo: null, qv: null, qvSize: null, qvQty: 1, isAdmin: false };
try {
  state.bag = JSON.parse(localStorage.getItem("nayab_bag") || "[]");
  state.wish = JSON.parse(localStorage.getItem("nayab_wish") || "[]");
} catch (e) { state.bag = []; state.wish = []; }
function saveBagWish() {
  try {
    localStorage.setItem("nayab_bag", JSON.stringify(state.bag));
    localStorage.setItem("nayab_wish", JSON.stringify(state.wish));
  } catch (e) { /* private mode etc. — bag still works for this visit */ }
}

/* ---------- Helpers ---------- */
function $(id) { return document.getElementById(id); }
function rs(n) { return "Rs " + Number(n || 0).toLocaleString("en-PK"); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function stars(r) { var full = Math.round(r || 0); var s = ""; for (var i = 0; i < 5; i++) s += i < full ? "★" : "☆"; return s; }
function prod(id) { for (var i = 0; i < products.length; i++) if (products[i].id === id) return products[i]; return null; }
function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 2600); }
function todayStr() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function stripCod(text) { /* defence in depth: never display a COD mention */
  return String(text || "").replace(/[^·]*cash on delivery[^·]*·?\s*/gi, "").replace(/\s+·\s+$/, "").trim();
}

/* Normalise a Supabase product row into the shape the shop UI expects. */
function normProduct(row) {
  return {
    id: row.id, name: row.name, cat: row.category, price: row.price,
    was: row.sale_price || 0, stock: row.stock, rating: row.rating || 0,
    reviews: row.reviews || 0, badge: row.badge || "",
    sizes: (row.sizes && row.sizes.length) ? row.sizes : ["One Size"],
    desc: row.description || "", img: row.image_url || "", active: row.active !== false
  };
}
/* Normalise a Supabase order row into the shape the UI expects. */
function normOrder(row) {
  return {
    dbId: row.id, id: row.order_number || row.id, userId: row.user_id,
    customer: row.customer_name, email: row.email || "", phone: row.phone || "",
    city: row.city || "", address: row.address || "",
    items: row.items || [], subtotal: row.subtotal, discount: row.discount,
    delivery: row.delivery, total: row.total, payment: row.payment_method,
    paymentStatus: row.payment_status, status: row.status,
    date: String(row.created_at || "").slice(0, 10) || todayStr(), note: row.note || ""
  };
}

/* ---------- Load storefront data ---------- */
async function loadStorefront() {
  if (DEMO_MODE) {
    var seed = window.NAYAB_SEED || { products: [], promos: [], settings: settings };
    products = seed.products.slice();
    promos = seed.promos.slice();
    if (seed.settings) settings = seed.settings;
    orders = loadDemoOrders();
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      showBanner("Demo mode — Supabase is not connected yet. These are sample products; sign-in and ordering are switched off until Supabase is connected (see README.md).");
    }
    renderProducts(); renderBag(); updateBadges();
    applySettingsToPage();
    return;
  }
  var p = await sb.from("products").select("*").eq("active", true).order("created_at", { ascending: true });
  if (p.error) { showBanner("Could not load products from Supabase: " + p.error.message); products = []; }
  else products = (p.data || []).map(normProduct);
  var pr = await sb.from("promos").select("*").eq("active", true);
  promos = pr.error ? [] : (pr.data || []).map(function (r) { return { code: r.code, off: r.off_percent }; });
  var st = await sb.from("settings").select("*").eq("id", 1).maybeSingle();
  if (!st.error && st.data) {
    settings = {
      announce: st.data.announce, phone: st.data.phone, fee: st.data.delivery_fee,
      freeOver: st.data.free_over, jazzcash_number: st.data.jazzcash_number || "",
      easypaisa_number: st.data.easypaisa_number || "", bank_details: st.data.bank_details || ""
    };
  }
  renderProducts(); renderBag(); updateBadges();
  applySettingsToPage();
}
function applySettingsToPage() {
  var clean = stripCod(settings.announce);
  if ($("announceBar")) $("announceBar").textContent = clean;
  if ($("storePhone")) $("storePhone").textContent = settings.phone;
}
function showBanner(msg) {
  var b = $("supabaseBanner");
  if (!b) return;
  b.style.display = "block"; b.textContent = msg;
}
function loadDemoOrders() {
  try { return JSON.parse(localStorage.getItem("nayab_demo_orders") || "[]"); }
  catch (e) { return []; }
}
function saveDemoOrders() {
  try { localStorage.setItem("nayab_demo_orders", JSON.stringify(orders)); } catch (e) {}
}

/* ---------- STOREFRONT ---------- */
function filterCat(cat) {
  state.cat = cat;
  var chips = document.querySelectorAll("#catChips .chip");
  chips.forEach(function (c) { c.classList.toggle("on", c.getAttribute("data-cat") === cat); });
  var titles = { all: "All Products", suits: "Ladies Suits", shoes: "Shoes", jewellery: "Jewellery", more: "& More" };
  $("shopTitle").innerHTML = titles[cat] || "All Products";
  renderProducts();
  var el = $("shop"); if (el) el.scrollIntoView({ behavior: "smooth" });
}
function renderProducts() {
  var q = ($("searchInput").value || "").toLowerCase().trim();
  var sort = $("sortSel").value;
  var list = products.filter(function (p) {
    return (state.cat === "all" || p.cat === state.cat) && (!q || p.name.toLowerCase().indexOf(q) > -1 || CATS[p.cat].toLowerCase().indexOf(q) > -1);
  });
  if (sort === "low") list.sort(function (a, b) { return a.price - b.price; });
  if (sort === "high") list.sort(function (a, b) { return b.price - a.price; });
  if (sort === "name") list.sort(function (a, b) { return a.name.localeCompare(b.name); });
  var g = $("productGrid");
  g.innerHTML = list.map(function (p) {
    var wished = state.wish.indexOf(p.id) > -1;
    var stockNote = p.stock <= 0 ? '<div class="stock-note out">Out of stock</div>' : (p.stock <= 5 ? '<div class="stock-note low">Only ' + p.stock + ' left</div>' : '<div class="stock-note">In stock</div>');
    return '<article class="card">'
      + '<div class="ph" onclick="openQuickView(\'' + p.id + '\')">'
      + (p.badge ? '<span class="badge' + (p.badge === "New" ? " new" : "") + '">' + esc(p.badge) + '</span>' : '')
      + '<img src="' + esc(p.img) + '" alt="' + esc(p.name) + '" loading="lazy" />'
      + '</div>'
      + '<div class="body">'
      + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><span class="cat">' + CATS[p.cat] + '</span>'
      + '<button class="wish-btn' + (wished ? " on" : "") + '" onclick="toggleWish(\'' + p.id + '\')" aria-label="Toggle wishlist" style="position:static;width:36px;height:36px;flex:none"><svg viewBox="0 0 24 24" fill="' + (wished ? "#e0655f" : "none") + '" stroke="currentColor" stroke-width="1.7"><path d="M12 20.5s-7-4.3-9.3-8.6C1.2 8.9 3 5.5 6.2 5.5c1.9 0 3.2 1 4 2.3.4.6 1 .6 1.4 0 .8-1.3 2.1-2.3 4-2.3 3.2 0 5 3.4 3.5 6.4C19 16.2 12 20.5 12 20.5z"/></svg></button></div>'
      + '<h3 onclick="openQuickView(\'' + p.id + '\')">' + esc(p.name) + '</h3>'
      + '<div class="stars">' + stars(p.rating) + '<span>' + (p.rating ? p.rating.toFixed(1) : "") + (p.reviews ? " (" + p.reviews + ")" : "") + '</span></div>'
      + '<div class="price-row"><span class="price">' + rs(p.price) + '</span>' + (p.was ? '<span class="was">' + rs(p.was) + '</span>' : '') + '</div>'
      + stockNote
      + '<div class="actions"><button class="add-btn" ' + (p.stock <= 0 ? "disabled" : "") + ' onclick="quickAdd(\'' + p.id + '\')">' + (p.stock <= 0 ? "Sold Out" : "Add to Bag") + '</button>'
      + '<button class="quick-btn" onclick="openQuickView(\'' + p.id + '\')">View</button></div>'
      + '</div></article>';
  }).join("");
  $("noResults").style.display = list.length ? "none" : "block";
}
function toggleWish(id) {
  var i = state.wish.indexOf(id);
  if (i > -1) { state.wish.splice(i, 1); toast("Removed from wishlist"); }
  else { state.wish.push(id); toast("Added to wishlist ♡"); }
  saveBagWish(); updateBadges(); renderProducts();
  if ($("accountView").classList.contains("on")) renderAccount();
}
function toggleWishlistView() {
  if (!state.wish.length) { toast("Your wishlist is empty — tap a heart to save a piece"); return; }
  if (!state.user) { openAuth(); toast("Sign in to see your wishlist"); return; }
  openAccount();
}
function updateBadges() {
  var n = state.bag.reduce(function (a, i) { return a + i.qty; }, 0);
  $("bagCount").style.display = n ? "grid" : "none"; $("bagCount").textContent = n;
  $("wishCount").style.display = state.wish.length ? "grid" : "none"; $("wishCount").textContent = state.wish.length;
}

/* ---------- QUICK VIEW ---------- */
function openQuickView(id) {
  var p = prod(id); if (!p) return;
  state.qv = p; state.qvSize = p.sizes[0]; state.qvQty = 1;
  $("qvImg").src = p.img; $("qvImg").alt = p.name;
  $("qvCat").textContent = CATS[p.cat].replace("&amp;", "&");
  $("qvName").textContent = p.name;
  $("qvPrice").textContent = rs(p.price);
  $("qvWas").textContent = p.was ? rs(p.was) : "";
  $("qvDesc").textContent = p.desc;
  $("qvSizeLabel").textContent = p.cat === "shoes" ? "Shoe Size (EU)" : (p.sizes.length === 1 ? "Size" : "Suit Size");
  renderQvSizes(); updateQv();
  openLayer("qvModal");
}
function renderQvSizes() {
  $("qvSizes").innerHTML = state.qv.sizes.map(function (s) {
    return '<button type="button" class="size-btn' + (s === state.qvSize ? " on" : "") + '" onclick="qvSetSize(\'' + s + '\')">' + esc(s) + '</button>';
  }).join("");
}
function qvSetSize(s) { state.qvSize = s; renderQvSizes(); }
function qvQtyChange(d) { state.qvQty = Math.max(1, Math.min(state.qv.stock || 1, state.qvQty + d)); updateQv(); }
function updateQv() {
  $("qvQty").textContent = state.qvQty;
  $("qvStock").textContent = state.qv.stock <= 0 ? "Out of stock" : (state.qv.stock <= 5 ? "Only " + state.qv.stock + " left in stock" : "In stock, ready to ship");
  $("qvStock").className = "stock-note" + (state.qv.stock <= 0 ? " out" : (state.qv.stock <= 5 ? " low" : ""));
  $("qvAdd").disabled = state.qv.stock <= 0;
  $("qvAdd").textContent = state.qv.stock <= 0 ? "Sold Out" : "Add to Bag — " + rs(state.qv.price * state.qvQty);
  var wished = state.wish.indexOf(state.qv.id) > -1;
  $("qvWish").textContent = wished ? "♥ In Your Wishlist" : "♡ Add to Wishlist";
}
function qvToggleWish() { toggleWish(state.qv.id); updateQv(); }
function qvAddToBag() { addToBag(state.qv.id, state.qvSize, state.qvQty); closeAll(); openBag(); }
function quickAdd(id) { var p = prod(id); addToBag(id, p.sizes[Math.min(1, p.sizes.length - 1)], 1); toast(p.name + " added to your bag"); }

/* ---------- BAG ---------- */
function addToBag(id, size, qty) {
  var found = null;
  state.bag.forEach(function (i) { if (i.pid === id && i.size === size) found = i; });
  if (found) found.qty += qty; else state.bag.push({ pid: id, size: size, qty: qty });
  saveBagWish(); updateBadges(); renderBag();
}
function bagTotals() {
  var sub = state.bag.reduce(function (a, i) { var p = prod(i.pid); return a + (p ? p.price * i.qty : 0); }, 0);
  var disc = state.promo ? Math.round(sub * state.promo.off / 100) : 0;
  var del = state.bag.length === 0 ? 0 : ((sub - disc) >= settings.freeOver ? 0 : settings.fee);
  return { sub: sub, disc: disc, del: del, total: sub - disc + del };
}
function renderBag() {
  var box = $("bagItems");
  if (!state.bag.length) {
    box.innerHTML = '<p class="empty-note">Your bag is empty.<br/>Beautiful things are waiting in the shop.</p>';
  } else {
    box.innerHTML = state.bag.map(function (i, idx) {
      var p = prod(i.pid); if (!p) return "";
      return '<div class="bag-item"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '" />'
        + '<div style="flex:1;min-width:0"><h4>' + esc(p.name) + '</h4>'
        + '<div class="meta">Size: ' + esc(i.size) + ' · ' + rs(p.price) + '</div>'
        + '<div class="row"><span class="qty"><button onclick="bagQty(' + idx + ',-1)">−</button><span>' + i.qty + '</span><button onclick="bagQty(' + idx + ',1)">+</button></span>'
        + '<b style="color:var(--gold-2)">' + rs(p.price * i.qty) + '</b></div>'
        + '<button class="rm-btn" onclick="bagRemove(' + idx + ')">Remove</button></div></div>';
    }).join("");
  }
  var t = bagTotals();
  $("bagSubtotal").textContent = rs(t.sub);
  $("bagDiscountRow").style.display = t.disc ? "flex" : "none";
  $("bagDiscount").textContent = "− " + rs(t.disc);
  $("bagDelivery").innerHTML = t.del === 0 && state.bag.length ? '<span class="free">FREE</span>' : rs(t.del);
  $("bagTotal").textContent = rs(t.total);
}
function bagQty(idx, d) {
  var i = state.bag[idx]; if (!i) return;
  var p = prod(i.pid);
  i.qty += d;
  if (i.qty <= 0) state.bag.splice(idx, 1);
  if (p && i.qty > p.stock) i.qty = p.stock;
  saveBagWish(); updateBadges(); renderBag();
}
function bagRemove(idx) { state.bag.splice(idx, 1); saveBagWish(); updateBadges(); renderBag(); }
function applyPromo() {
  var code = ($("promoInput").value || "").trim().toUpperCase();
  var msg = $("promoMsg");
  var found = null;
  promos.forEach(function (pr) { if (pr.code === code) found = pr; });
  if (found) { state.promo = found; msg.textContent = "✓ " + found.code + " applied — " + found.off + "% off"; msg.className = "promo-msg ok"; }
  else { state.promo = null; msg.textContent = "That code is not active right now."; msg.className = "promo-msg err"; }
  renderBag();
}
function openBag() { renderBag(); $("bagDrawer").classList.add("on"); $("scrim").classList.add("on"); }
function orderViaWhatsApp() {
  if (!state.bag.length) { toast("Your bag is empty"); return; }
  var t = bagTotals();
  var lines = state.bag.map(function (i) { var p = prod(i.pid); return "• " + p.name + " (Size " + i.size + ") x" + i.qty + " — " + rs(p.price * i.qty); });
  var text = "Assalam-o-Alaikum! I want to order from Nayab Collection:\n" + lines.join("\n") + "\nTotal: " + rs(t.total) + (t.disc ? " (incl. " + rs(t.disc) + " promo discount)" : "");
  window.open("https://wa.me/92" + settings.phone.replace(/^0/, "") + "?text=" + encodeURIComponent(text), "_blank");
}

/* ---------- LAYERS ---------- */
function openLayer(id) { $(id).classList.add("on"); $("scrim").classList.add("on"); }
function closeAll() {
  document.querySelectorAll(".modal").forEach(function (m) { m.classList.remove("on"); });
  $("bagDrawer").classList.remove("on"); $("scrim").classList.remove("on");
}
function closePageViews() {
  document.querySelectorAll(".pageview").forEach(function (v) { v.classList.remove("on"); });
  document.body.style.overflow = "";
}
function openPage(id) { closeAll(); closePageViews(); $(id).classList.add("on"); document.body.style.overflow = "hidden"; $(id).scrollTop = 0; }
function goHome(e) { if (e) e.preventDefault(); closePageViews(); window.scrollTo({ top: 0, behavior: "smooth" }); }
document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeAll(); } });

/* ---------- AUTH (Supabase Auth — shared accounts) ---------- */
function openAuth(e) { if (e) e.preventDefault(); if (state.user) { openAccount(); return; } openLayer("authModal"); }
function onAccountClick() { if (state.user) openAccount(); else openLayer("authModal"); }
function authTab(which) {
  $("tabSignin").classList.toggle("on", which === "signin");
  $("tabSignup").classList.toggle("on", which === "signup");
  $("signinForm").style.display = which === "signin" ? "block" : "none";
  $("signupForm").style.display = which === "signup" ? "block" : "none";
  $("authTitle").textContent = which === "signin" ? "Welcome Back" : "Join Nayab Collection";
  $("authErr").classList.remove("on");
}
function authError(msg) { var e = $("authErr"); e.textContent = msg; e.classList.add("on"); }
function demoBlocked() {
  authError("Supabase is not connected yet, so accounts are switched off in demo mode. Connect Supabase (README.md) and this will work.");
  return true;
}
async function loadProfile(userId) {
  var r = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (r.error || !r.data) return null;
  return r.data;
}
async function setSessionFromUser(user) {
  var profile = await loadProfile(user.id);
  if (!profile) { /* trigger may lag a moment on first sign-up — retry once */
    await new Promise(function (res) { setTimeout(res, 800); });
    profile = await loadProfile(user.id);
  }
  if (profile && profile.banned) {
    await sb.auth.signOut();
    authError("This account has been suspended by the store" + (profile.ban_reason ? " — Reason: " + profile.ban_reason : "") + ". Please contact us on WhatsApp " + settings.phone + " if you think this is a mistake.");
    return false;
  }
  state.user = { id: user.id, name: (profile && profile.name) || (user.user_metadata && user.user_metadata.name) || user.email, email: user.email, phone: (profile && profile.phone) || (user.user_metadata && user.user_metadata.phone) || "" };
  state.profile = profile;
  state.isAdmin = !!(profile && profile.is_admin);
  $("accountLabel").textContent = "My Account";
  var chip = $("userChip"); chip.classList.add("on"); chip.textContent = "♡ " + state.user.name;
  $("coName").value = state.user.name; $("coPhone").value = state.user.phone || "";
  return true;
}
async function doSignin(e) {
  e.preventDefault();
  if (DEMO_MODE) return demoBlocked();
  var email = $("siEmail").value.trim(), pass = $("siPass").value;
  var r = await sb.auth.signInWithPassword({ email: email, password: pass });
  if (r.error) return authError(r.error.message);
  var ok = await setSessionFromUser(r.data.user);
  if (!ok) return;
  closeAll(); toast("Welcome back, " + state.user.name.split(" ")[0] + " ♡");
  await refreshOrders();
}
async function doSignup(e) {
  e.preventDefault();
  if (DEMO_MODE) return demoBlocked();
  var name = $("suName").value.trim(), email = $("suEmail").value.trim(),
      phone = $("suPhone").value.trim(), pass = $("suPass").value;
  var r = await sb.auth.signUp({ email: email, password: pass, options: { data: { name: name, phone: phone } } });
  if (r.error) return authError(r.error.message);
  if (!r.data.session) {
    /* Email confirmation is ON in this Supabase project: the account exists
       but the user must confirm from their inbox before signing in. */
    closeAll();
    toast("Account created — please confirm your email, then sign in.");
    return;
  }
  var ok = await setSessionFromUser(r.data.user);
  if (!ok) return;
  closeAll(); toast("Account created — welcome to Nayab Collection ♡");
  await refreshOrders();
}
async function signOut() {
  if (sb) await sb.auth.signOut();
  state.user = null; state.profile = null; state.isAdmin = false;
  $("accountLabel").textContent = "Sign In";
  $("userChip").classList.remove("on");
  closePageViews(); toast("Signed out. See you soon ♡");
}
async function refreshAuth() {
  if (DEMO_MODE) return;
  var s = await sb.auth.getSession();
  if (s.data && s.data.session && s.data.session.user) {
    await setSessionFromUser(s.data.session.user);
    await refreshOrders();
  }
  sb.auth.onAuthStateChange(async function (event, session) {
    if (event === "SIGNED_OUT") { state.user = null; state.profile = null; state.isAdmin = false; }
    if (session && session.user) { await setSessionFromUser(session.user); await refreshOrders(); }
  });
}
async function refreshOrders() {
  if (DEMO_MODE) { orders = loadDemoOrders(); return; }
  if (!state.user) { orders = []; return; }
  var q = sb.from("orders").select("*").order("created_at", { ascending: false });
  if (!state.isAdmin) q = q.eq("user_id", state.user.id);
  var r = await q;
  orders = r.error ? [] : (r.data || []).map(normOrder);
}

/* ---------- CHECKOUT ---------- */
function startCheckout() {
  if (!state.bag.length) { toast("Your bag is empty"); return; }
  if (!state.user) { closeAll(); openLayer("authModal"); toast("Please sign in or create an account to place your order"); return; }
  if (state.profile && state.profile.banned) { toast("This account is suspended and cannot place orders."); return; }
  renderCheckoutSummary(); openPage("checkoutView");
}
function renderCheckoutSummary() {
  var t = bagTotals();
  var html = state.bag.map(function (i) { var p = prod(i.pid); return '<div class="order-lines"><div><span>' + esc(p.name) + ' · ' + esc(i.size) + ' × ' + i.qty + '</span><span>' + rs(p.price * i.qty) + '</span></div></div>'; }).join("");
  html += '<div class="tot-row"><span>Subtotal</span><span>' + rs(t.sub) + '</span></div>';
  if (t.disc) html += '<div class="tot-row"><span>Promo discount</span><span>− ' + rs(t.disc) + '</span></div>';
  html += '<div class="tot-row"><span>Delivery</span><span>' + (t.del === 0 ? "FREE" : rs(t.del)) + '</span></div>';
  html += '<div class="order-total"><span>Total</span><span>' + rs(t.total) + '</span></div>';
  var payInfo = "";
  if (settings.jazzcash_number || settings.easypaisa_number) {
    payInfo = '<div class="tot-row"><span>Pay to</span><span>' + esc([settings.jazzcash_number ? "JazzCash " + settings.jazzcash_number : "", settings.easypaisa_number ? "EasyPaisa " + settings.easypaisa_number : ""].filter(Boolean).join(" · ")) + '</span></div>';
  }
  if (settings.bank_details) payInfo += '<div class="tot-row"><span>Bank</span><span>' + esc(settings.bank_details) + '</span></div>';
  html += payInfo;
  $("coSummary").innerHTML = html;
}
async function placeOrder(e) {
  e.preventDefault();
  if (state.profile && state.profile.banned) { var ce = $("coErr"); ce.textContent = "This account is suspended and cannot place orders."; ce.classList.add("on"); return; }
  if (DEMO_MODE) {
    var ce2 = $("coErr"); ce2.textContent = "Supabase is not connected yet, so orders cannot be saved. Connect Supabase (README.md), or order on WhatsApp instead."; ce2.classList.add("on"); return;
  }
  var t = bagTotals();
  var pay = document.querySelector('input[name="pay"]:checked').value;
  if (PAYMENTS.indexOf(pay) === -1) { var ce3 = $("coErr"); ce3.textContent = "Please choose a payment method."; ce3.classList.add("on"); return; }
  var row = {
    user_id: state.user.id,
    customer_name: $("coName").value.trim(), email: state.user.email, phone: $("coPhone").value.trim(),
    city: $("coCity").value.trim(),
    address: $("coAddress").value.trim() + ($("coArea").value.trim() ? ", " + $("coArea").value.trim() : ""),
    items: state.bag.map(function (i) { var p = prod(i.pid); return { pid: i.pid, name: p.name, size: i.size, qty: i.qty, price: p.price }; }),
    subtotal: t.sub, discount: t.disc, delivery: t.del, total: t.total,
    payment_method: pay, payment_status: "Unpaid", status: "Pending",
    note: $("coNote").value.trim()
  };
  var r = await sb.from("orders").insert(row).select().single();
  if (r.error) { var ce4 = $("coErr"); ce4.textContent = "Could not place the order: " + r.error.message; ce4.classList.add("on"); return; }
  var order = normOrder(r.data);
  /* Reduce stock (best effort — the order itself is already saved). */
  for (var k = 0; k < row.items.length; k++) {
    try { await sb.rpc("decrement_stock", { p_product_id: row.items[k].pid, p_qty: row.items[k].qty }); } catch (err) {}
  }
  state.bag = []; state.promo = null; $("promoInput").value = ""; $("promoMsg").textContent = "";
  saveBagWish(); updateBadges(); renderBag();
  await loadStorefront(); await refreshOrders();
  closePageViews();
  $("confirmText").innerHTML = "Order <b style='color:var(--gold-2)'>" + order.id + "</b> is confirmed. We will call or WhatsApp you on <b style='color:var(--gold-2)'>" + esc(order.phone) + "</b> before dispatch. " + "Please send your advance payment via " + esc(order.payment) + " — we will WhatsApp you the payment details shortly.";
  $("confirmSummary").innerHTML = '<div class="order-lines">' + order.items.map(function (it) { return '<div><span>' + esc(it.name) + ' · ' + esc(it.size) + ' × ' + it.qty + '</span><span>' + rs(it.price * it.qty) + '</span></div>'; }).join("") + '</div><div class="order-total"><span>Total (' + esc(order.payment) + ')</span><span>' + rs(order.total) + '</span></div>';
  var waText = "Assalam-o-Alaikum! I just placed order " + order.id + " on Nayab Collection (" + rs(order.total) + ", " + order.payment + "). Name: " + order.customer + ", City: " + order.city + ".";
  $("confirmWa").href = "https://wa.me/92" + settings.phone.replace(/^0/, "") + "?text=" + encodeURIComponent(waText);
  openLayer("confirmModal");
}

/* ---------- ACCOUNT ---------- */
function openAccount() { if (!state.user) { openLayer("authModal"); return; } renderAccount(); openPage("accountView"); }
function statusPill(s) { return '<span class="status-pill ' + String(s).toLowerCase() + '">' + esc(s) + '</span>'; }
function orderCard(o, showCustomer) {
  return '<div class="order-card"><div class="top"><span class="oid">' + esc(o.id) + '</span>' + statusPill(o.status) + '</div>'
    + '<div class="meta" style="color:var(--ink-mute);font-size:.85rem;margin-top:4px">' + esc(o.date) + ' · ' + esc(o.city || "") + (showCustomer ? ' · ' + esc(o.customer) + ' · ' + esc(o.phone) : '') + ' · ' + esc(o.payment) + '</div>'
    + '<div class="order-lines">' + o.items.map(function (it) { return '<div><span>' + esc(it.name) + ' · ' + esc(it.size) + ' × ' + it.qty + '</span><span>' + rs(it.price * it.qty) + '</span></div>'; }).join("") + '</div>'
    + '<div class="order-total"><span>Total</span><span>' + rs(o.total) + '</span></div></div>';
}
async function renderAccount() {
  var u = state.user; if (!u) return;
  $("acctName").textContent = u.name;
  $("acctEmail").textContent = u.email;
  $("acctPhone").textContent = u.phone ? "Phone: " + u.phone : "";
  await refreshOrders();
  var mine = orders.filter(function (o) { return o.userId === u.id; });
  $("myOrders").innerHTML = mine.length ? mine.map(function (o) { return orderCard(o, false); }).join("") : '<p class="empty-note">No orders yet — your orders will appear here.</p>';
  var wl = state.wish.map(function (id) { return prod(id); }).filter(Boolean);
  $("myWishlist").innerHTML = wl.length ? wl.map(function (p) { return '<div class="order-lines"><div><span>' + esc(p.name) + '</span><span>' + rs(p.price) + ' &nbsp;<button class="mini-btn" onclick="quickAdd(\'' + p.id + '\')">Add to Bag</button></span></div></div>'; }).join("") : '<p class="empty-note">Nothing saved yet — tap the heart on any product.</p>';
}

/* ---------- ADMIN (Supabase Auth + is_admin flag) ---------- */
function openAdminGate() {
  if (DEMO_MODE) { toast("Admin needs Supabase connected — see README.md"); return; }
  if (state.isAdmin) { openAdmin(); return; }
  if (!state.user) { openLayer("authModal"); toast("Sign in first, then open Admin"); return; }
  /* Signed in but not an admin yet: the passcode only claims the FIRST admin.
     Once any admin exists, this gate can never grant admin again. */
  $("gateErr").classList.remove("on"); $("gatePass").value = ""; openLayer("adminGate");
  setTimeout(function () { $("gatePass").focus(); }, 60);
}
async function checkGate(e) {
  e.preventDefault();
  if ($("gatePass").value !== ADMIN_SETUP_PASSCODE) {
    var ge = $("gateErr"); ge.textContent = "Incorrect passcode. Only the store owner can open the admin panel."; ge.classList.add("on"); return;
  }
  var r = await sb.rpc("claim_first_admin");
  if (r.error) { var ge2 = $("gateErr"); ge2.textContent = "Could not claim admin: " + r.error.message; ge2.classList.add("on"); return; }
  if (r.data === true) {
    state.isAdmin = true;
    if (state.profile) state.profile.is_admin = true;
    closeAll(); toast("You are now the store admin — welcome, Danish Ali");
    openAdmin();
  } else {
    var ge3 = $("gateErr"); ge3.textContent = "An admin already exists. Ask the store owner to make your account an admin (Supabase: set is_admin = true on your profile)."; ge3.classList.add("on");
  }
}
function openAdmin() { renderAdmin(); openPage("adminView"); }
function adminTab(which) {
  document.querySelectorAll("#adminTabs button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-atab") === which); });
  ["dash", "orders", "products", "customers", "promos", "settings"].forEach(function (t) { $( "atab-" + t).style.display = t === which ? "block" : "none"; });
  renderAdmin();
}
async function renderAdmin() {
  if (!state.isAdmin) return;
  await refreshOrders();
  var allUsers = [];
  var ur = await sb.from("profiles").select("*").order("created_at", { ascending: false });
  if (!ur.error) allUsers = ur.data || [];
  var revenue = orders.filter(function (o) { return o.status !== "Cancelled"; }).reduce(function (a, o) { return a + o.total; }, 0);
  $("stRevenue").textContent = rs(revenue);
  $("stOrders").textContent = orders.length;
  $("stCustomers").textContent = allUsers.length;
  $("stProducts").textContent = products.length;
  $("dashOrders").innerHTML = orders.length ? orders.slice(0, 4).map(function (o) { return orderCard(o, true); }).join("") : '<p class="empty-note">No orders yet.</p>';
  $("noOrders").style.display = orders.length ? "none" : "block";
  $("adminOrdersBody").innerHTML = orders.map(function (o) {
    return '<tr><td><b>' + esc(o.id) + '</b><br/><span style="font-size:.82rem">' + esc(o.date) + '</span></td>'
      + '<td><b>' + esc(o.customer) + '</b><br/>' + esc(o.phone) + '<br/>' + esc(o.city) + '</td>'
      + '<td>' + o.items.map(function (it) { return esc(it.name) + ' (' + esc(it.size) + ') × ' + it.qty; }).join("<br/>") + '</td>'
      + '<td><b>' + rs(o.total) + '</b></td><td>' + esc(o.payment) + '</td>'
      + '<td><select class="status-sel" onchange="setOrderStatus(\'' + o.dbId + '\', this.value)">'
      + ["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"].map(function (s) { return '<option ' + (s === o.status ? "selected" : "") + '>' + s + '</option>'; }).join("") + '</select></td>'
      + '<td><button class="mini-btn danger" onclick="deleteOrder(\'' + o.dbId + '\', \'' + esc(o.id) + '\')">Delete</button></td></tr>';
  }).join("");
  $("adminProductsBody").innerHTML = products.map(function (p) {
    return '<tr><td><b>' + esc(p.name) + '</b></td><td>' + CATS[p.cat] + '</td><td>' + rs(p.price) + '</td>'
      + '<td>' + (p.stock <= 0 ? '<span style="color:var(--red)">Out</span>' : p.stock) + '</td>'
      + '<td style="white-space:nowrap"><button class="mini-btn" onclick="editProduct(\'' + p.id + '\')">Edit</button> <button class="mini-btn danger" onclick="deleteProduct(\'' + p.id + '\')">Delete</button></td></tr>';
  }).join("");
  $("adminUsersBody").innerHTML = allUsers.map(function (u) {
    var count = orders.filter(function (o) { return o.userId === u.id; }).length;
    return '<tr><td><b>' + esc(u.name || u.email) + '</b><br/><span style="font-size:.82rem">Joined ' + String(u.created_at || "").slice(0, 10) + (u.is_admin ? ' · Admin' : '') + '</span></td>'
      + '<td>' + esc(u.email) + '<br/>' + esc(u.phone || "") + '</td><td>' + count + '</td>'
      + '<td>' + (u.banned ? '<span class="ban-pill">Banned</span>' + (u.ban_reason ? '<br/><span style="font-size:.82rem">' + esc(u.ban_reason) + '</span>' : '') : '<span class="ok-pill">Active</span>') + '</td>'
      + '<td>' + (u.banned
          ? '<button class="mini-btn" onclick="unbanUser(\'' + u.id + '\')">Unban</button>'
          : '<button class="mini-btn danger" onclick="banUser(\'' + u.id + '\')">Ban User</button>') + '</td></tr>';
  }).join("");
  $("promoList").innerHTML = promos.length ? promos.map(function (pr) {
    return '<div class="order-lines"><div><span><b style="color:var(--gold-2)">' + esc(pr.code) + '</b> — ' + pr.off + '% off</span><button class="mini-btn danger" onclick="deletePromo(\'' + esc(pr.code) + '\')">Delete</button></div></div>';
  }).join("") : '<p class="empty-note">No active promo codes.</p>';
  if (!$("pfImg").options.length) {
    $("pfImg").innerHTML = IMG_OPTIONS.map(function (o) { return '<option value="' + esc(o.path) + '">' + esc(o.label) + '</option>'; }).join("");
  }
  $("setAnnounce").value = settings.announce; $("setPhone").value = settings.phone;
  $("setFee").value = settings.fee; $("setFree").value = settings.freeOver;
  $("setJazz").value = settings.jazzcash_number || ""; $("setEasy").value = settings.easypaisa_number || "";
  $("setBank").value = settings.bank_details || "";
}
async function setOrderStatus(dbId, status) {
  var r = await sb.from("orders").update({ status: status }).eq("id", dbId);
  if (r.error) { toast("Could not update order: " + r.error.message); return; }
  toast("Order marked " + status); await renderAdmin();
}
async function deleteOrder(dbId, num) {
  var r = await sb.from("orders").delete().eq("id", dbId);
  if (r.error) { toast("Could not delete order: " + r.error.message); return; }
  toast("Order " + num + " deleted"); await renderAdmin();
}
function resetProdForm() { $("prodForm").reset(); $("pfId").value = ""; $("prodFormTitle").textContent = "Add a Product"; $("pfCancel").style.display = "none"; }
function editProduct(id) {
  var p = prod(id); if (!p) return;
  $("pfId").value = p.id; $("pfName").value = p.name; $("pfCat").value = p.cat;
  $("pfPrice").value = p.price; $("pfWas").value = p.was || ""; $("pfStock").value = p.stock;
  $("pfImg").value = p.img; $("pfImgUrl").value = (p.img && p.img.indexOf("assets/") !== 0) ? p.img : "";
  $("pfDesc").value = p.desc;
  $("prodFormTitle").textContent = "Edit Product"; $("pfCancel").style.display = "inline-flex";
  $("atab-products").scrollIntoView({ behavior: "smooth" });
}
async function uploadProductImage(file) {
  var ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  var path = "products/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
  var r = await sb.storage.from("product-images").upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (r.error) throw new Error(r.error.message);
  var pub = sb.storage.from("product-images").getPublicUrl(path);
  return pub.data.publicUrl;
}
async function saveProduct(e) {
  e.preventDefault();
  var id = $("pfId").value;
  var img = $("pfImgUrl").value.trim() || $("pfImg").value;
  var file = $("pfImgFile").files && $("pfImgFile").files[0];
  if (file) {
    try { img = await uploadProductImage(file); }
    catch (err) { toast("Photo upload failed: " + err.message + " — product not saved"); return; }
  }
  var data = {
    name: $("pfName").value.trim(), category: $("pfCat").value,
    price: Number($("pfPrice").value) || 0, sale_price: Number($("pfWas").value) || null,
    stock: Number($("pfStock").value) || 0, image_url: img,
    description: $("pfDesc").value.trim()
  };
  var r;
  if (id) r = await sb.from("products").update(data).eq("id", id);
  else r = await sb.from("products").insert(Object.assign({ id: "p" + Date.now(), sizes: data.category === "shoes" ? ["36", "37", "38", "39", "40", "41"] : (data.category === "suits" ? ["S", "M", "L"] : ["One Size"]), badge: "New", rating: 0, reviews: 0, active: true }, data));
  if (r.error) { toast("Could not save product: " + r.error.message); return; }
  toast(id ? "Product updated" : "Product added to the shop");
  resetProdForm(); await loadStorefront(); await renderAdmin();
}
async function deleteProduct(id) {
  var r = await sb.from("products").delete().eq("id", id);
  if (r.error) { toast("Could not delete product: " + r.error.message); return; }
  state.bag = state.bag.filter(function (i) { return i.pid !== id; });
  saveBagWish(); updateBadges(); renderBag();
  await loadStorefront(); await renderAdmin(); toast("Product deleted");
}
function banUser(id) {
  $("banId").value = id; $("banReason").value = "";
  $("banWho").textContent = "Ban this customer? They will no longer be able to sign in or place orders.";
  openLayer("banModal");
}
async function confirmBan(e) {
  e.preventDefault();
  var id = $("banId").value, reason = $("banReason").value.trim();
  var r = await sb.from("profiles").update({ banned: true, ban_reason: reason }).eq("id", id);
  if (r.error) { toast("Could not ban: " + r.error.message); return; }
  if (state.user && state.user.id === id) { closeAll(); await signOut(); return; }
  closeAll(); toast("Customer banned"); await renderAdmin();
}
async function unbanUser(id) {
  var r = await sb.from("profiles").update({ banned: false, ban_reason: "" }).eq("id", id);
  if (r.error) { toast("Could not unban: " + r.error.message); return; }
  toast("Customer unbanned"); await renderAdmin();
}
async function savePromo(e) {
  e.preventDefault();
  var code = $("prCode").value.trim().toUpperCase(); var off = Number($("prOff").value) || 0;
  if (!code || off < 1) return;
  var r = await sb.from("promos").upsert({ code: code, off_percent: off, active: true });
  if (r.error) { toast("Could not save promo: " + r.error.message); return; }
  $("prCode").value = ""; $("prOff").value = "";
  toast("Promo code " + code + " is live"); await loadStorefront(); await renderAdmin();
}
async function deletePromo(code) {
  var r = await sb.from("promos").delete().eq("code", code);
  if (r.error) { toast("Could not delete promo: " + r.error.message); return; }
  if (state.promo && state.promo.code === code) { state.promo = null; renderBag(); }
  toast("Promo deleted"); await loadStorefront(); await renderAdmin();
}
async function saveSettings(e) {
  e.preventDefault();
  var announce = stripCod($("setAnnounce").value);
  var row = {
    id: 1, announce: announce, phone: $("setPhone").value.trim() || settings.phone,
    delivery_fee: Number($("setFee").value) || 0, free_over: Number($("setFree").value) || 0,
    jazzcash_number: $("setJazz").value.trim(), easypaisa_number: $("setEasy").value.trim(),
    bank_details: $("setBank").value.trim()
  };
  var r = await sb.from("settings").upsert(row);
  if (r.error) { toast("Could not save settings: " + r.error.message); return; }
  settings.announce = row.announce; settings.phone = row.phone;
  settings.fee = row.delivery_fee; settings.freeOver = row.free_over;
  settings.jazzcash_number = row.jazzcash_number; settings.easypaisa_number = row.easypaisa_number;
  settings.bank_details = row.bank_details;
  applySettingsToPage(); renderBag(); toast("Store settings saved");
}

/* ---------- INIT ---------- */
(function init() {
  var si = $("searchInput"); if (si) si.addEventListener("input", renderProducts);
  var so = $("sortSel"); if (so) so.addEventListener("change", renderProducts);
  boot();
})();
