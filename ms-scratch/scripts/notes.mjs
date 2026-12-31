import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, posix } from 'node:path';
import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import { katex } from '@mdit/plugin-katex';
import { mark } from '@mdit/plugin-mark';
import { tasklist } from '@mdit/plugin-tasklist';
import hljs from 'highlight.js/lib/common';
import { parse } from 'yaml';

function markdown(typographer) {
  const parser = new MarkdownIt({
    html: false,
    linkify: true,
    typographer,
    highlight(code, language) {
      // Unknown languages and plain fences use MarkdownIt's standard escaped output.
      if (!language || !hljs.getLanguage(language)) return '';
      return hljs.highlight(code, { language, ignoreIllegals: true }).value;
    },
  })
    .disable('replacements') // Curly quotes, without changing dashes, ellipses or symbols.
    .use(footnote)
    .use(mark)
    .use(tasklist, { disabled: true })
    .use(katex, { output: 'mathml', trust: false, maxSize: 16, maxExpand: 500, throwOnError: false });
  parser.renderer.rules.footnote_anchor = footnoteAnchor;
  parser.renderer.rules.callout_title = calloutTitle;
  parser.renderer.rules.wiki = wiki;
  parser.block.ruler.before('paragraph', 'obsidian-prompt', promptBlock, { alt: ['paragraph'] });
  parser.inline.ruler.before('link', 'wikilink', wikiLink);
  parser.core.ruler.before('inline', 'callouts', callouts);
  parser.core.ruler.after('inline', 'note-links', noteLinks);
  return parser;
}

const md = markdown(true);
const feed = markdown(false);
// Titles are plain text. Only enable typesetting and HTML escaping.
const titles = new MarkdownIt('zero', { typographer: true }).enable('smartquotes');
export const headline = (value) => titles.renderInline(value);
export const escape = (value) => md.utils.escapeHtml(String(value));
const relativeName = (name) => name.replace(/^Publish\//, '');
const image = /\.(png|jpe?g|gif|webp|avif)$/i;

function footnoteAnchor(tokens, i, options, env, renderer) {
  const name = renderer.rules.footnote_anchor_name(tokens, i, options, env, renderer);
  const again = tokens[i].meta.subId;
  const id = name + (again ? ':' + again : '');
  return ` <a href="#fnref${escape(id)}" class="footnote-backref" aria-label="Back to the text">Back</a>`;
}

// Obsidian callouts are ordinary blockquotes with a [!type] first line.
// Convert only parsed quotes so code samples and literal examples stay intact.
function callouts(state) {
  const { tokens } = state;
  for (let i = tokens.length - 3; i >= 0; i--) {
    const open = tokens[i];
    if (open.type !== 'blockquote_open' || tokens[i + 1].type !== 'paragraph_open') continue;
    const first = tokens[i + 2];
    const marker = first.content.match(/^\[!([a-z][\w-]*)\]([+-]?)[ \t]*([^\n]*)(?:\n|$)/i);
    if (!marker) continue;
    const close = tokens.find(
      (t, j) => j > i && t.type === 'blockquote_close' && t.level === open.level,
    );
    if (!close) continue;
    const [, type, fold, label] = marker;
    open.tag = close.tag = fold ? 'details' : 'div';
    open.attrSet('class', 'callout');
    if (fold === '+') open.attrSet('open', '');
    const title = new state.Token('callout_title', fold ? 'summary' : 'p', 0);
    title.content = label.trim() || type[0].toUpperCase() + type.slice(1).toLowerCase();
    first.content = first.content.slice(marker[0].length);
    tokens.splice(i + 1, first.content ? 0 : 3, title);
  }
}

function calloutTitle(tokens, i) {
  const { tag, content } = tokens[i];
  return `<${tag} class="callout-title">${escape(content)}</${tag}>\n`;
}

// The vault templates use standalone Obsidian comments as writing prompts.
// A block rule leaves literal examples inside code fences alone.
function promptBlock(state, line, end, silent) {
  const text = state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
  if (!/^%%(?:(?!%%).)*%%\s*$/.test(text)) return false;
  if (!silent) {
    state.env.hasPrompts = true;
    state.line = line + 1;
  }
  return true;
}

function omitEmptySections(body) {
  if (!body.includes('%%')) return body;
  const tokens = [];
  const env = {};
  md.block.parse(body, md, env, tokens);
  if (!env.hasPrompts) return body;

  // Group each top-level block with its contents, including nested list items.
  const blocks = [];
  for (const token of tokens) {
    if (token.level === 0 && token.map) {
      const depth = token.type === 'heading_open' ? Number(token.tag[1]) : 0;
      blocks.push({ range: token.map, depth, filled: token.type === 'hr' });
    }
    if (blocks.length && token.content.trim()) blocks.at(-1).filled = true;
  }

  // Keep a heading only once its section or a subsection has real writing.
  const lines = body.split('\n');
  const pending = [];
  let written = false;
  const omit = (block) => lines.fill('', ...block.range);
  for (const block of blocks) {
    if (block.depth) {
      while (pending.at(-1)?.depth >= block.depth) omit(pending.pop());
      pending.push(block);
    } else if (block.filled) {
      written = true;
      pending.length = 0;
    } else omit(block);
  }
  pending.forEach(omit);
  return written ? lines.join('\n').trim() : '';
}

export function slug(text) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-|-$/g, '');
}

function files(folder, prefix = '') {
  return readdirSync(join(folder, prefix), { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      if (entry.name.startsWith('.')) return [];
      // Check this at the boundary, before parsing or copying vault files.
      if (!prefix) {
        const isAbout = entry.isFile() && entry.name === 'About.md';
        const isPublic = entry.isDirectory() && entry.name === 'Publish';
        if (!isAbout && !isPublic) return [];
      }
      const name = posix.join(prefix, entry.name);
      if (entry.isDirectory()) return files(folder, name);
      return entry.isFile() ? [name] : [];
    });
}

// Use the first Git commit for ordinary notes, so an edit never bumps an old article.
function created(file) {
  try {
    const times = execFileSync(
      'git',
      ['--literal-pathspecs', 'log', '--follow', '--format=%aI', '--', basename(file)],
      {
        cwd: dirname(file),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
      .trim()
      .split('\n');
    if (times.at(-1)) return new Date(times.at(-1));
  } catch {
    /* Unversioned local draft */
  }
  const stat = statSync(file);
  return stat.birthtimeMs > 0 ? stat.birthtime : stat.mtime;
}

function readNote(folder, name) {
  const path = join(folder, name);
  let body = readFileSync(path, 'utf8')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  const fm = body.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  let fields = {};
  if (fm) {
    fields = parse(fm[1], { maxAliasCount: 10 }) || {};
    body = body.slice(fm[0].length).trim();
  }
  const heading = body.match(/^#\s+([^\n]+)/);
  if (heading) body = body.slice(heading[0].length).trim();
  const title = String(fields.title || heading?.[1] || basename(name).slice(0, -3)).trim();
  const date = String(fields.date || '').trim();
  const dt = date ? new Date(date) : created(path);
  if (
    !Number.isFinite(dt.getTime()) ||
    (/^\d{4}-\d\d-\d\d$/.test(date) && dt.toISOString().slice(0, 10) !== date)
  )
    throw Error('Invalid date in ' + name + '. Use YYYY-MM-DD or leave the date out.');
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
  const published = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'long',
  }).format(dt);
  const id = slug(String(fields.slug || relativeName(name).slice(0, -3))) || 'note';
  return { name, title, body: omitEmptySections(body), id, date: dt, day, published };
}

export function readVault(folder) {
  const paths = files(folder);
  const markdown = paths
    .filter((name) => /\.md$/i.test(name))
    .map((name) => readNote(folder, name));
  const about = markdown.find((doc) => doc.name === 'About.md');
  const notes = markdown.filter((note) => note !== about && note.body);
  notes.sort((a, b) => b.date - a.date || a.name.localeCompare(b.name));
  const used = new Set();
  for (const note of [...notes].sort((a, b) => a.name.localeCompare(b.name))) {
    let id = note.id,
      n = 2;
    while (used.has(id)) id = note.id + '-' + n++;
    used.add(id);
    note.id = id;
    note.route = 'notes/' + encodeURIComponent(id) + '/';
  }
  if (about) about.route = 'about/';
  const media = paths.filter((path) => image.test(path)).map(relativeName);
  const docs = [about, ...notes].filter(Boolean);
  const links = new Map();
  const add = (key, value) => {
    key = key.normalize('NFC').toLowerCase();
    if (!links.has(key)) links.set(key, value);
    else if (links.get(key) !== value) links.set(key, null);
  };
  for (const doc of docs) {
    for (const key of [
      doc.name,
      doc.name.slice(0, -3),
      relativeName(doc.name),
      relativeName(doc.name).slice(0, -3),
      basename(doc.name),
      basename(doc.name).slice(0, -3),
      doc.title,
    ])
      add(key, doc.route);
  }
  for (const path of media) {
    const url = 'media/' + path.split('/').map(encodeURIComponent).join('/');
    add('Publish/' + path, url);
    add(path, url);
    add(basename(path), url);
  }
  const documentIds = new Map(docs.map((doc) => [doc.route, doc.id]));
  return { about, notes, media, links, documentIds };
}

// Parse Obsidian links as Markdown tokens. Leave examples in inline/fenced code alone.
function wikiLink(state, silent) {
  const hit = state.src.slice(state.pos).match(/^(!?)\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/);
  if (!hit) return false;
  if (!silent) {
    const [, embed, target, alias] = hit;
    const label = alias || basename(target).replace(/\.md$/i, '');
    const token = state.push('wiki', '', 0);
    token.meta = { target, label, embed: !!embed && image.test(target) };
  }
  state.pos += hit[0].length;
  return true;
}

function targetURL(link, env) {
  if (/^[a-z][\w+.-]*:|^\/\//i.test(link)) return null;
  const hash = link.indexOf('#');
  let file = hash < 0 ? link : link.slice(0, hash);
  const heading = hash < 0 ? '' : link.slice(hash + 1);
  try {
    file = decodeURIComponent(file);
  } catch {
    return null;
  }
  file = file.normalize('NFC').toLowerCase();
  const resolved = file
    ? env.links.get(posix.join(dirname(env.doc.name), file).toLowerCase()) || env.links.get(file)
    : env.doc.route;
  if (!resolved) return null;
  let anchor = heading;
  try {
    anchor = decodeURIComponent(heading);
  } catch {}
  // The post ID scopes headings on the shared homepage. Resolve it from the
  // destination, so a link from one note to another reaches the right section.
  const id = env.documentIds.get(resolved);
  return env.base + resolved + (anchor && id ? '#' + id + '-' + slug(anchor) : '');
}
function wiki(tokens, i, opts, env) {
  const { target, label, embed } = tokens[i].meta;
  const url = targetURL(target, env);
  if (!url) return escape(label);
  if (embed) {
    const size = /^\d{1,4}$/.test(label);
    return (
      '<img src="' +
      escape(url) +
      '" alt="' +
      escape(size ? basename(target) : label) +
      '" loading="lazy"' +
      (size ? ' width="' + label + '"' : '') +
      '>'
    );
  }
  return '<a href="' + escape(url) + '">' + escape(label) + '</a>';
}

function noteLinks(state) {
  const { doc } = state.env;
  const ids = new Set();
  for (const [i, t] of state.tokens.entries()) {
    if (t.type === 'heading_open' || t.type === 'heading_close') {
      // The article title is h1. About and feed content follow a level-two title.
      const offset = doc.name === 'About.md' || state.md === feed ? 1 : 0;
      t.tag = 'h' + Math.min(6, Math.max(2, Number(t.tag.slice(1))) + offset);
      if (t.type === 'heading_open') {
        const stem = doc.id + '-' + slug(state.tokens[i + 1].content);
        let id = stem,
          n = 2;
        while (ids.has(id)) id = stem + '-' + n++;
        ids.add(id);
        t.attrSet('id', id);
      }
    }
    for (const part of t.children || []) {
      if (part.type !== 'image' && part.type !== 'link_open') continue;
      const key = part.type === 'image' ? 'src' : 'href';
      const url = targetURL(part.attrGet(key), state.env);
      if (url) part.attrSet(key, url);
      if (part.type === 'image') part.attrSet('loading', 'lazy');
    }
  }
}

function context(doc, vault, base) {
  return { doc, links: vault.links, documentIds: vault.documentIds, base, docId: doc.id };
}

// Work with Markdown tokens so the homepage never needs the full essay's HTML.
// Skip leading headings, images and code blocks. Footnotes belong to the article.
export function preview(doc, vault, base) {
  const env = context(doc, vault, base);
  const tokens = md.parse(doc.body, env);
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'footnote_block_open') break;
    if (token.type !== 'inline' || tokens[i - 1]?.type !== 'paragraph_open') continue;
    const inline = token.children.filter(
      (part) => !['image', 'footnote_ref', 'html_inline'].includes(part.type) && !part.meta?.embed,
    );
    const text = inline
      .map((part) => {
        if (part.type === 'wiki') return part.meta.label;
        if (part.type === 'softbreak' || part.type === 'hardbreak') return ' ';
        return part.content;
      })
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;

    // Clip the readable text, never a tag, entity or Markdown delimiter.
    const limit = 200;
    const chars = Array.from(text);
    if (chars.length > limit) {
      const start = chars.slice(0, limit).join('');
      const space = start.lastIndexOf(' ');
      const excerpt = space > 0 ? start.slice(0, space) : chars.slice(0, limit - 1).join('');
      return { html: escape(excerpt) + '…', more: true };
    }
    // A complete paragraph has three tokens: open, inline and close.
    return {
      html: md.renderer.renderInline(inline, md.options, env),
      more: tokens.length > 3 || inline.length !== token.children.length,
    };
  }
  return { html: '', more: true };
}

export function render(doc, vault, base) {
  const env = context(doc, vault, base);
  if (!/^https?:/.test(base)) return md.render(doc.body, env);
  // Feed readers need an absolute destination for the note and return links.
  const html = feed.render(doc.body, env);
  const url = escape(new URL(doc.route, base).href);
  return html.replaceAll('href="#fn', () => 'href="' + url + '#fn');
}
