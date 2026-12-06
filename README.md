# Field notes

My research notes, as one static [Astro](https://astro.build) site.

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

## Downloads: GitHub releases

A post's downloads (the files under `downloads:` in its front matter, its raw records) are not part of the site. Each finished post with downloads gets one GitHub release on `ramseskamanda/field-notes` (`RELEASES_REPO` in `src/lib/downloads.ts`), tagged `<project>-part-<n>`, with the files as its assets; the post lists them at its end and links to them there.

- `bun run sync` lists them in `projects/<project>/downloads.json` (each file's name, size and SHA-256, and the release tag; committed) and stages the files in `releases/<tag>/` (never committed).
- `bun run release` reports, for each listed release, whether it is up and matches the list, and prints the `gh release create` command for each one that isn't. `bun run release --publish` creates the missing ones. It never changes or deletes a release that exists.
- The repository must be public, with at least one commit, or readers can't download. Publish a post's release before the post goes live, or its links are dead until then.

`bun run sync --drafts` copies drafts too, into `.drafts/`, for `bun run drafts`. `--only <project>` syncs one project.

## Deploying

The site is live at **https://ramseskamanda.github.io/field-notes/**, on GitHub Pages. `.github/workflows/deploy.yml` builds it and publishes it on every push to `main`, with `SITE_URL=https://ramseskamanda.github.io` and `BASE_PATH=/field-notes/` (every internal link goes through `src/lib/url.ts`, so the site works under that sub-path). So publishing a post is: `bun run sync`, `bun run release --publish` if it has downloads, then commit and push.

For a custom domain later: set it in the repository's Pages settings, then change `SITE_URL` in the workflow to it and `BASE_PATH` to `/`. Any other static host works too: build command `bun install --frozen-lockfile && bun run build`, output `dist`, the same two variables, and `BUN_VERSION` = `1.4.5`.
