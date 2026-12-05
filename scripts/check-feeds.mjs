#!/usr/bin/env node
// Feed check (AC6, AC7): validates dist/feed.xml (RSS 2.0) and dist/feed.json (JSON Feed 1.1).

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const postsDir = path.join(repoRoot, 'src/content/posts');
const distDir = path.join(repoRoot, 'dist');
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const RFC822 = /^[A-Z][a-z]{2}, \d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} (GMT|UTC|[+-]\d{4})$/;
const HTML_TAG = /<[a-z][\s\S]*>/i;

const failures = [];
const fail = (msg) => failures.push(msg);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function slugFor(file) {
  const stem = path.basename(file, path.extname(file));
  const name = stem === 'index' && path.dirname(file) !== postsDir ? path.basename(path.dirname(file)) : stem;
  return name.replace(DATE_PREFIX, '');
}

async function loadPosts() {
  const files = (await walk(postsDir)).filter((f) => /\.mdx?$/.test(f));
  const drafts = [];
  let published = 0;
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    const m = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*$/m.exec(text);
    const data = (m && parse(m[1])) || {};
    if (data.draft === true) drafts.push(slugFor(file));
    else published++;
  }
  return { drafts, published };
}

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

function tagText(xml, tag) {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? decode(m[1]).trim() : null;
}

function checkRootRelative(label, html) {
  if (/<script\b/i.test(html)) fail(`${label}: <script> element in content`);
  const m = html.match(/\s(?:src|href)=["']\/(?!\/)[^"']*["']/g);
  if (m) fail(`${label}: root-relative URL(s) in content: ${m.slice(0, 3).join(' | ')}${m.length > 3 ? ` (+${m.length - 3})` : ''}`);
}

function checkRss(xml, drafts, published) {
  if (!/^<\?xml[^>]*\?>/.test(xml.trimStart())) fail('feed.xml: missing XML declaration');
  const root = /<rss\s[^>]*version="2\.0"[^>]*>/.exec(xml);
  if (!root) fail('feed.xml: <rss version="2.0"> not found');
  const channelM = /<channel>([\s\S]*)<\/channel>/.exec(xml);
  if (!channelM) {
    fail('feed.xml: <channel> not found');
    return 0;
  }
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  const head = channelM[1].slice(0, channelM[1].indexOf('<item>') >= 0 ? channelM[1].indexOf('<item>') : undefined);
  for (const t of ['title', 'link', 'description']) {
    if (!tagText(head, t)) fail(`feed.xml: channel <${t}> missing or empty`);
  }
  if (items.length !== published) fail(`feed.xml: ${items.length} items, expected ${published} non-draft posts`);
  if (items.length && !/xmlns:content="http:\/\/purl\.org\/rss\/1\.0\/modules\/content\/"/.test(xml)) {
    fail('feed.xml: xmlns:content namespace missing');
  }
  items.forEach((item, i) => {
    const label = `feed.xml item ${i + 1}`;
    for (const t of ['title', 'link', 'guid', 'pubDate']) {
      if (!tagText(item, t)) fail(`${label}: <${t}> missing or empty`);
    }
    const guid = /<guid([^>]*)>/.exec(item);
    const guidText = tagText(item, 'guid');
    if (guid && !/isPermaLink="true"/.test(guid[1])) fail(`${label}: guid isPermaLink is not "true"`);
    if (guidText && !/^https:\/\/karbassi\.com\/blog\/[^/]+\/$/.test(guidText)) fail(`${label}: guid is not an absolute post URL: ${guidText}`);
    const pub = tagText(item, 'pubDate');
    if (pub && !RFC822.test(pub)) fail(`${label}: pubDate not RFC 822: ${pub}`);
    const content = tagText(item, 'content:encoded') ?? tagText(item, 'description');
    if (!content || !HTML_TAG.test(content)) fail(`${label}: no HTML in content:encoded/description`);
    if (!tagText(item, 'content:encoded')) fail(`${label}: content:encoded missing (full content required)`);
    if (content) checkRootRelative(label, content);
  });
  for (const slug of drafts) {
    if (xml.includes(`/blog/${slug}/`)) fail(`feed.xml: draft URL /blog/${slug}/ present`);
  }
  return items.length;
}

function checkJson(text, drafts, published) {
  let feed;
  try {
    feed = JSON.parse(text);
  } catch (err) {
    fail(`feed.json: invalid JSON: ${err.message}`);
    return 0;
  }
  if (feed.version !== 'https://jsonfeed.org/version/1.1') fail(`feed.json: version is ${JSON.stringify(feed.version)}, expected "https://jsonfeed.org/version/1.1"`);
  if (!feed.title || typeof feed.title !== 'string') fail('feed.json: title missing');
  if (!Array.isArray(feed.items)) {
    fail('feed.json: items is not an array');
    return 0;
  }
  if (feed.home_page_url !== 'https://karbassi.com/blog/') fail(`feed.json: home_page_url is ${feed.home_page_url}`);
  if (feed.feed_url !== 'https://karbassi.com/blog/feed.json') fail(`feed.json: feed_url is ${feed.feed_url}`);
  if (!Array.isArray(feed.authors) || !feed.authors.some((a) => a && a.name)) fail('feed.json: authors missing');
  if (feed.items.length !== published) fail(`feed.json: ${feed.items.length} items, expected ${published} non-draft posts`);
  feed.items.forEach((item, i) => {
    const label = `feed.json item ${i + 1}`;
    if (!item.id || typeof item.id !== 'string') fail(`${label}: id missing`);
    if (!item.url) fail(`${label}: url missing`);
    if (!item.content_html && !item.content_text) fail(`${label}: content_html/content_text missing`);
    if (!item.content_html) fail(`${label}: content_html missing (full content required)`);
    if (!item.date_published || !RFC3339.test(item.date_published)) fail(`${label}: date_published not RFC 3339: ${item.date_published}`);
    if (item.date_modified && !RFC3339.test(item.date_modified)) fail(`${label}: date_modified not RFC 3339: ${item.date_modified}`);
    if (item.tags && !Array.isArray(item.tags)) fail(`${label}: tags is not an array`);
    if (item.content_html) checkRootRelative(label, item.content_html);
  });
  for (const slug of drafts) {
    if (text.includes(`/blog/${slug}/`)) fail(`feed.json: draft URL /blog/${slug}/ present`);
  }
  return feed.items.length;
}

async function main() {
  const { drafts, published } = await loadPosts();
  let xml, json;
  try {
    xml = await readFile(path.join(distDir, 'feed.xml'), 'utf8');
  } catch {
    fail('dist/feed.xml not found; run npm run build first');
  }
  try {
    json = await readFile(path.join(distDir, 'feed.json'), 'utf8');
  } catch {
    fail('dist/feed.json not found; run npm run build first');
  }
  const rssCount = xml ? checkRss(xml, drafts, published) : 0;
  const jsonCount = json ? checkJson(json, drafts, published) : 0;
  console.log(`posts: ${published} published, ${drafts.length} draft; feed.xml items: ${rssCount}; feed.json items: ${jsonCount}`);
  for (const f of failures) console.log(`FAIL ${f}`);
  console.log(failures.length ? `${failures.length} failure(s)` : 'OK');
  process.exitCode = failures.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
