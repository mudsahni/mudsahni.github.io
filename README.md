# ms scratch

A small, text-first blog built from a dedicated Obsidian vault on the `ms-scratch` branch.

## Writing

Open `ms scratch/` as a separate vault. Everything you sync to this repository is public, including previous versions. Keep personal notes in a different vault.

- Create a Markdown file anywhere in the vault. The first heading, or the filename when there is no heading, becomes the article title. A blank file stays off the site.
- Edit `About.md` at the vault root to update About. It stays out of the index and RSS.
- Editing a note updates its page. Deleting it removes the current page on the next build. Renaming the file changes the URL unless a fixed slug is set.
- Markdown, footnotes, Obsidian links such as `[[Book notes|what I read]]` and pasted pictures such as `![[photo.jpg]]` work. File and folder names starting with a dot are skipped.

No metadata is required. To set a different title, date or permanent URL, add any of these optional Obsidian properties.

```yaml
---
title: A thought
date: 2026-12-04
slug: thought
---
```

## Publishing

Obsidian Git can push changes automatically after a pause in editing. Open the vault from a checkout of this branch and set **Auto commit-and-sync interval** to two minutes, with **Auto commit-and-sync after stopping file edits** enabled. Use the **Git: Commit-and-sync** command for immediate sync. The GitHub repository and its history are public.

The Pages workflow runs on pushes to `ms-scratch`. The source in GitHub's Pages settings should be **GitHub Actions**. The generator uses each file’s first commit date unless a date is specified. The resulting website consists of HTML, a stylesheet, local fonts, images and an RSS feed. The only script on the site controls light and dark mode.

## Local preview

Use Node.js 24. Run `npm ci --ignore-scripts`, `npm test`, `npm run build` and `python3 -m http.server 8080 --directory dist`. The build reads `ms scratch/` and creates `dist/`. Set `SITE_URL` to the HTTPS origin for a custom domain. GitHub Pages supplies it automatically.
