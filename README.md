# ms scratch

A small, text-first blog built from a dedicated Obsidian vault on the `ms-scratch` branch.

## Writing

Open `ms scratch/` as a separate vault. Everything you sync to this repository is public, including previous versions. Keep personal notes in a different vault.

- Create a Markdown file outside the root `Templates` folder. The first heading, or the filename when there is no heading, becomes the article title. A blank file stays off the site.
- Edit `About.md` at the vault root to update About. It stays out of the index and RSS.
- Editing a note updates its page. Deleting it removes the current page on the next build. Renaming the file changes the URL unless a fixed slug is set.
- Markdown, footnotes, Obsidian links such as `[[Book notes|what I read]]` and pasted pictures such as `![[photo.jpg]]` work. File and folder names starting with a dot are skipped.

## Using a template

Create and name a note in the vault root. Open the command palette and choose **Templates: Insert template**. You can also copy a template’s contents into a new note. The desktop starter vault has seven templates. Its `Templates` folder stays local, so a plain Git clone will not include those files.

Write below each prompt. Delete any headings you don’t need. The site and feed omit single-line prompts such as `%% What surprised me? %%` on their own lines, and skip untouched copies of the supplied templates. The source of any synced note, including comments, is public on GitHub.

## Optional properties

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

Every push to this branch runs **Sync ms scratch**. After it succeeds, **Publish ms scratch** on the approved `gh-pages` branch reads the notes, generates the articles, index and feed, and publishes them to [ms scratch](https://muditsahni.com/). See [Actions](https://github.com/mudsahni/mudsahni.github.io/actions) to check progress.

The [publisher and local build instructions](https://github.com/mudsahni/mudsahni.github.io/tree/gh-pages/ms-scratch) live on the deployment branch. Articles use their first commit date unless a date is specified. The blog follows the reader’s light or dark setting until they choose a mode.
