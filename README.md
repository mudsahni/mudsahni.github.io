# ms scratch

A small, text-first blog built from a dedicated Obsidian vault on the `ms-scratch` branch.

## Writing

Open `ms scratch/` as a separate desktop Obsidian vault. Only **Publish/** and the root **About.md** are intended for public content. Git tracks two empty hidden files so both folders appear on first pull.

1. Write in **Drafts**. In **Settings → Files and links**, set the default location for new notes to **In the folder specified below** and choose **Drafts**. Templates, drafts, settings and unsorted root notes are ignored by Git.
2. When ready, move the note into **Publish**. The filename or first heading becomes the title. To publish pictures too, move them into Publish with the note. A folder holding a note and its pictures can be moved in one step.
3. Changes inside Publish sync automatically. Moving an article back to Drafts takes its page out of the next build. Earlier versions stay public in Git history. Move any published pictures back too if you want them removed from the live site.
4. Edit the root **About.md** to change About. It stays out of the article index and RSS.

Keep confidential writing in a separate vault. Never force-add ignored files. The GitHub repository is public and every synced revision stays in its history.

## Using a template

Create and name a note in **Drafts**. Open the command palette and choose **Templates: Insert template** or copy a template’s contents into your draft. The desktop starter vault includes seven templates in its local `Templates` folder.

Use standalone prompt lines such as `%% What surprised me? %%` as writing cues. They stay off the site and feed. The raw source of a published note, including comments, is public on GitHub.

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
