# Field notes

The author's public notes site: a landing page, the projects and a philosophy page. Each project is a private research repository; only its finished posts and the files they use are copied here, by `bun run sync`, and published. See [README.md](README.md) for how it works.

## Rules

1. **The build never reads a research repository.** Only `scripts/sync.ts` does, and it copies only what a finished post uses. Never copy anything else in by hand: code, journals, plans, `private/`, drafts.
2. **Posts are not edited here.** A post is changed in its own repository and synced again. The copies under `projects/` must stay byte-identical to their sources.
3. **Drafts never get committed.** They live in `.drafts/` (gitignored) and only show with `bun run drafts`.
4. **It is notes, not a lab.** The author is exploring AI and ML again for the joy of it; the site has no name of its own and should never read as an institution's work.
5. **Design is a first-class requirement.** Keep to the shared design in `src/styles/global.css`: white, hairline rules, one accent blue, Inter / Source Serif 4 / JetBrains Mono, live figures in one language of dots.
6. **Downloads go out as GitHub release assets, never in git.** One release per post, made by `bun run release --publish` from the files the sync staged in `releases/`.
7. **Ask before pushing, publishing, creating a remote repository or a release, or spending money.** Committing the synced `projects/` is what publishes a post, so show the `git status` first.
8. Use bun, not node or npm; versions are pinned in `package.json` and `bun.lock`.
