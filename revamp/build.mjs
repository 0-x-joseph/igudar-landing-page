// Builds the revamped site into public/revamp/ (git-ignored). Runs before `next dev` and `next build`.
// Copy comes from messages/<locale>/*.json and every number from lib/finance, so both stay the single
// source of truth: change a message or the fee grid, rebuild, and the page follows.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "revamp");
const OUT = path.join(ROOT, "public", "revamp");
const LOCALES = ["en", "fr", "ar", "ary"];
const NS = ["meta", "home", "sections", "common", "simulator", "pricing", "faq", "calculator", "beta", "legal"];
const PAGES = ["simulator", "calculator", "pricing", "faq", "beta"];
const LEGAL = ["terms", "privacy", "cookies"];

const rd = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const has = (f) => fs.existsSync(path.join(SRC, f));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

async function bundle(entry, globalName) {
  const r = await build({ entryPoints: [entry], bundle: true, format: "iife", globalName, minify: true, target: "es2019", write: false, absWorkingDir: ROOT, logLevel: "silent" });
  return r.outputFiles[0].text;
}

const I18N = {};
for (const l of LOCALES) {
  I18N[l] = {};
  for (const n of NS) I18N[l][n] = JSON.parse(fs.readFileSync(path.join(ROOT, "messages", l, `${n}.json`), "utf8"));
}
const finance = await bundle("lib/finance/index.ts", "IGF");
const analytics = await bundle("revamp/analytics-entry.ts", "IGA");
const shared = rd("src/shared.js");
const IG = new Function("I18N", `${finance};${shared};return IG;`)(I18N);
// Every plural message must render in every language (Arabic uses =2/few/many branches the page once printed raw).
const plurals = [];
const walk = (o, p) => { for (const [k, v] of Object.entries(o)) typeof v === "object" ? walk(v, `${p}.${k}`) : / plural,/.test(v) && plurals.push(`${p}.${k}`.slice(1)); };
for (const n of NS) walk(I18N.en[n], `.${n}`);
for (const l of LOCALES) for (const k of plurals) if (/plural,|\{/.test(IG.t(l, k))) throw new Error(`revamp: plural not rendered for ${l} ${k}: ${IG.t(l, k)}`);

// The legal pages are written from messages/<locale>/legal.json: one section per entry, so adding a section is a copy change only.
const legalPage = (doc) => `<section class="page-head" aria-labelledby="${doc}-title">
  <div class="wrap legal-head">
    <p class="eyebrow rv" data-i18n="legal.eyebrow"></p>
    <h1 class="display h1p rv" id="${doc}-title" style="--d:1" data-i18n="legal.${doc}.title"></h1>
    <p class="lead rv" style="--d:2" data-i18n="legal.${doc}.lede"></p>
    <nav class="legal-nav rv" style="--d:3" data-i18n-aria="legal.eyebrow">${LEGAL.map((d) => `<a href="#${d}" data-legal="${d}" data-i18n="common.footer.${d}"></a>`).join("")}</nav>
  </div>
</section>
<article class="wrap legal">
${Object.keys(I18N.en.legal[doc].sections).map((k) => `  <section><h2 data-i18n="legal.${doc}.sections.${k}.title"></h2><div class="legal-body" data-i18n="legal.${doc}.sections.${k}.body"></div></section>`).join("\n")}
${doc === "cookies" ? '  <p><button class="btn btn-ghost" type="button" data-consent-open data-i18n="legal.consent.settings"></button></p>\n' : ""}  <p class="small muted" data-i18n="legal.updated"></p>
</article>`;

let n = 0;
let body = rd("src/body.html")
  .replace("<!--@PAGES-->", () =>
    [...PAGES, ...LEGAL]
      .map((id) => `<main class="view" id="view-${id}" data-view="${id}" hidden>\n${LEGAL.includes(id) ? legalPage(id) : rd(`src/pages/${id}.html`)}\n</main>`)
      .join("\n"),
  )
  .replace(/<!--@LOGO-->/g, () => rd("frag/logo.html"))
  .replace(/<!--@AGADIR-->/g, () => rd("frag/agadir.html").replace(/ag-g/g, `ag-g${++n}`))
  // The page is served at /, /fr/pricing…, so its own images need absolute paths.
  .replace(/src="img\//g, 'src="/revamp/img/');

// English is written into the HTML so the page reads before any script runs; the script swaps languages.
const facts = IG.facts("en"), aria = IG.aria("en"), s = IG.simulate(IG.L.MIN_TICKET_MAD), sim = IG.simText("en", s);
const missing = [];
const fillEmpty = (attr, get) => {
  body = body.replace(new RegExp(`(<([a-z0-9]+)\\b[^>]*\\s${attr}="([^"]+)"[^>]*>)(</\\2>)`, "g"), (m, open, tag, key, close) => {
    const v = get(key, open);
    if (v == null || /^\[/.test(v)) missing.push(`${attr}:${key}`);
    return open + v + close;
  });
};
fillEmpty("data-i18n", (k, open) => (/data-lines/.test(open) ? IG.lines(IG.t("en", k)) : IG.t("en", k)));
fillEmpty("data-fact", (k) => facts[k]);
fillEmpty("data-sim", (k) => sim[k]);
body = body
  .replace(/data-i18n-aria="([^"]+)"/g, (m, k) => `${m} aria-label="${esc(IG.t("en", k))}"`)
  .replace(/data-i18n-ph="([^"]+)"/g, (m, k) => `${m} placeholder="${esc(IG.t("en", k))}"`)
  .replace(/data-aria="([^"]+)"/g, (m, k) => `${m} aria-label="${esc(aria[k])}"`)
  .replace(/data-i18n-alt="([^"]+)" alt=""/g, (m, k) => `data-i18n-alt="${k}" alt="${esc(IG.t("en", k))}"`);
const max = Math.max(s.profit, s.profitP, s.bank);
body = body.replace(/data-bar="(\w+)"/g, (m, k) => `${m} style="--w:${(s[k] / max).toFixed(4)}"`);

// Every key the page uses must exist in every language, or the build stops.
const used = new Set();
body.replace(/data-i18n(?:-aria|-ph|-alt)?="([^"]+)"/g, (m, k) => used.add(k));
for (const l of LOCALES.slice(1)) for (const k of used) if (IG.raw(l, k) == null) missing.push(`${l}:${k}`);
if (missing.length) {
  console.error(`revamp: missing messages\n  ${missing.join("\n  ")}`);
  process.exit(1);
}

const pageCss = PAGES.filter((id) => has(`src/pages/${id}.css`)).map((id) => rd(`src/pages/${id}.css`)).join("\n");
const pageJs = PAGES.filter((id) => has(`src/pages/${id}.js`)).map((id) => rd(`src/pages/${id}.js`)).join("\n;");
const html = `<!DOCTYPE html>
<html lang="en" dir="ltr" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(IG.t("en", "meta.home.title"))}</title>
<meta name="description" content="${esc(IG.t("en", "meta.home.description"))}">
<link rel="icon" href="/favicon.ico">
<script>(function(d){try{if(localStorage.getItem('igudar-theme')==='light')d.setAttribute('data-theme','light');if(localStorage.getItem('igudar-bar')==='off')d.classList.add('no-bar');var q=location.pathname.replace(/[/]$/,'');if(q.slice(-5)==='/beta')d.setAttribute('data-view','beta')}catch(e){}})(document.documentElement)</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
${rd("frag/zellige.css")}
${rd("src/styles.css")}
${pageCss}
</style>
</head>
<body>
${body}
<script>window.IG_LIVE=true;var I18N=${JSON.stringify(I18N).replace(/</g, "\\u003c")};</script>
<script>${finance}</script>
<script>${analytics}</script>
<script>${shared}</script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.min.js"></script>
<script>${rd("src/gl.js")}</script>
<script>var IGPAGES = {};
${pageJs}</script>
<script>${rd("src/app.js")}</script>
</body>
</html>
`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "img"), { recursive: true });
fs.writeFileSync(path.join(OUT, "index.html"), html);
for (const f of fs.readdirSync(path.join(SRC, "img"))) fs.copyFileSync(path.join(SRC, "img", f), path.join(OUT, "img", f));
console.log(`revamp: public/revamp/index.html (${Math.round(html.length / 1024)} KB)`);
