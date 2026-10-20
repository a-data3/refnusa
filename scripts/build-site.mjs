// node scripts/build-site.mjs <origin> [outDir]
// Copies site/ to outDir (default build/site), replaces __ORIGIN__ with <origin> in the .html, .txt and .xml files, and fills the
// page's markers from build/refnusa.db and the route table: nav, dataset coverage, one section per
// REST route with a real request/response example, the MCP tools/call example, the tools list and
// the changelog. Every example runs through the real runTool at build time, so the page never
// drifts from the code or the data it ships with.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { ROUTES, runTool, ApiError } from '../server/routes.mjs';
import { buildPages } from './build-pages.mjs';
import { applyShell } from './shell.mjs';
import { calcRows } from '../server/handlers/calc.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REST_ROUTES = ROUTES.filter((r) => r.method);

const LABEL = {
  holidays: 'Public holidays and cuti bersama',
  wages_ump: 'Provincial minimum wage (UMP)',
  wages_umk: 'Regency and city minimum wage (UMK)',
  wilayah: 'Administrative region codes, province to kelurahan',
  postal_codes: 'Postal codes per kelurahan and desa',
  tax_pph21_ter: 'PPh 21 effective average rates (TER)',
  tax_ptkp: 'Non-taxable income (PTKP)',
  prayer_times: 'Prayer times, computed',
  plate_prefixes: 'Vehicle plate prefixes',
  bpjs_rates: 'BPJS contribution rates (JHT, JP, JKK, JKM, JKP, JKN)',
  food_prices: 'Staple food prices per province (PIHPS Nasional)',
  bank_codes: 'Bank codes (Sandi Bank), OJK list',
  fuel_prices: 'Subsidised and assigned fuel prices (BBM)',
  passport_fees: 'Passport and visa kunjungan fees (Imigrasi PNBP)',
  kbli: 'Business-field classification (KBLI 2020)',
  tax_rates: 'PPN, bea meterai and tobacco excise rates',
  ojol_tariffs: 'Ride-hailing motorbike fare zones (ojol)',
  zakat: 'Zakat fitrah and nisab, BAZNAS 2026',
  het_prices: 'Retail price ceilings: rice and LPG 3 kg (HET)',
  stats: 'Regional statistics (BPS): economy, employment and food, plus population and life expectancy',
  faostat_idn: 'FAOSTAT Indonesia: food security indicators and staple supply (FAO)'
};
// Partial datasets that are not counted against a fixed total say in words what is left out.
const PARTIAL_LABEL = { food_prices: '31 staple items; latest day in two markets, monthly series since May 2017 (traditional markets)', fuel_prices: 'Subsidised and assigned fuels only', passport_fees: 'Passport and visa kunjungan rows only', tax_rates: 'PPN, bea meterai, domestic tobacco excise', ojol_tariffs: '2022 zone table; 2026 decision not found', zakat: 'Fitrah and penghasilan nisab only', het_prices: 'Rice by wilayah; LPG 3 kg in Jawa Timur only', stats: '60 BPS indicators; years differ by indicator', faostat_idn: 'Selected FAO series; FAO methodology' };
const STATUS_TEXT = { loaded: 'Loaded', partial: 'Partial', not_loaded: 'Not loaded yet' };
const HTTP_STATUS = { 200: 'OK', 400: 'Bad Request', 404: 'Not Found', 413: 'Payload Too Large', 429: 'Too Many Requests', 500: 'Internal Server Error' };

// One example argument set per REST route, so every request tab and response panel in the
// reference shows a real call against the database this build ships with.
const EXAMPLES = {
  '/v1/datasets': {},
  '/v1/holidays': { year: 2026 },
  '/v1/holidays/:date': { date: '2026-08-17' },
  '/v1/wages/ump': { year: 2026, province_code: '31' },
  '/v1/wages/ump/history': { province_code: '31' },
  '/v1/wages/umk': { year: 2026, regency_code: '32.73' },
  '/v1/wages/umk/history': { regency_code: '32.73' },
  '/v1/wilayah': { parent_code: '31' },
  '/v1/wilayah/:code': { code: '31.71.01.1002' },
  '/v1/postal-codes/reverse': { code: '10150' },
  '/v1/postal-codes/:wilayah_code': { wilayah_code: '31.71.01.1001' },
  '/v1/tax/pph21-ter': { category: 'A', income_idr: 10000000 },
  '/v1/tax/pph21-ter/brackets': { category: 'A' },
  '/v1/tax/ptkp': { status: 'K/1' },
  '/v1/prayer-times': { city_code: '31.71', date: '2026-10-01' },
  '/v1/bpjs-rates': { program: 'JKK' },
  '/v1/bank-codes': { code: '014' },
  '/v1/food-prices/commodities': {},
  '/v1/food-prices/latest': { commodity: 'beras', province_code: '31' },
  '/v1/food-prices/series': { commodity: 'beras', province_code: '31', from: '2026-01' },
  '/v1/fuel-prices': { fuel: 'gas_oil' },
  '/v1/passport-fees': { category: 'passport' },
  '/v1/kbli': { q: 'akuntansi', level: 'subgolongan' },
  '/v1/kbli/:code': { code: '62019' },
  '/v1/tax-rates': { category: 'ppn' },
  '/v1/ojol-tariffs': { zone_code: 'zona_2' },
  '/v1/zakat': { category: 'fitrah' },
  '/v1/het-prices': { commodity: 'beras_medium', region: 'Kalimantan' },
  '/v1/stats/indicators': {},
  '/v1/stats/values': { indicator: 'unemployment_rate', period: '2025-08' },
  '/v1/stats/series': { indicator: 'unemployment_rate', region_code: '31' },
  '/v1/calc/net-salary': { gross: 10000000, ptkp: 'TK/0' },
  '/v1/faostat/indonesia': { series: 'undernourishment_pct' },
  '/v1/validate/nik': { nik: '3171010101900001' },
  '/v1/validate/plate': { plate: 'B 1234 XYZ' }
};

/* ---------- small text helpers ---------- */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Escapes HTML but keeps literal quotes, so the JSON/code highlighter below can still find them.
const escCode = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slug = (route) => route.path.replace(/^\/v1\//, '').replace(/[/:]/g, '-');
const pathParamNames = (path) => [...path.matchAll(/:(\w+)/g)].map((m) => m[1]);
const resolvedPath = (route, args) => pathParamNames(route.path).reduce((p, n) => p.replace(`:${n}`, encodeURIComponent(args[n])), route.path);
const nonPathArgs = (route, args) => {
  const names = new Set(pathParamNames(route.path));
  return Object.fromEntries(Object.entries(args).filter(([k]) => !names.has(k)));
};

// Pretty-prints a value like JSON.stringify(v, null, 2), except an array longer than three items
// shows only its first three, followed by a `// N more` comment line. Not always valid JSON as a
// result (the comment isn't), which is fine: this only ever feeds the read-only example panels.
function prettyTruncated(value, indent = 0) {
  const pad = '  '.repeat(indent);
  const pad1 = '  '.repeat(indent + 1);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const lines = value.slice(0, 3).map((v) => pad1 + prettyTruncated(v, indent + 1));
    if (value.length > 3) lines.push(`${pad1}// ${value.length - 3} more`);
    return `[\n${lines.join(',\n')}\n${pad}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 0) return '{}';
    const lines = keys.map((k) => `${pad1}${JSON.stringify(k)}: ${prettyTruncated(value[k], indent + 1)}`);
    return `{\n${lines.join(',\n')}\n${pad}}`;
  }
  return JSON.stringify(value);
}
// Two-tone JSON highlighting: keys get --code-key, punctuation and the truncation comment get
// --code-muted, everything else (strings, numbers, literals) stays the default --code-text text
// colour, so it needs no span. Escape HTML first; the tokenizer below depends on literal quotes.
function highlightJSON(value) {
  const text = escCode(prettyTruncated(value));
  return text.replace(/("(?:\\.|[^"\\])*")(\s*:)?|(\/\/[^\n]*)|([{}[\]:,])/g, (whole, str, colon, comment, punct) => {
    if (str) return colon ? `<span class="tok-key">${str}</span>${colon}` : str;
    if (comment) return `<span class="tok-comment">${comment}</span>`;
    if (punct) return `<span class="tok-punct">${punct}</span>`;
    return whole;
  });
}
const codePanel = (label, bodyHtml) => `<div class="code-panel"><div class="code-panel-header"><span class="code-label">${esc(label)}</span></div><pre><code>${bodyHtml}</code></pre></div>`;
const codePanelTab = (label, escapedText) => `<div class="tab-panel code-panel" data-tab-label="${esc(label)}"><div class="code-panel-header"><span class="code-label">${esc(label)}</span></div><pre><code>${escapedText}</code></pre></div>`;

/* ---------- request snippets: cURL, JavaScript, Python from the same example args ---------- */
function curlFor(origin, route, args) {
  const path = resolvedPath(route, args);
  if (route.method === 'POST') return `curl -X POST ${origin}${path} \\\n  -H "content-type: application/json" \\\n  -d '${JSON.stringify(nonPathArgs(route, args))}'`;
  const qs = new URLSearchParams(nonPathArgs(route, args)).toString();
  return `curl "${origin}${path}${qs ? `?${qs}` : ''}"`;
}
function jsFor(origin, route, args) {
  const path = resolvedPath(route, args);
  if (route.method === 'POST') return `await fetch("${origin}${path}", {\n  method: "POST",\n  headers: { "content-type": "application/json" },\n  body: JSON.stringify(${JSON.stringify(nonPathArgs(route, args))})\n}).then((r) => r.json());`;
  const qs = new URLSearchParams(nonPathArgs(route, args)).toString();
  return `await fetch("${origin}${path}${qs ? `?${qs}` : ''}").then((r) => r.json());`;
}
function pyFor(origin, route, args) {
  const path = resolvedPath(route, args);
  const rest = nonPathArgs(route, args);
  if (route.method === 'POST') return `import requests\n\nrequests.post("${origin}${path}", json=${JSON.stringify(rest)}).json()`;
  if (Object.keys(rest).length === 0) return `import requests\n\nrequests.get("${origin}${path}").json()`;
  return `import requests\n\nrequests.get("${origin}${path}", params=${JSON.stringify(rest)}).json()`;
}

// Runs a route's example through the real handler; an ApiError becomes its own JSON error body,
// exactly as the server would answer, so the page can never show a response the API doesn't give.
async function callExample(db, route, args) {
  try { return { status: 200, body: await runTool(db, route, args) }; }
  catch (err) {
    if (err instanceof ApiError) return { status: err.status, body: { error: err.code, message: err.message } };
    throw err;
  }
}

async function routeSection(db, origin, route) {
  const id = `route-${slug(route)}`;
  const args = EXAMPLES[route.path] ?? {};
  const entries = Object.entries(route.params);
  const paramsBlock = entries.length
    ? `<div class="table-scroll"><table class="params"><thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Required</th><th scope="col">Description</th></tr></thead><tbody>${entries.map(([name, p]) => `<tr><td data-label="Name"><code>${esc(name)}</code></td><td data-label="Type">${esc(p.type)}</td><td data-label="Required">${p.required ? 'Required' : 'Optional'}</td><td data-label="Description">${esc(p.description)}${p.format ? ` (${esc(p.format)})` : ''}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="muted">No parameters.</p>';
  const tabs = `<div class="tabs" data-tabs>${codePanelTab('cURL', escCode(curlFor(origin, route, args)))}${codePanelTab('JavaScript', escCode(jsFor(origin, route, args)))}${codePanelTab('Python', escCode(pyFor(origin, route, args)))}</div>`;
  const { status, body } = await callExample(db, route, args);
  const response = codePanel(`${status} ${HTTP_STATUS[status] ?? ''}`.trim(), highlightJSON(body));
  const caption = route.tool === 'validate_nik' ? '<p class="example-caption">Made-up example number.</p>' : '';
  return `<section id="${id}"><div class="endpoint"><div class="endpoint-info"><h3><span class="method">${esc(route.method)}</span> <code class="path">${esc(route.path)}</code></h3><p>${esc(route.description)}</p>${paramsBlock}</div><div class="endpoint-example">${caption}${tabs}${response}</div></div></section>`;
}

function coverageFor(d) {
  if (d.dataset === 'wages_ump') { const m = /(\d+) from governor decrees, (\d+) from BPS/.exec(d.note); return { pct: Math.round((d.row_count / 38) * 100), label: `${d.row_count} of 38 provinces${m ? ` (${m[1]} decrees, ${m[2]} BPS)` : ''}` }; }
  if (d.dataset === 'wages_umk') return { pct: Math.round((d.row_count / 514) * 100), label: `${d.row_count} of 514 kabupaten/kota` };
  if (d.status === 'not_loaded') return { pct: 0, label: 'Not loaded yet' };
  if (PARTIAL_LABEL[d.dataset]) return { pct: 100, label: PARTIAL_LABEL[d.dataset] };
  return { pct: 100, label: 'Complete' };
}
function datasetsRows(datasets) {
  return datasets.map((d) => {
    const cov = coverageFor(d);
    const src = d.source_instrument;
    const srcCell = src
      ? `<span class="source-clamp" title="${esc(src)}">${esc(src)}</span><details><summary>Full source</summary><p>${esc(src)}</p></details>`
      : '<span class="source-clamp">Not sourced yet</span>';
    return `<tr><td data-label="Dataset"><p class="dataset-label">${esc(LABEL[d.dataset] ?? d.dataset)}</p><code class="dataset-code">${esc(d.dataset)}</code></td><td data-label="Source">${srcCell}</td><td data-label="Coverage"><div class="meter"><progress class="meter-bar" value="${cov.pct}" max="100"></progress><span class="meter-label">${esc(cov.label)}</span></div></td><td data-label="Status"><span class="status">${NEEDS_CHECK.has(d.dataset) ? 'Needs checking' : STATUS_TEXT[d.status]}</span></td></tr>`;
  }).join('');
}

const STATUS_ID = { loaded: 'Dimuat', partial: 'Sebagian', not_loaded: 'Belum dimuat' };
// A dataset flagged needs_check in data/catalog.json shows 'Perlu dicek' instead of its load status.
const NEEDS_CHECK = new Set(Object.entries(JSON.parse(readFileSync(join(ROOT, 'data/catalog.json'), 'utf8'))).filter(([, e]) => e.needs_check).map(([k]) => k));
const nfId = new Intl.NumberFormat('id-ID');
// The /id/ datasets table: catalogue title (linked to its /data/ page), the one-line caveat, status and row count.
function datasetsRowsId(datasets) {
  return datasets.map((d) => `<tr><td data-label="Dataset"><a href="${esc(d.catalog_path)}">${esc(d.title)}</a></td><td data-label="Catatan">${esc(d.caveat)}</td><td data-label="Status"><span class="status">${NEEDS_CHECK.has(d.dataset) ? 'Perlu dicek' : STATUS_ID[d.status]}</span></td><td data-label="Baris">${nfId.format(d.row_count)}</td></tr>`).join('');
}

function navHtml() {
  const restLinks = REST_ROUTES.map((r) => { const id = `route-${slug(r)}`; return `<a class="nav-link nav-sub" href="#${id}" data-nav-target="${id}"><code>${esc(r.method)}</code> ${esc(r.path).replaceAll('/', '/<wbr>')}</a>`; }).join('');
  const item = (id, text) => `<a class="nav-link" href="#${id}" data-nav-target="${id}">${text}</a>`;
  const page = (href, text) => `<div class="nav-group"><a class="nav-link" href="${href}">${text}</a></div>`;
  return `<div class="nav-group"><p class="nav-heading">Dokumentasi API</p>${item('overview', 'Overview')}${item('quickstart', 'Quickstart')}${item('datasets', 'Datasets')}</div><div class="nav-group"><p class="nav-heading">REST reference</p><a class="nav-link nav-sub" href="#rest" data-nav-target="rest">Introduction</a>${restLinks}</div><div class="nav-group">${item('mcp', 'MCP server')}</div><div class="nav-group">${item('sources', 'Sources and changelog')}</div><div class="nav-group">${item('errors', 'Limits and errors')}</div>`;
}

function toolsListHtml() {
  return ROUTES.filter((r) => r.tool).map((r) => {
    const args = Object.entries(r.params).map(([k, p]) => `${k}${p.required ? '' : ' (optional)'}`).join(', ') || 'None';
    return `<li><p class="tool-name"><code>${esc(r.tool)}</code></p><p class="tool-args">${esc(args)}</p><p class="tool-desc">${esc(r.description)}</p></li>`;
  }).join('');
}

function mcpConnectionTabs(origin) {
  const claudeCode = `claude mcp add --transport http refnusa ${origin}/mcp`;
  const jsonConfig = { mcpServers: { refnusa: { type: 'http', url: `${origin}/mcp` } } };
  return `<div class="tabs" data-tabs>${codePanelTab('Claude Code', escCode(claudeCode))}<div class="tab-panel" data-tab-label="Claude.ai"><p class="tab-plain-label">Claude.ai</p><ol><li>Settings</li><li>Connectors</li><li>Add custom connector</li><li>Paste <code>${esc(origin)}/mcp</code></li></ol></div>${codePanelTab('JSON config', highlightJSON(jsonConfig))}</div>`;
}

// Mirrors server/mcp.mjs's own tools/call case exactly, so the example is the real contract.
async function mcpExampleHtml(db) {
  const route = ROUTES.find((r) => r.tool === 'get_ump');
  const args = { year: 2026, province_code: '31' };
  const request = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_ump', arguments: args } };
  let response;
  try {
    const out = await runTool(db, route, args);
    response = { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out } };
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    response = { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: `${err.code}: ${err.message}` }], isError: true } };
  }
  return codePanel('Request', highlightJSON(request)) + codePanel('Response', highlightJSON(response));
}

async function quickstartHtml(db) {
  const route = ROUTES.find((r) => r.path === '/v1/holidays/:date');
  const { body } = await callExample(db, route, { date: '2026-08-17' });
  return codePanel('GET /v1/holidays/2026-08-17', highlightJSON(body));
}

function changelogHtml(db) {
  const rows = db.prepare('SELECT dataset, summary, recorded_at FROM changelog ORDER BY recorded_at DESC, id DESC LIMIT 10').all();
  return rows.map((r) => `<li><p class="changelog-meta"><code>${esc(r.recorded_at)}</code> <code>${esc(r.dataset)}</code></p><p>${esc(r.summary)}</p></li>`).join('');
}

export async function buildSite(origin, out = join(ROOT, 'build/site'), dbPath = join(ROOT, 'build/refnusa.db')) {
  if (!/^https?:\/\/[a-z0-9.:-]+$/i.test(origin)) throw new Error('origin must look like https://host');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const datasets = db.prepare('SELECT dataset, status, row_count, source_instrument, note, title, caveat, catalog_path FROM datasets').all();
  const blocks = {
    '<!--NAV-->': navHtml(),
    '<!--QUICKSTART-->': await quickstartHtml(db),
    '<!--DATASETS-->': datasetsRows(datasets),
    '<!--DATASETS_ID-->': datasetsRowsId(datasets),
    '<!--ROUTES-->': (await Promise.all(REST_ROUTES.map((r) => routeSection(db, origin, r)))).join(''),
    '<!--MCP_EXAMPLE-->': await mcpExampleHtml(db),
    '<!--TOOLS-->': toolsListHtml(),
    '<!--CHANGELOG-->': changelogHtml(db),
    '<!--MCP_CONNECT-->': mcpConnectionTabs(origin)
  };
  // The calculator pages compute in the browser from these rows (site/calc.js), so they need no API call.
  const calcData = { ...calcRows(db), umk: db.prepare("SELECT u.regency_code, u.regency_name, u.province_code, w.name AS province_name, u.year, u.amount_idr, u.source_instrument, u.effective_date, u.source_url FROM wages_umk u JOIN wilayah w ON w.code = u.province_code WHERE u.year = (SELECT MAX(year) FROM wages_umk x WHERE x.regency_code = u.regency_code) ORDER BY u.province_code, u.regency_name").all() };
  rmSync(out, { recursive: true, force: true });
  cpSync(join(ROOT, 'site'), out, { recursive: true });
  for (const f of [...readdirSync(out).filter((n) => /.(html|txt|xml)$/.test(n)), 'widget/index.html', 'id/index.html']) {
    let text = readFileSync(join(out, f), 'utf8');
    if (f.endsWith('.html')) text = applyShell(text, /<html lang="en"/.test(text) ? 'en' : 'id', f === 'index.html' ? '/' : f === 'widget/index.html' ? '/widget/' : f === 'id/index.html' ? '/id/' : `/${f}`);
    text = text.replaceAll('__ORIGIN__', origin);
    for (const [marker, value] of Object.entries(blocks)) text = text.replaceAll(marker, value);
    writeFileSync(join(out, f), text);
  }
  // Family builders (catalog, stories) are optional files that each return sitemap groups: build({ db, origin, out, today }) -> { name: [{ loc, lastmod }] }.
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // WIB date, as buildPages computes it
  const extra = {};
  for (const name of ['catalog', 'stories', 'inflation']) {
    const file = join(ROOT, `scripts/build-${name}.mjs`);
    if (existsSync(file)) Object.assign(extra, await (await import(pathToFileURL(file).href)).build({ db, origin, out, today }));
  }
  db.close();
  buildPages(origin, out, { extra });
  writeFileSync(join(out, 'calc-data.json'), JSON.stringify(calcData));
  return out;
}

if (import.meta.main) {
  if (!process.argv[2]) { console.error('usage: node scripts/build-site.mjs https://HOST [outDir]'); process.exit(2); }
  const site = await buildSite(process.argv[2], process.argv[3]);
  console.log(`wrote ${site}`);
}
