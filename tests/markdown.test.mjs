import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanBody, llmsTxt, postMarkdown } from '../src/lib/markdown.ts';

const mdx = readFileSync(new URL('../src/content/posts/2026-12-01-interactive-example.mdx', import.meta.url), 'utf8');
const mdxBody = mdx.replace(/^---[\s\S]*?^---\n/m, '');

test('MDX imports and components are stripped, code fences kept', () => {
  const out = cleanBody(mdxBody);
  assert.ok(!/^import /m.test(out.split('```')[0]), 'top-level import removed');
  assert.ok(!out.includes('<Counter />'));
  assert.ok(!out.includes('<Counter label="Taps" start={10} />\n\nThe component'));
  assert.ok(out.includes('```mdx\nimport Counter'), 'import inside a fence survives');
  assert.ok(out.includes('<Counter label="Taps" start={10} />\n```'), 'component inside a fence survives');
  assert.ok(out.includes('independent instance of one component:\n\nThe component'));
});

test('paired JSX tags keep their text; lowercase HTML is untouched', () => {
  assert.equal(cleanBody('<Note kind="tip">Hello <b>there</b></Note>'), 'Hello <b>there</b>');
});

test('root-relative URLs become absolute outside fences only', () => {
  const body = ['![a](/blog/x.png) ![r][ref]', '[ref]: /blog/y.png "T"', '<img src="/blog/z.png">', '```', '[c](/blog/keep)', '```'].join('\n');
  const out = cleanBody(body);
  assert.ok(out.includes('![a](https://karbassi.com/blog/x.png)'));
  assert.ok(out.includes('![r](https://karbassi.com/blog/y.png "T")'));
  assert.ok(out.includes('src="https://karbassi.com/blog/z.png"'));
  assert.ok(out.includes('[c](/blog/keep)'));
  assert.equal(cleanBody('[p](//cdn.example/x)'), '[p](//cdn.example/x)');
});

const post = {
  title: 'Hello [world]',
  slug: 'hello',
  url: 'https://karbassi.com/blog/hello/',
  date: new Date('2008-01-03T00:00:00Z'),
  type: 'link',
  linkUrl: 'https://example.com/',
  tags: ['mac', 'bash'],
  body: '---\nnot front matter\n',
};

test('postMarkdown has title + date header', () => {
  const out = postMarkdown(post);
  assert.ok(out.startsWith('# Hello [world]\n\nPublished: 2008-01-03  \nURL: https://karbassi.com/blog/hello/  \nLink: https://example.com/  \nTags: mac, bash\n\n'));
});

test('llms.txt shape', () => {
  const out = llmsTxt([post]);
  const lines = out.split('\n');
  assert.match(lines[0], /^# /);
  assert.match(lines[2], /^> /);
  assert.ok(out.includes('- [Hello \\[world\\]](https://karbassi.com/blog/hello.md): 2008-01-03, link'));
});

test('fences: longer opening run is only closed by a run at least as long with no info string', () => {
  const body = ['````md', '```mdx', "import X from './x';", '<X />', '```', '````', '', "import Y from './y';"].join('\n');
  assert.equal(cleanBody(body), ['````md', '```mdx', "import X from './x';", '<X />', '```', '````'].join('\n'));
  const tilde = ['~~~', '```', 'import A from "a";', '~~~'].join('\n');
  assert.equal(cleanBody(tilde), tilde);
});

test('multiline JSX tags are stripped; text between paired tags kept', () => {
  const body = ['Before', '', '<Counter', '  label="Taps"', '  start={10}', '/>', '', '<Note', '  kind="tip"', '>', 'Inside text', '</Note>', '', 'After'].join('\n');
  assert.equal(cleanBody(body), ['Before', '', 'Inside text', '', 'After'].join('\n'));
});

test('blank-line runs inside fences are preserved; prose runs collapse', () => {
  const body = ['A', '', '', '', 'B', '```js', 'x();', '', '', '', 'y();', '```'].join('\n');
  assert.equal(cleanBody(body), ['A', '', 'B', '```js', 'x();', '', '', '', 'y();', '```'].join('\n'));
});

test('blank-line run right before a fence collapses to one', () => {
  assert.equal(cleanBody(['A', '', '', '', '```', 'x', '```'].join('\n')), ['A', '', '```', 'x', '```'].join('\n'));
});

test('JSX props with nested braces, strings and > are stripped', () => {
  assert.equal(cleanBody('<Note options={{ kind: "tip" }}>Inside text</Note>'), 'Inside text');
  assert.equal(cleanBody('<Chart data={[{ a: 1 }, { b: "}" }]} cmp={(x) => x > 1} />After'), 'After');
  assert.equal(cleanBody('a < B and <b>bold</b>'), 'a < B and <b>bold</b>');
});

test('escaped quotes inside JS expressions do not end the string early', () => {
  assert.equal(cleanBody('<X label={"a \\" } b"} />Tail'), 'Tail');
});

test('reference links become inline so concatenated posts cannot share labels', () => {
  const body = [
    'See ![1] and [the docs][Docs] or [Docs][] and [docs].',
    '[![logo][1]][docs] and `[1]` and [unknown] stay.',
    '```',
    '[1]: /in/code',
    '![1]',
    '```',
    '',
    '[1]: /blog/a.png "Shot \\"one\\""',
    '[docs]: <https://example.com/x y> \'Title\'',
  ].join('\n');
  const out = cleanBody(body);
  assert.equal(
    out,
    [
      'See ![1](https://karbassi.com/blog/a.png "Shot \\"one\\"") and [the docs](<https://example.com/x y> "Title") or [Docs](<https://example.com/x y> "Title") and [docs](<https://example.com/x y> "Title").',
      '[![logo](https://karbassi.com/blog/a.png "Shot \\"one\\"")](<https://example.com/x y> "Title") and `[1]` and [unknown] stay.',
      '```',
      '[1]: /in/code',
      '![1]',
      '```',
    ].join('\n'),
  );
});
