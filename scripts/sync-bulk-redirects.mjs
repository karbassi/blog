#!/usr/bin/env node
// Replace ALL items of a Cloudflare Bulk Redirect list with docs/refresh/bulk-redirects.csv (R3).
// Run after publishing a personal draft: node scripts/build-redirects.mjs && node scripts/sync-bulk-redirects.mjs --list blog_legacy
//
//   --list <name>   Bulk Redirect list name (required)
//   --dry-run       print the item count and first items; make no API call
//   --csv <path>    default docs/refresh/bulk-redirects.csv
// Env: CLOUDFLARE_API_TOKEN (Account Filter Lists: Edit), CLOUDFLARE_ACCOUNT_ID
//
// API: GET /accounts/{id}/rules/lists (find by name), PUT /accounts/{id}/rules/lists/{list_id}/items (replace all, async),
// GET /accounts/{id}/rules/lists/bulk_operations/{operation_id} (poll).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseCsv } from 'csv-parse/sync';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const val = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);

const listName = val('--list');
const dry = flag('--dry-run');
const csvPath = val('--csv') ?? path.join(repoRoot, 'docs/refresh/bulk-redirects.csv');

if (!listName) {
  console.error('usage: node scripts/sync-bulk-redirects.mjs --list <name> [--dry-run] [--csv <path>]');
  process.exit(2);
}

if (!/^[a-z0-9_]+$/.test(listName)) {
  console.error(`invalid list name "${listName}": Cloudflare list names allow only [a-z0-9_]`);
  process.exit(2);
}

// Headerless 7-column file: source,target,status,preserve_query,include_subdomains,subpath,preserve_suffix
const bool = (v) => String(v).trim().toUpperCase() === 'TRUE';
const items = parseCsv(readFileSync(csvPath, 'utf8'), { skip_empty_lines: true, relax_column_count: true }).map((c) => ({
  redirect: {
    source_url: c[0],
    target_url: c[1],
    status_code: Number(c[2] || 301),
    preserve_query_string: bool(c[3]),
    include_subdomains: bool(c[4]),
    subpath_matching: bool(c[5]),
    preserve_path_suffix: bool(c[6]),
  },
}));

if (dry) {
  console.log(`list "${listName}": would replace all items with ${items.length} entries from ${path.relative(repoRoot, csvPath)}`);
  console.log(JSON.stringify(items.slice(0, 3), null, 2));
  process.exit(0);
}

const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) {
  console.error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required');
  process.exit(2);
}
const base = `https://api.cloudflare.com/client/v4/accounts/${account}/rules/lists`;
async function api(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const body = await res.json();
  if (!res.ok || body.success === false) throw new Error(`${init.method ?? 'GET'} ${url}: ${JSON.stringify(body.errors ?? body)}`);
  return body.result;
}

const lists = await api(base);
const list = lists.find((l) => l.name === listName && l.kind === 'redirect');
if (!list) {
  console.error(`no redirect list named "${listName}" (found: ${lists.map((l) => l.name).join(', ') || 'none'})`);
  process.exit(1);
}
const { operation_id: op } = await api(`${base}/${list.id}/items`, { method: 'PUT', body: JSON.stringify(items) });
for (let i = 0; i < 60; i++) {
  const r = await api(`${base}/bulk_operations/${op}`);
  if (r.status === 'completed') {
    console.log(`replaced ${items.length} items in "${listName}" (${list.id})`);
    process.exit(0);
  }
  if (r.status === 'failed') {
    console.error('bulk operation failed:', r.error ?? r);
    process.exit(1);
  }
  await new Promise((r2) => setTimeout(r2, 2000));
}
console.error(`timed out waiting for operation ${op}`);
process.exit(1);
