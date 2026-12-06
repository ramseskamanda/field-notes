# Field notes

My research notes, as one static [Astro](https://astro.build) site: a landing page, the projects, and a short philosophy. Each project is a private research repository (System Zero, Breadboard Brain). Only its finished posts, and the files they use, are copied here and published. The build never reads the research repositories.

Run everything with [bun](https://bun.sh).

```bash
bun install
bun run sync                                 # copy finished posts and their files into projects/
bun run release                              # report which posts' downloads still need a GitHub release
bun run dev                                  # http://localhost:4321, what would be published
bun run drafts                               # the same with drafts, copied into .drafts/ (never committed)
SITE_URL=https://example.org bun run build   # dist/; SITE_URL is required
bun run preview                              # serve dist/
```

Only one dev server runs at a time (Astro allows one per project, and both use `public/media/`).

## Pages

- `/` the landing page: a sun of dots rising over a horizon (`src/components/RisingSun.astro`) and Feynman's line. The sun follows the pointer up and down (a finger drags it) and settles back when let go.
- `/projects/` a card per project: its title over its live figure, which works right there.
- `/philosophy/` a short credo, centred.
- `/<project>/` the project's own page (the home page it had as a site of its own): title, live figure, about, posts.
- `/<project>/<post>/` a post. `00-does-a-system-one-model-know-connect-four.md` in System Zero becomes `/system-zero/does-a-system-one-model-know-connect-four/`.

The projects, their order, titles, taglines, about text and marks are in `src/projects.ts`.

## How a post gets here

`bun run sync` (`scripts/sync.ts`) reads each project's `posts/` in its repository (`source` in `src/projects.ts`, a sibling checkout) and copies, at the same paths, into `projects/<project>/`:

- every post with `draft: false` in its front matter;
- the figures and media it shows (and the MP4 beside each GIF);
- the files its components read at build time (`<Circuit file="...">`).

Nothing else. Files that no post uses any more are removed, so `git status` shows exactly what is about to go out: review it, then commit to publish. The sync writes nothing if any project fails a check: a link to a draft, a missing file, a path under `private/`, `PLAN.md`, `CLAUDE.md` or a dotfile, a component the site doesn't have, two downloads with one name, or a hit from the repository's own publish scan (`private/publish/scan_files.py`, run on every text file, downloads included, when the repository has one). It warns about files over 25 MiB, which Cloudflare Pages won't serve.

## Downloads: GitHub releases

A post's downloads (the files under `downloads:` in its front matter, its raw records) are not part of the site. Each finished post with downloads gets one GitHub release on `ramseskamanda/field-notes` (`RELEASES_REPO` in `src/lib/downloads.ts`), tagged `<project>-part-<n>`, with the files as its assets; the post lists them at its end and links to them there.

- `bun run sync` lists them in `projects/<project>/downloads.json` (each file's name, size and SHA-256, and the release tag; committed) and stages the files in `releases/<tag>/` (never committed).
- `bun run release` reports, for each listed release, whether it is up and matches the list, and prints the `gh release create` command for each one that isn't. `bun run release --publish` creates the missing ones. It never changes or deletes a release that exists.
- The repository must be public, with at least one commit, or readers can't download. Publish a post's release before the post goes live, or its links are dead until then.

`bun run sync --drafts` copies drafts too, into `.drafts/`, for `bun run drafts`. `--only <project>` syncs one project.

## How a post becomes a page

The Markdown is rendered as written in the research repository; the plugins in `src/plugins/` make it work here.

- **Front matter:** `title`, `description`, `date`, `part`, `draft`, and optionally `downloads` (repository paths). The page header shows the title, part, date and reading time, so the post's own `# Title` and the italic line under it are dropped. Downloads are listed at the end of the post, with their sizes, linking to the post's release.
- **Links:** relative, as in the repository. An image or a video goes to its copy under `/media/<project>/`; a download, to its release asset; another post goes to its page; a link to any other repository file keeps its text and loses the link (the repositories are private).
- **Figures, notes, daggers, units, maths:** as on the projects' own sites. A paragraph holding only an image becomes a numbered figure; footnotes also appear in the right margin on wide screens; `$...$` and `$$...$$` are typeset by KaTeX at build time.
- **Components:** an MDX post imports its components as `../site/src/components/<Name>.astro`, as in its own repository. Here that import resolves to this site's copy, `src/components/<project>/<Name>.astro` (`astro.config.mjs`). These copies are kept by hand: when a project changes a component, copy it again. Breadboard Brain's `Circuit.astro` differs in one line, where it finds the circuit files.

## Design

The white, lab-sheet design made for System Zero and Breadboard Brain, shared by every page here (`src/styles/global.css`, tokens at the top): ink `#0b0b0b`, greys, hairline rules, one accent blue `#1f4ebf`; Inter for structure, Source Serif 4 for reading, JetBrains Mono for labels; a centred text column with a rail on the left and a notes margin on the right. Light only.

- **Marks:** the spike (a single nerve impulse, from Breadboard Brain) is the site's mark and favicon. A project's pages show its own mark and name instead: System Zero keeps its two pieces and its favicon (`src/components/Mark.astro`).
- **Live figures:** the rising sun on the landing page, System Zero's playable board and Breadboard Brain's FitzHugh–Nagumo field, all in one language of dots, hairlines and the accent blue. Each respects reduced motion.
- **Footer:** the copyright, on the right. There is no feed.

## Deploying

The site is live at **https://ramseskamanda.github.io/field-notes/**, on GitHub Pages. `.github/workflows/deploy.yml` builds it and publishes it on every push to `main`, with `SITE_URL=https://ramseskamanda.github.io` and `BASE_PATH=/field-notes/` (every internal link goes through `src/lib/url.ts`, so the site works under that sub-path). So publishing a post is: `bun run sync`, `bun run release --publish` if it has downloads, then commit and push.

For a custom domain later: set it in the repository's Pages settings, then change `SITE_URL` in the workflow to it and `BASE_PATH` to `/`. Any other static host works too: build command `bun install --frozen-lockfile && bun run build`, output `dist`, the same two variables, and `BUN_VERSION` = `1.4.5`.

## Fonts

Source Serif 4, Inter and JetBrains Mono, under the SIL Open Font License, installed from Fontsource and served by the site itself.
