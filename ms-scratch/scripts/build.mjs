import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escape, headline, preview, readVault, render } from './notes.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const web = join(root, 'web');
const read = (file) => readFileSync(join(web, file), 'utf8');
const layout = read('layout.html');
const mode = read('mode.js');
const css = read('style.css');
const cssVersion = createHash('sha256').update(css).digest('hex').slice(0, 12);
const template = (file) => layout.replace('{{body}}', () => read(file).trimEnd());
const blogPage = template('blog.html');
const missingPage = template('404.html');
const fill = (source, vars) => {
  const fields = { mode, cssVersion, ...vars };
  return source.replace(/\{\{(\w+)\}\}/g, (_, key) => fields[key]);
};
const blog = new URL('https://muditsahni.com/');
const empty = '<p class="empty">No notes yet.</p>';
const current = ' aria-current="page"';
const time = (doc) => '<time datetime="' + doc.day + '">' + doc.published + '</time>';

export function build({
  folder = join(root, 'ms scratch'),
  out = join(root, 'dist'),
  origin = blog,
} = {}) {
  const baseURL = new URL(origin);
  baseURL.pathname = baseURL.pathname.replace(/\/+$/, '') + '/';
  if (!['http:', 'https:'].includes(baseURL.protocol)) throw Error('Expected a site URL.');
  // Pages can report HTTP while it provisions the certificate. Keep RSS GUIDs stable.
  if (baseURL.hostname === blog.hostname) baseURL.protocol = blog.protocol;
  const vault = readVault(folder);
  const { notes, about } = vault;
  const excerpt = (doc, base) => {
    const { html, more } = preview(doc, vault, base);
    const link = more
      ? `<a class="more" href="${base}${doc.route}" aria-label="Read more of ${headline(doc.title)}">Read more <span aria-hidden="true">→</span></a>`
      : '';
    return '<p>' + [html, link].filter(Boolean).join(' ') + '</p>';
  };
  const article = (doc, base, solo = false) =>
    '<article><div>' +
    time(doc) +
    (solo
      ? `<h1>${headline(doc.title)}</h1>`
      : `<h2><a href="${base}${doc.route}">${headline(doc.title)}</a></h2>`) +
    '<div class="prose">' +
    (solo ? render(doc, vault, base) : excerpt(doc, base)) +
    '</div></div></article>';
  const files = new Map();
  const page = (
    path,
    title,
    tab,
    content,
    back = false,
    description = 'A personal scratchpad by Mudit Sahni.',
  ) => {
    const base = path ? '../'.repeat(path.split('/').length - 1) : './';
    const vars = {
      content,
      base,
      page: tab,
      brandTag: tab === 'note' ? 'div' : 'h1',
      year: new Date().getFullYear(),
      top: back ? '<a href="#top">Back to top</a>' : '',
      metadata: `<link rel="alternate" type="application/rss+xml" href="${base}feed.xml" title="ms scratch">
  <link rel="canonical" href="${escape(new URL(path, baseURL).href)}">`,
      description: escape(description),
      title: title ? escape(title) + ' — ms scratch' : 'ms scratch',
      home: tab === 'home' ? current : '',
      index: tab === 'index' ? current : '',
      about: tab === 'about' ? current : '',
    };
    files.set(decodeURIComponent(path) + 'index.html', fill(blogPage, vars));
  };
  page(
    '',
    '',
    'home',
    notes.length ? notes.map((doc) => article(doc, './')).join('\n') : empty,
    notes.length > 1,
  );
  const items = notes.map(
    (doc) =>
      '<li><a href="../' +
      doc.route +
      '">' +
      time(doc) +
      '<span>' +
      headline(doc.title) +
      '</span></a></li>',
  );
  page(
    'index/',
    'Index',
    'index',
    '<section id="index"><h2>Index</h2>' +
      (items.length ? '<ol>' + items.join('') + '</ol>' : '<p>No notes yet.</p>') +
      '</section>',
    items.length > 10,
  );
  page(
    'about/',
    about?.title || 'About',
    'about',
    '<section id="about"><h2>' +
      headline(about?.title || 'About') +
      '</h2><div class="prose">' +
      (about ? render(about, vault, '../') : '') +
      '</div></section>',
  );
  for (const [i, doc] of notes.entries()) {
    const link = (n, text) => (n ? '<a href="../../' + n.route + '">' + text + '</a>' : '');
    const nav =
      '<div class="pager">' +
      link(notes[i - 1], 'Newer note') +
      '<a href="../../">All notes</a>' +
      link(notes[i + 1], 'Older note') +
      '</div>';
    page(doc.route, doc.title, 'note', article(doc, '../../', true) + nav, true, doc.title);
  }
  // A missing address can be many levels deep. Root all assets at the Pages base path.
  files.set(
    '404.html',
    fill(missingPage, {
      base: escape(baseURL.pathname),
      title: '404 · Page not found',
      description: 'Page not found',
      metadata: '<meta name="robots" content="noindex">',
    }),
  );
  const itemsXML = notes.slice(0, 40).map((doc) => {
    const url = escape(new URL(doc.route, baseURL).href);
    return (
      '<item><title>' +
      escape(doc.title) +
      '</title><link>' +
      url +
      '</link><guid>' +
      url +
      '</guid><pubDate>' +
      doc.date.toUTCString() +
      '</pubDate><description>' +
      escape(render(doc, vault, baseURL.href)) +
      '</description></item>'
    );
  });
  files.set(
    'feed.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>ms scratch</title><link>' +
      escape(baseURL.href) +
      '</link><description>Notes by Mudit Sahni.</description>\n' +
      itemsXML.join('\n') +
      '\n</channel></rss>\n',
  );
  // Only replace the build output after all notes have rendered successfully.
  if (
    resolve(out) === resolve(folder) ||
    resolve(folder).startsWith(resolve(out) + '/') ||
    resolve(out).startsWith(resolve(folder) + '/')
  )
    throw Error('Invalid output directory');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [name, body] of files) {
    const path = join(out, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  }
  cpSync(join(web, 'fonts'), join(out, 'fonts'), { recursive: true });
  writeFileSync(join(out, 'style.css'), css);
  for (const path of vault.media) {
    const dest = join(out, 'media', path);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(folder, 'Publish', path), dest);
  }
  writeFileSync(join(out, '.nojekyll'), '');
  return notes.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(
    'Built ms scratch with',
    build({ folder: process.env.VAULT_DIR, origin: process.env.SITE_URL }),
    'notes.',
  );
}
