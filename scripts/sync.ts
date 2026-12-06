// Copies each project's finished posts, and exactly the files they use, from its private research repository (the
// `source` in src/projects.ts) into projects/<id>/, at the same paths they have there. What a post uses: its figures and
// media (with the MP4 beside each GIF) and the files its components read at build time (<Circuit file="...">). Nothing
// else in the repository is read into the site.
//
// A post's downloads (the files under `downloads:` in its front matter, its raw records) are not copied into the site:
// they go out as the assets of the post's GitHub release (src/lib/downloads.ts). The sync lists them, with their sizes
// and SHA-256, in projects/<id>/downloads.json, and stages them in releases/<tag>/ for scripts/release.ts to upload.
//
// Files under projects/<id>/ that no post uses any more are removed, so `git status` here shows exactly what is about
// to go out. Nothing is written until every project checks out: a link to a draft, a missing or private file, a
// component the site doesn't have, two downloads with one name, or a hit from the repository's own publish scan stops
// the sync.
//
//   bun run sync                    finished posts, into projects/ (commit the result to publish it)
//   bun run sync --only system-zero one project
//   bun run sync --drafts           drafts too, into .drafts/ (never committed), for `bun run drafts`
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MANIFEST, releaseTag, type Manifest } from '../src/lib/downloads.ts';
import { PROJECTS } from '../src/projects.ts';
import { collect } from './collect.ts';

const SITE = path.resolve(import.meta.dir, '..');
const args = process.argv.slice(2);
const drafts = args.includes('--drafts');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const OUT = path.join(SITE, drafts ? '.drafts' : 'projects');
const STAGE = path.join(SITE, 'releases');
const PAGES_LIMIT = 25 * 1024 * 1024; // Cloudflare Pages serves no file larger than this
const TEXT = /\.(mdx?|txt|csv|tsv|json|jsonl|ya?ml)$|(^|\/)(README|SHA256SUMS)[^/]*$/i;
// Components a post imports as ../site/src/components/<Name>.astro; the site keeps its own copy of each, per project.
const COMPONENT = /^\.\.\/site\/src\/components\/([\w-]+\.astro)$/;

if (only && !PROJECTS.some((p) => p.id === only)) throw new Error(`No project "${only}" in src/projects.ts`);

const hash = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex');
const mib = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MiB`;
const size = (n: number) => (n >= 1024 * 1024 ? mib(n) : `${Math.max(1, Math.round(n / 1024))} KiB`);

function filesUnder(dir: string, rel = ''): string[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? filesUnder(path.join(dir, e.name), `${rel}${e.name}/`) : [`${rel}${e.name}`],
	);
}

function removeEmptyDirs(dir: string) {
	if (!existsSync(dir)) return;
	for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) removeEmptyDirs(path.join(dir, e.name));
	if (dir !== OUT && readdirSync(dir).length === 0) rmdirSync(dir);
}

type Plan = { id: string; repo: string; out: string; wanted: string[]; posts: string[]; manifest: Manifest };
const plans: Plan[] = [];
const problems: string[] = [];

for (const p of PROJECTS.filter((p) => !only || p.id === only)) {
	const repo = path.resolve(SITE, p.source);
	if (!existsSync(path.join(repo, 'posts'))) {
		problems.push(`${p.id}: no posts/ folder in ${p.source}; is the repository checked out there?`);
		continue;
	}
	let used;
	try {
		used = collect(repo, p.id, { drafts, strict: true });
	} catch (e) {
		problems.push((e as Error).message);
		continue;
	}
	for (const [post, imports] of used.imports) {
		for (const spec of imports) {
			const m = spec.match(COMPONENT);
			if (!m) problems.push(`${p.id}/${post}: imports ${spec}; the site provides only components imported as ../site/src/components/<Name>.astro`);
			else if (!existsSync(path.join(SITE, 'src/components', p.id, m[1])))
				problems.push(`${p.id}/${post}: imports ${m[1]}, which the site doesn't have yet: copy it into src/components/${p.id}/ (see README)`);
		}
	}
	for (const f of used.files) if (!existsSync(path.join(repo, f))) problems.push(`${p.id}: a component reads ${f}, which doesn't exist`);
	for (const f of used.media) {
		if (/\.gif$/i.test(f) && !used.media.has(f.replace(/\.gif$/i, '.mp4'))) console.warn(`${p.id}: ${f} has no MP4 beside it; it will show as a looping GIF`);
	}

	// Downloads: one release per post. Release assets have no folders, so the names within a post must differ.
	const manifest: Manifest = {};
	const tags = new Map<string, string>();
	for (const [post, d] of used.downloads) {
		const tag = releaseTag(p.id, d.part);
		if (tags.has(tag)) problems.push(`${p.id}: ${post} and ${tags.get(tag)} would share the release ${tag}`);
		tags.set(tag, post);
		const names = d.files.map((f) => path.basename(f));
		const twice = names.filter((n, i) => names.indexOf(n) !== i);
		if (twice.length) problems.push(`${p.id}/${post}: two downloads are named ${twice[0]}; release assets need distinct names`);
		manifest[post] = {
			tag,
			title: `${p.title}, part ${d.part}: ${d.title}`,
			files: d.files.map((f) => {
				const abs = path.join(repo, f);
				return { path: f, name: path.basename(f), size: statSync(abs).size, sha256: hash(abs) };
			}),
		};
	}
	const wanted = [...new Set([...used.posts, ...used.media, ...used.files])].sort();
	if (wanted.includes(MANIFEST)) problems.push(`${p.id}: a post uses ${MANIFEST}, the name the site keeps for its list of downloads`);

	// The repository's own check for what may go out (System Zero has one), on every text file,
	// downloads included.
	const scan = path.join(repo, 'private/publish/scan_files.py');
	const texts = [...wanted, ...Object.values(manifest).flatMap((r) => r.files.map((f) => f.path))].filter((f) => TEXT.test(f));
	if (existsSync(scan) && texts.length) {
		const r = spawnSync('python3', ['-I', scan, ...texts], { cwd: repo, encoding: 'utf8' });
		if (r.status !== 0) problems.push(`${p.id}: the repository's publish scan failed:\n${(r.stdout + r.stderr).trim()}`);
		else console.log(`${p.id}: publish scan clean on ${texts.length} text files`);
	}
	plans.push({ id: p.id, repo, out: path.join(OUT, p.id), wanted, posts: used.posts, manifest });
}

if (problems.length) {
	console.error(`\nNothing was copied. Fix these first:\n- ${problems.join('\n- ')}`);
	process.exit(1);
}

for (const { id, repo, out, wanted, posts, manifest } of plans) {
	const want = new Set(wanted);
	const lines: string[] = [];
	for (const rel of wanted) {
		const from = path.join(repo, rel);
		const to = path.join(out, rel);
		const bytes = statSync(from).size;
		if (bytes > PAGES_LIMIT) console.warn(`${id}: ${rel} is ${mib(bytes)}, over Cloudflare Pages' 25 MiB limit for one file`);
		if (existsSync(to) && hash(from) === hash(to)) continue;
		lines.push(`${existsSync(to) ? '~' : '+'} ${rel} (${size(bytes)})`);
		mkdirSync(path.dirname(to), { recursive: true });
		copyFileSync(from, to);
	}

	// The list of downloads, committed with the posts; the files themselves only in releases/ (never committed).
	const list = path.join(out, MANIFEST);
	const json = `${JSON.stringify(manifest, null, '\t')}\n`;
	if (Object.keys(manifest).length) {
		want.add(MANIFEST);
		const before = existsSync(list) ? readFileSync(list, 'utf8') : null;
		if (before !== json) {
			mkdirSync(out, { recursive: true });
			writeFileSync(list, json);
			lines.push(`${before === null ? '+' : '~'} ${MANIFEST}`);
		}
	}
	for (const rel of filesUnder(out)) {
		if (want.has(rel)) continue;
		unlinkSync(path.join(out, rel));
		lines.push(`- ${rel}`);
	}
	removeEmptyDirs(out);
	console.log(`${id}: ${posts.length} post${posts.length === 1 ? '' : 's'}, ${wanted.length} files${lines.length ? '' : ', no changes'}`);
	for (const l of lines) console.log(`  ${l}`);

	// Stage each release's files for upload: finished posts only, never drafts.
	if (drafts) continue;
	for (const old of existsSync(STAGE) ? readdirSync(STAGE) : []) {
		if (old.startsWith(`${id}-part-`) && !Object.values(manifest).some((r) => r.tag === old)) rmSync(path.join(STAGE, old), { recursive: true });
	}
	for (const r of Object.values(manifest)) {
		const dir = path.join(STAGE, r.tag);
		rmSync(dir, { recursive: true, force: true });
		mkdirSync(dir, { recursive: true });
		for (const f of r.files) copyFileSync(path.join(repo, f.path), path.join(dir, f.name));
		const total = r.files.reduce((n, f) => n + f.size, 0);
		console.log(`  release ${r.tag}: ${r.files.length} files, ${size(total)}, staged in releases/${r.tag}/`);
	}
}
console.log(
	drafts
		? '\nDrafts included: this copy is in .drafts/ and is never committed.'
		: '\nReview with `git status`. Publish new or changed releases with `bun run release` before the posts that link to them go live.',
);
