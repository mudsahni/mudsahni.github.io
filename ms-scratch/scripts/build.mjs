import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escape, readVault, render } from './notes.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const web = join(root, 'web');
const template = readFileSync(join(web, 'layout.html'), 'utf8');
const mode = readFileSync(join(web, 'mode.js'), 'utf8');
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
  const article = (doc, base, solo = false) =>
    '<article><div>' +
    time(doc) +
    '<h2>' +
    (solo ? escape(doc.title) : '<a href="' + base + doc.route + '">' + escape(doc.title) + '</a>') +
    '</h2>' +
    '<div class="prose">' +
    render(doc, vault, base) +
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
      mode,
      content,
      base,
      year: new Date().getFullYear(),
      top: back ? '<a href="#top">Back to top</a>' : '',
      canonical: escape(new URL(path, baseURL).href),
      description: escape(description),
      title: title ? escape(title) + ' — ms scratch' : 'ms scratch',
      home: tab === 'home' ? current : '',
      index: tab === 'index' ? current : '',
      about: tab === 'about' ? current : '',
    };
    files.set(
      decodeURIComponent(path) + 'index.html',
      template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key]),
    );
  };
  page(
    '',
    '',
    'home',
    notes.length ? notes.map((doc) => article(doc, './')).join('\n') : empty,
    !!notes.length,
  );
  const items = notes.map(
    (doc) =>
      '<li><a href="../' +
      doc.route +
      '">' +
      time(doc) +
      '<span>' +
      escape(doc.title) +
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
      escape(about?.title || 'About') +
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
  const home = escape(baseURL.pathname);
  const missing = {
    title: '404 · Page not found — ms scratch',
    mode,
    year: new Date().getFullYear(),
    base: home,
    description: 'Page not found',
    content: `<section class="missing" aria-labelledby="missing-title">
      <p>404 · Page not found</p>
      <h2 id="missing-title">This thought got away.</h2>
      <a href="${home}">Back to notes</a>
    </section>`,
  };
  files.set(
    '404.html',
    template
      .replace('<link rel="canonical" href="{{canonical}}">', '<meta name="robots" content="noindex">')
      .replace(/\{\{(\w+)\}\}/g, (_, key) => missing[key] ?? ''),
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
  cpSync(join(web, 'style.css'), join(out, 'style.css'));
  for (const path of vault.media) {
    const dest = join(out, 'media', path);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(folder, path), dest);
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
