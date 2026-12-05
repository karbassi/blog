import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const expectBeacon = args.includes('--expect-beacon');
const expectNoBeacon = args.includes('--expect-no-beacon');
if (expectBeacon === expectNoBeacon) {
  console.error('usage: check-indieweb.mjs --expect-beacon | --expect-no-beacon');
  process.exit(2);
}

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const errors = [];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const required = [
  ['webmention link', /<link rel="webmention" href="https:\/\/webmention\.io\/karbassi\.com\/webmention"/],
  ['rel=me bluesky', /<link rel="me" href="https:\/\/bsky\.app\/profile\/karbassi\.com"/],
  ['rel=me mastodon', /<link rel="me" href="https:\/\/mstdn\.social\/@karbassi"/],
  ['h-entry', /class="[^"]*\bh-entry\b/],
  ['e-content', /class="[^"]*\be-content\b/],
  ['dt-published', /class="[^"]*\bdt-published\b/],
];

let posts = 0;
for (const d of readdirSync(dist, { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  const f = join(dist, d.name, 'index.html');
  if (!existsSync(f)) continue;
  const html = readFileSync(f, 'utf8');
  if (!/<article[^>]*class="[^"]*\bsingle\b/.test(html)) continue; // not a post page
  posts++;
  for (const [label, re] of required) {
    if (!re.test(html)) errors.push(`dist/${d.name}/index.html: missing ${label}`);
  }
}
if (posts === 0) errors.push('no post pages found in dist');

let beaconPages = 0;
for (const f of walk(dist)) {
  if (!/\.(html|js|css|xml|json|txt)$/.test(f)) continue;
  const text = readFileSync(f, 'utf8');
  if (/google-analytics|gtag\(|googletagmanager/i.test(text)) errors.push(`${f}: Google Analytics reference`);
  if (/static\.cloudflareinsights\.com\/beacon\.min\.js/.test(text)) beaconPages++;
}
if (expectBeacon) {
  const htmlPosts = posts;
  if (beaconPages < htmlPosts) errors.push(`beacon expected but found on ${beaconPages} pages (< ${htmlPosts} posts)`);
  const sample = readFileSync(join(dist, 'javascript-ucfirst', 'index.html'), 'utf8');
  if (!/test123/.test(sample)) {
    errors.push('beacon token not found in output');
  }
} else if (beaconPages > 0) {
  errors.push(`beacon found on ${beaconPages} files but none expected`);
}

if (errors.length) {
  console.error(errors.slice(0, 30).join('\n'));
  console.error(`check-indieweb: FAIL (${errors.length} problems)`);
  process.exit(1);
}
console.log(`check-indieweb: ok (${posts} posts, beacon ${expectBeacon ? 'present' : 'absent'})`);
