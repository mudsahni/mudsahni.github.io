import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import {
  renameSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { build } from '../scripts/build.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'scratch-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const folder = join(dir, 'vault'),
    out = join(dir, 'output');
  function writeVault(name, text) {
    const path = join(folder, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  const write = (name, text) => writeVault(name === 'About.md' ? name : 'Publish/' + name, text);
  const read = (path) => readFileSync(join(out, path), 'utf8');
  const publish = () => build({ folder, out, origin: 'https://example.org/' });
  write('About.md', '# About\n\nThis is a test.');
  return { out, folder, write, writeVault, read, publish };
}

test('Empty launch, editable About and a usable footer and feed', (t) => {
  const { write, read, publish } = fixture(t);
  assert.equal(publish(), 0);
  const html = read('index.html');
  assert.match(html, /No notes yet/);
  assert.match(html, /ms scratch<\/a><\/h1>/);
  assert.match(html, /class="rss"[\s\S]*?<svg/);
  assert.doesNotMatch(html, /<article>|<header>\s*[^<]*<p>/);
  assert.doesNotMatch(read('feed.xml'), /<item>/);
  write('About.md', 'Edited **in Obsidian**.');
  assert.equal(publish(), 0);
  assert.match(read('about/index.html'), /Edited <strong>in Obsidian<\/strong>/);
});

test('Ordinary Markdown publishes once, edits in place and disappears when removed', (t) => {
  const { out, folder, write, read, publish } = fixture(t);
  write('Some idea.md', 'An ordinary paragraph.');
  write('Blank.md', '');
  write('.trash/Before.md', 'Hidden');
  write('.obsidian/private.md', 'Hidden');
  assert.equal(publish(), 1);
  assert.match(read('index/index.html'), /notes\/some-idea\/">[\s\S]*Some idea/);
  assert.match(read('notes/some-idea/index.html'), /An ordinary paragraph/);
  write('Some idea.md', '# A new headline\n\nUpdated.');
  assert.equal(publish(), 1);
  assert.match(read('notes/some-idea/index.html'), /Updated\./);
  assert.match(read('feed.xml'), /<title>A new headline<\/title>/);
  assert.doesNotMatch(read('index.html'), /Hidden|An ordinary paragraph/);
  rmSync(join(folder, 'Publish/Some idea.md'));
  assert.equal(publish(), 0);
  assert(!existsSync(join(out, 'notes/some-idea/index.html')));
});

test('Nested notes, aliases, pictures, code, unsafe HTML, links, RSS and dates', (t) => {
  const { write, read, publish } = fixture(t);
  write(
    'folder/One.md',
    '---\ndate: 2026-01-01\ntitle: Fish & chips\n---\n\nHello. <script>alert(1)</script>\n\n[[Two|Next]]',
  );
  write(
    'Two.md',
    '---\ndate: 2026-02-15\n---\n\n![[Photo 1.jpg|320]]\n\n[[folder/One]]\n\n`[[One]]`\n\n[About](About.md)',
  );
  write('assets/Photo 1.jpg', 'test');
  assert.equal(publish(), 2);
  const home = read('index.html');
  assert(home.indexOf('February 15, 2026') < home.indexOf('January 1, 2026'));
  assert.doesNotMatch(home, /<script>alert/);
  assert.match(home, /Fish &amp; chips/);
  assert.doesNotMatch(home, /<img |<code>|>Next<\/a>/);
  assert.match(read('notes/two/index.html'), /<code>\[\[One\]\]<\/code>/);
  assert.match(read('notes/folder-one/index.html'), /href="\.\.\/\.\.\/notes\/two\/">Next/);
  assert.match(read('notes/two/index.html'), /src="..\/..\/media\/assets\/Photo%201.jpg"/);
  assert.match(read('notes/two/index.html'), /href="..\/..\/about\/"/);
  assert.match(read('feed.xml'), /https:\/\/example.org\/notes\/two\//);
  assert.match(read('feed.xml'), /https:\/\/example.org\/media\/assets\/Photo%201.jpg/);
});

test('An essay stops at its opening paragraph on the homepage only', (t) => {
  const { write, read, publish } = fixture(t);
  write('Essay.md', '# Rain & sun\n\nIs it *raining*?\n\nThe rest of the essay.\n\nThe last line.');
  write('About.md', 'First paragraph.\n\nMore about me.');
  publish();
  const home = read('index.html');
  assert.match(home, /Is it <em>raining<\/em>\?/);
  assert.doesNotMatch(home, /rest of the essay|last line/);
  assert.equal(home.split('href="./notes/essay/"').length - 1, 2);
  assert.match(home, /aria-label="Read more of Rain &amp; sun">Read more/);
  for (const path of ['notes/essay/index.html', 'feed.xml']) {
    assert.match(read(path), /The rest of the essay\.[\s\S]*The last line\./);
    assert.doesNotMatch(read(path), /Read more/);
  }
  assert.match(read('about/index.html'), /More about me/);
  assert.doesNotMatch(read('index/index.html'), /raining|Read more/);
});

test('Article hierarchy and smart quotes are for readers, with literal code and RSS', (t) => {
  const { write, read, publish } = fixture(t);
  write('Time.md', `# It's "time" <now>\n\nWhat's "time".... -- really?\n\n## Code\n\n\`'x'\``);
  publish();
  const page = read('notes/time/index.html');
  assert.equal(page.match(/<h1\b/g).length, 1);
  assert.match(page, /<h1>It’s “time” &lt;now&gt;<\/h1>/);
  assert.match(page, /<h2 id="time-code">Code<\/h2>/);
  assert.match(page, /<code>'x'<\/code>/);
  for (const html of [page, read('index.html')]) {
    assert(html.includes('What’s “time”.... -- really?'));
  }
  assert(read('index/index.html').includes('It’s “time” &lt;now&gt;'));
  assert(read('feed.xml').includes("What's &amp;quot;time&amp;quot;.... -- really?"));
});

test('Long opening paragraphs stop on a whole word, even inside Markdown', (t) => {
  const { write, read, publish } = fixture(t);
  const prefix = 'A & B < C. ' + 'light '.repeat(30);
  write('Long.md', prefix + '**unmistakably bright** in the sky.');
  publish();
  const home = read('index.html');
  assert(home.includes('A &amp; B &lt; C. ' + 'light '.repeat(30).trim() + '…'));
  assert.doesNotMatch(home, /unmist|bright|sky|\*\*/);
  assert.match(read('notes/long/index.html'), /<strong>unmistakably bright<\/strong>/);
  assert.match(read('feed.xml'), /in the sky/);
});

test('A complete short note needs no continuation, and media-only notes still have a link', (t) => {
  const { write, read, publish } = fixture(t);
  write('Small.md', 'A **tiny** idea.');
  publish();
  assert.match(read('index.html'), /A <strong>tiny<\/strong> idea\./);
  assert.doesNotMatch(read('index.html'), /Read more|…/);
  write('Photo.md', '![[Moon.png]]');
  write('Moon.png', 'picture');
  publish();
  const home = read('index.html');
  assert.match(home, /class="more" href="\.\/notes\/photo\/"/);
  assert.doesNotMatch(home, /Moon\.png|<img/);
  assert.match(read('notes/photo/index.html'), /<img src="\.\.\/\.\.\/media\/Moon.png"/);
});

test('A bad date cannot overwrite a good build', (t) => {
  const { write, read, publish } = fixture(t);
  publish();
  write('One.md', '---\ndate: 2026-02-31\n---\nText');
  assert.throws(publish, /Invalid date/);
  assert.match(read('index.html'), /No notes yet/);
});

test('Obsidian section links use the destination article ID and stay stable in the feed', (t) => {
  const { write, read, publish } = fixture(t);
  write(
    'Books/The Odyssey.md',
    '---\nslug: odyssey\n---\n# The Odyssey\n\n## Home again\n\nA paragraph.',
  );
  write(
    'A thought.md',
    '[[The Odyssey#Home again|Return]]\n\n[Read](Books/The%20Odyssey.md#Home%20again)',
  );
  assert.equal(publish(), 2);
  const page = read('notes/a-thought/index.html');
  assert.equal(page.split('href="../../notes/odyssey/#odyssey-home-again"').length - 1, 2);
  assert.match(read('notes/odyssey/index.html'), /id="odyssey-home-again"/);
  assert.match(read('feed.xml'), /https:\/\/example.org\/notes\/odyssey\/#odyssey-home-again/);
});

test('A missing page uses site-root links even when opened at a deeply nested URL', (t) => {
  const { folder, out, read } = fixture(t);
  for (const path of ['/', '/project/']) {
    build({ folder, out, origin: 'https://example.org' + path });
    const missing = read('404.html');
    assert.match(missing, /404 · Page not found/);
    assert.match(missing, /<h1>404<\/h1>\s*<p>Page not found<\/p>/);
    assert.doesNotMatch(
      missing,
      /<(header|nav|footer|button|svg)\b|This thought got away|ms scratch/,
    );
    assert.equal(missing.match(/<a /g).length, 1);
    assert.match(missing, /name="robots" content="noindex"/);
    assert(missing.includes('href="' + path + '">Back to notes</a>'));
    const version = createHash('sha256').update(read('style.css')).digest('hex').slice(0, 12);
    assert(missing.includes('href="' + path + 'style.css?v=' + version + '"'));
    assert(read('index.html').includes('href="./style.css?v=' + version + '"'));
    assert(!missing.includes('feed.xml'));
    assert(!missing.includes('{{'));
  }
});

test('Pages certificate provisioning cannot change canonical links or RSS identifiers', (t) => {
  const { folder, out, read, write } = fixture(t);
  write('Time.md', '---\ndate: 2026-01-01\n---\nAn idea.');
  for (const origin of [undefined, 'http://muditsahni.com', 'https://muditsahni.com/']) {
    build({ folder, out, origin });
    const url = 'https://muditsahni.com/notes/time/';
    assert(read('notes/time/index.html').includes('rel="canonical" href="' + url + '"'));
    assert(read('feed.xml').includes('<link>' + url + '</link><guid>' + url + '</guid>'));
  }
});

test('Templates stay local and an unfilled copy stays out of the site and RSS', (t) => {
  const { write, writeVault, read, publish, out } = fixture(t);
  writeVault('Templates/Book.md', 'This example is for the writer.');
  writeVault('Templates/images/cover.jpg', 'template attachment');
  writeVault('Templates/old/broken.md', '---\ndate: bad\n---\nIgnored before parsing.');
  writeVault('templates/Other.md', 'Also ignored.');
  const copy = '%% A prompt %%\n\n## Notes\n\n- \n\n## Code\n\n```\n```';
  write('A book.md', copy);
  assert.equal(publish(), 0);
  assert(!existsSync(join(out, 'media/Templates')));
  assert.doesNotMatch(read('feed.xml'), /<item>/);
  write('A book.md', copy + '\n\nSomething I underlined.\n%% A second prompt %%');
  assert.equal(publish(), 1);
  for (const path of ['index.html', 'notes/a-book/index.html', 'feed.xml']) {
    assert.match(read(path), /Something I underlined/);
    assert.doesNotMatch(
      read(path),
      /prompt|%%|This example|>Notes<\/h[23]>|<li><\/li>|<pre><code><\/code>/,
    );
  }
  write('A book.md', '%% Prompt %%\n\n```text\n%% Literal code %%\n```');
  assert.equal(publish(), 1);
  assert.match(read('notes/a-book/index.html'), /%% Literal code %%/);
});

test('Only filled sections of a template are shown, including their parent headings', (t) => {
  const { write, read, publish } = fixture(t);
  write(
    'Cake.md',
    '%% Prompt %%\n\n## Ingredients\n\n- \n\n## Method\n\n### Mix\n\n1. Stir.\n\n## Next time\n\n%% Prompt %%',
  );
  assert.equal(publish(), 1);
  const page = read('notes/cake/index.html');
  assert.match(page, />Method<\/h2>/);
  assert.match(page, />Mix<\/h3>/);
  assert.match(page, /<li>Stir\.<\/li>/);
  assert.doesNotMatch(page, /Ingredients|Next time|Prompt/);
});

test('Only Publish and root About can reach the site. Moving a note back removes it.', (t) => {
  const { folder, out, writeVault, write, read, publish } = fixture(t);
  for (const path of ['Loose.md', 'Drafts/Private.md', 'Drafts/sub/Broken.md', 'Other/One.md']) {
    writeVault(path, '---\ndate: invalid\n---\nNever publish');
  }
  writeVault('root.png', 'private');
  writeVault('Drafts/assets/hidden.jpg', 'private');
  writeVault('Drafts/Idea.md', 'A public line.\n\n![[Publish/photos/Sky.png]]');
  assert.equal(publish(), 0);
  assert(!existsSync(join(out, 'media')));
  assert.doesNotMatch(read('feed.xml'), /Never publish|A public line/);
  write('photos/Sky.png', 'picture');
  write('More.md', '[[Publish/Idea|Read the idea]]');
  const draft = join(folder, 'Drafts/Idea.md');
  const live = join(folder, 'Publish/Idea.md');
  renameSync(draft, live);
  assert.equal(publish(), 2);
  assert.match(read('notes/idea/index.html'), /media\/photos\/Sky.png/);
  assert.equal(read('media/photos/Sky.png'), 'picture');
  assert.match(read('notes/more/index.html'), /notes\/idea\/">Read the idea/);
  assert(!existsSync(join(out, 'media/root.png')));
  assert(!existsSync(join(out, 'media/Drafts')));
  renameSync(live, draft);
  assert.equal(publish(), 1);
  assert(!existsSync(join(out, 'notes/idea')));
  assert.doesNotMatch(read('feed.xml'), /A public line/);
});

test('The preview keeps inline formatting while richer blocks and footnotes stay in the post and RSS', (t) => {
  const { write, read, publish } = fixture(t);
  write(
    'Notebook.md',
    [
      '## An experiment',
      '',
      '**Words** and *rhythm*, ~~old~~ and ==new==, `==literal==`.[^1]',
      '',
      '- [x] Weighed',
      '- [ ] Baked',
      '',
      '| Time | Oven |',
      '| --- | ---: |',
      '| 9:30 | 175 |',
      '',
      '> [!note] A detail',
      '> Read [[About|the author]].',
      '',
      '> [!tip]- Test <script>',
      '> Try a **second** time.',
      '',
      '> [!question]+',
      '>',
      '> Why?',
      '',
      '```python',
      'def f(x):',
      '    return x + 1',
      '```',
      '',
      '```unknown-lang',
      '<script>literal</script>',
      '```',
      '',
      'Distance is $d=ct$.',
      '',
      '$$',
      '\\frac{1}{2}',
      '$$',
      '',
      '[^1]: An aside.',
    ].join('\n'),
  );
  assert.equal(publish(), 1);
  const home = read('index.html');
  assert.match(home, /<strong>Words<\/strong> and <em>rhythm<\/em>/);
  assert.match(home, /<mark>new<\/mark>/);
  assert.doesNotMatch(home, /<table>|<details|<math |footnote|#fn|An aside|<pre>/);
  const html = read('notes/notebook/index.html');
  for (const tag of [
    '<strong>Words</strong>',
    '<em>rhythm</em>',
    '<s>old</s>',
    '<mark>new</mark>',
    '<code>==literal==</code>',
    '<table>',
    'checked="checked"',
    '<details class="callout">',
    'Test &lt;script&gt;',
    '<strong>second</strong>',
    '<details class="callout" open="">',
    'class="hljs-keyword"',
    '&lt;script&gt;literal',
    '<math xmlns=',
    'display="block"',
    '<mfrac>',
    'id="fn-notebook-1"',
  ]) {
    assert(html.includes(tag), tag);
  }
  assert.equal(html.match(/disabled="disabled"/g).length, 2);
  assert.doesNotMatch(html, /<script>literal|<script src=|\[!note\]/);
  const feed = read('feed.xml');
  assert.match(feed, /&lt;mark&gt;new/);
  assert.match(feed, /https:\/\/example.org\/about\//);
  assert.match(feed, /&lt;math xmlns=/);
  assert(feed.includes('https://example.org/notes/notebook/#fn-notebook-1'));
  assert(feed.includes('https://example.org/notes/notebook/#fnref-notebook-1'));
});

test('Code fences preserve prompt and Obsidian notation. Currency stays ordinary text.', (t) => {
  const { write, read, publish } = fixture(t);
  write(
    'Literal.md',
    [
      'Tea was $3 and lunch was $12.',
      '',
      '```text',
      '%% Only an example %%',
      '[[About]]',
      '> [!note] A line',
      '$x^2$',
      '==not highlighted==',
      '```',
    ].join('\n'),
  );
  assert.equal(publish(), 1);
  const html = read('notes/literal/index.html');
  assert.match(html, /Tea was \$3 and lunch was \$12\./);
  assert.match(html, /%% Only an example %%/);
  assert.match(html, /\[\[About\]\]/);
  assert.doesNotMatch(html, /class="callout"|<mark>|<math /);
});
