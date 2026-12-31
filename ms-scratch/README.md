# ms scratch

The [writing branch](https://github.com/mudsahni/mudsahni.github.io/tree/ms-scratch) holds the public Obsidian vault. The site at [mudsahni.github.io](https://mudsahni.github.io/) uses the Sand and Graphite reading modes. The header links to the latest notes, an index and About. The footer links to [RSS](https://mudsahni.github.io/feed.xml).

This folder contains the publisher. GitHub Pages allows deployment from the `gh-pages` branch. Changes here or a successful **Sync ms scratch** run on the writing branch trigger **Publish ms scratch** on this branch. The job reads the vault as data. Only this folder supplies executable build code. Only the built `dist/` directory is deployed.

## Local build

From this folder with Node.js 24 and Git installed, run `npm ci --ignore-scripts` and `npm test`. Set `VAULT_DIR` to the absolute path of the separate writing vault, then run `npm run build`. Preview the result with `python3 -m http.server 8080 --directory dist`. To change canonical links and RSS outside Pages, set `SITE_URL` to an HTTPS origin. The workflow uses the URL supplied by Pages.

The design lives in `web/`. The fonts are served locally under the licenses in `web/fonts/LICENSES.txt`. The files outside this folder at the branch root are from the previous website and are not included in the Pages build.
