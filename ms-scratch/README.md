# ms scratch

The [writing branch](https://github.com/mudsahni/mudsahni.github.io/tree/ms-scratch) holds the public Obsidian vault. The site at [muditsahni.com](https://muditsahni.com/) uses the Sand and Graphite reading modes. The header links to the latest notes, an index and About. The footer links to [RSS](https://muditsahni.com/feed.xml).

The homepage previews the first paragraph of each note, up to 200 characters. Longer notes get a Read more link. The article page and RSS feed keep the full text.

This folder contains the publisher. GitHub Pages allows deployment from the `gh-pages` branch. Changes here or a successful **Sync ms scratch** run on the writing branch trigger **Publish ms scratch** on this branch. The job checks out only `ms scratch/Publish/` and `ms scratch/About.md` from the writing branch, and treats both as data. Only the built `dist/` directory is deployed.

## Markdown

Headings, links, images, lists, tables, quotes, emphasis, strikethrough, footnotes, highlights, read-only checklists, Obsidian callouts and note links are supported. Fenced code with a common language name gets syntax highlighting. Inline and display math use native MathML. The renderer prepares these at build time, so article pages have no extra client-side dependencies.

Place pictures alongside the published note, or in a subfolder under Publish. A link to a file outside Publish cannot make that file public. Remove any private text from an article's source before moving it to Publish. GitHub keeps the history of files you sync.

## Local build

From this folder with Node.js 24 and Git installed, run `npm ci --ignore-scripts` and `npm test`. Set `VAULT_DIR` to the absolute path of the separate writing vault, then run `npm run build`. Preview the result with `python3 -m http.server 8080 --directory dist`. To change canonical links and RSS outside Pages, set `SITE_URL` to an HTTPS origin. The workflow uses the URL supplied by Pages.

The design lives in `web/`. The fonts are served locally under the licenses in `web/fonts/LICENSES.txt`. The files outside this folder at the branch root are from the previous website and are not included in the Pages build.
