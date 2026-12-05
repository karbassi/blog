// Plain-Markdown rendering of posts for LLMs: /blog/<slug>.md, /blog/llms.txt, /blog/llms-full.txt.
// No astro:* imports so tests/markdown.test.mjs can load it directly with Node.

export const ORIGIN = 'https://karbassi.com';
export const SITE_TITLE = 'Mind Mining Medium';
export const SITE_SUMMARY =
  'Personal blog of Ali Karbassi, written since 2007: software, the web, tools and tinkering, plus short notes and links.';

// CommonMark fences: an opening run of 3+ backticks (info string without backticks) or tildes;
// closed only by a run of the same character, at least as long, followed by nothing but whitespace.
const FENCE_OPEN = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

// Strip MDX-only syntax and make root-relative URLs absolute. Fenced code blocks are left untouched.
export function cleanBody(body: string): string {
  const out: string[] = [];
  let prose: string[] = [];
  const flush = () => {
    if (prose.length) out.push(cleanProse(prose));
    prose = [];
  };
  let fence: string | null = null;
  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    if (fence) {
      out.push(line);
      const c = FENCE_CLOSE.exec(line);
      if (c && c[1][0] === fence[0] && c[1].length >= fence.length) fence = null;
      continue;
    }
    const o = FENCE_OPEN.exec(line);
    if (o) {
      flush();
      fence = o[1];
      out.push(line);
      continue;
    }
    prose.push(line);
  }
  flush();
  return out.join('\n').replace(/^\s*\n|\n\s*$/g, '');
}

// A run of non-fenced lines: drop MDX ESM lines, strip JSX tags (which may span lines), absolutize
// URLs, collapse blank-line runs. Fenced code never comes through here, so its blank lines survive.
function cleanProse(lines: string[]): string {
  const text = lines.filter((l) => !/^(import|export)\s.+/.test(l)).join('\n');
  return stripJsx(text)
    .split('\n')
    .map(absolutize)
    .filter((l, i, all) => l !== '' || i === 0 || all[i - 1] !== '')
    .join('\n');
}

// Remove JSX component tags (Capitalized names); keep any text between paired tags.
// The attribute pattern also matches newlines, so multiline tags go too.
function stripJsx(text: string): string {
  return text
    .replace(/<([A-Z][\w.]*)\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^}]*\})*?\/>/g, '')
    .replace(/<\/?[A-Z][\w.]*\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^}]*\})*>/g, '')
    .replace(/^[ \t]+$/gm, '');
}

function absolutize(line: string): string {
  return line
    .replace(/(\]\(\s*<?)\/(?!\/)/g, `$1${ORIGIN}/`)
    .replace(/^(\s*\[[^\]]+\]:\s*<?)\/(?!\/)/, `$1${ORIGIN}/`)
    .replace(/(\s(?:src|href|poster)=)(["'])\/(?!\/)/gi, `$1$2${ORIGIN}/`);
}

export interface MdPost {
  title: string;
  slug: string;
  url: string;
  date: Date;
  updated?: Date;
  type: string;
  linkUrl?: string;
  tags: string[];
  body: string;
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export function postMarkdown(p: MdPost): string {
  const meta = [`Published: ${isoDay(p.date)}`];
  if (p.updated) meta.push(`Updated: ${isoDay(p.updated)}`);
  meta.push(`URL: ${p.url}`);
  if (p.type === 'link' && p.linkUrl) meta.push(`Link: ${p.linkUrl}`);
  if (p.tags.length) meta.push(`Tags: ${p.tags.join(', ')}`);
  const body = cleanBody(p.body);
  return `# ${p.title}\n\n${meta.join('  \n')}\n\n${body}\n`;
}

export function mdUrl(slug: string): string {
  return `${ORIGIN}/blog/${slug}.md`;
}

export function llmsTxt(posts: MdPost[]): string {
  const lines = [
    `# ${SITE_TITLE}`,
    '',
    `> ${SITE_SUMMARY}`,
    '',
    `Every post below links to a plain-Markdown copy. The HTML version lives at the same path without \`.md\`. All posts in one file: ${ORIGIN}/blog/llms-full.txt`,
    '',
    '## Posts',
    '',
    ...posts.map((p) => `- [${p.title.replace(/[[\]]/g, '\\$&')}](${mdUrl(p.slug)}): ${isoDay(p.date)}${p.type !== 'article' ? `, ${p.type}` : ''}`),
    '',
    '## Optional',
    '',
    `- [RSS feed](${ORIGIN}/blog/feed.xml): full-content RSS 2.0`,
    `- [JSON Feed](${ORIGIN}/blog/feed.json): full-content JSON Feed 1.1`,
    '',
  ];
  return lines.join('\n');
}

export function llmsFullTxt(posts: MdPost[]): string {
  const head = `# ${SITE_TITLE}\n\n> ${SITE_SUMMARY}\n\n${posts.length} posts, newest first.\n`;
  return [head, ...posts.map(postMarkdown)].join('\n---\n\n');
}
