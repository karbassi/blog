interface Author {
  name?: string;
  photo?: string;
  url?: string;
}
interface Mention {
  'wm-property'?: string;
  author?: Author;
  content?: { text?: string };
  published?: string;
  url?: string;
}

export function safeUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(href: string, text: string): HTMLAnchorElement {
  const a = el('a', text);
  a.href = href;
  a.rel = 'nofollow ugc noopener';
  return a;
}

function formatDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return null;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function render(root: HTMLElement, children: Mention[]): void {
  const likes = children.filter((m) => m['wm-property'] === 'like-of').length;
  const reposts = children.filter((m) => m['wm-property'] === 'repost-of').length;
  const replies = children.filter((m) => m['wm-property'] === 'in-reply-to' || m['wm-property'] === 'mention-of');
  if (!likes && !reposts && !replies.length) return;

  const empty = root.querySelector<HTMLElement>('.webmentions-empty');
  const counts = root.querySelector<HTMLElement>('.webmentions-counts');
  const list = root.querySelector<HTMLElement>('.webmentions-replies');
  if (!counts || !list) return;
  empty?.setAttribute('hidden', '');

  const parts: string[] = [];
  if (likes) parts.push(`${likes} ${likes === 1 ? 'like' : 'likes'}`);
  if (reposts) parts.push(`${reposts} ${reposts === 1 ? 'repost' : 'reposts'}`);
  counts.textContent = parts.join(' · ');
  counts.hidden = parts.length === 0;

  list.replaceChildren();
  for (const m of replies) {
    const li = el('li');
    const author = m.author ?? {};
    const photo = safeUrl(author.photo);
    if (photo) {
      const img = el('img');
      img.src = photo;
      img.alt = '';
      img.width = 32;
      img.height = 32;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      li.append(img);
    }
    const name = author.name || 'Someone';
    const authorUrl = safeUrl(author.url);
    const strong = el('strong');
    strong.append(authorUrl ? link(authorUrl, name) : document.createTextNode(name));
    li.append(strong);

    const text = m.content?.text;
    if (text) li.append(el('p', text));

    const when = formatDate(m.published);
    const mentionUrl = safeUrl(m.url);
    if (when || mentionUrl) {
      const foot = el('p');
      if (mentionUrl) foot.append(link(mentionUrl, when ?? 'View'));
      else if (when) foot.append(document.createTextNode(when));
      li.append(foot);
    }
    list.append(li);
  }
  list.hidden = replies.length === 0;
}

async function init(): Promise<void> {
  const root = document.querySelector<HTMLElement>('section.webmentions[data-target]');
  const target = root?.dataset.target;
  if (!root || !target) return;
  try {
    const api = new URL('https://webmention.io/api/mentions.jf2');
    api.searchParams.set('target', target);
    api.searchParams.set('per-page', '100');
    const res = await fetch(api);
    if (!res.ok) return;
    const json = await res.json();
    if (!json || !Array.isArray(json.children)) return;
    render(root, json.children);
  } catch {
    // fail silently
  }
}

// A speculatively prerendered page must not hit webmention.io until the visitor actually lands on it.
if ((document as Document & { prerendering?: boolean }).prerendering) {
  document.addEventListener('prerenderingchange', () => void init(), { once: true });
} else {
  void init();
}
