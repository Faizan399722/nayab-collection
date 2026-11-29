#!/usr/bin/env node
/* Vercel build step: writes js/config.js from environment variables so the
 * Supabase URL / anon key are never committed to the repository.
 * Run automatically by `vercel.json` (buildCommand). Locally you can run:
 *   NEXT_PUBLIC_SUPABASE_URL=https://xyz.supabase.co \
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ... node scripts/inject-config.js
 * If the variables are missing, config.js is written with empty values and
 * the site runs in demo mode (see js/app.js).
 */
const fs = require("fs");
const path = require("path");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const out = path.join(__dirname, "..", "js", "config.js");

const contents =
  "/* Generated at build time from Vercel environment variables. Do not edit by hand. */\n" +
  "window.NAYAB_CONFIG = {\n" +
  "  url: " + JSON.stringify(url) + ",\n" +
  "  anonKey: " + JSON.stringify(key) + "\n" +
  "};\n";

fs.writeFileSync(out, contents);
console.log(
  url && key
    ? "inject-config: Supabase config written from environment variables."
    : "inject-config: no Supabase env vars found — writing empty config (demo mode)."
);
