// Copies each project's finished posts, and only the files they use, into projects/<id>/. Downloads are listed in
// downloads.json and staged in releases/ for their GitHub release. Nothing is written if any check fails.
// A project whose files changed gets the time in its changed.json: the Research page lists the last changed first.
//   bun run sync                    finished posts, into projects/
//   bun run sync --only system-zero one project
//   bun run sync --drafts           drafts too, into .drafts/ (never committed)
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CHANGED } from '../src/lib/content.ts';
import { MANIFEST, releaseTag, type Manifest } from '../src/lib/downloads.ts';
import { PROJECTS } from '../src/projects.ts';
import { collect } from './collect.ts';

const SITE = path.resolve(import.meta.dir, '..');
const args = process.argv.slice(2);
const drafts = args.includes('--drafts');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const OUT = path.join(SITE, drafts ? '.drafts' : 'projects');
const STAGE = path.join(SITE, 'releases');
const GITHUB_LIMIT = 100 * 1024 * 1024; // GitHub refuses larger files
const TEXT = /\.(mdx?|txt|csv|tsv|json|jsonl|ya?ml)$|(^|\/)(README|SHA256SUMS)[^/]*$/i;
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

	// One release per post; release assets have no folders, so names within a post must differ.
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
	if (wanted.includes(CHANGED)) problems.push(`${p.id}: a post uses ${CHANGED}, the name the site keeps for the time a project last changed`);

	// The repository's own pre-publication scan, if it has one.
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
		if (bytes > GITHUB_LIMIT) console.warn(`${id}: ${rel} is ${mib(bytes)}; GitHub refuses files over 100 MiB`);
		if (existsSync(to) && hash(from) === hash(to)) continue;
		lines.push(`${existsSync(to) ? '~' : '+'} ${rel} (${size(bytes)})`);
		mkdirSync(path.dirname(to), { recursive: true });
		copyFileSync(from, to);
	}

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
	if (wanted.length) want.add(CHANGED); // the project's own stamp is kept, and is not itself a change
	for (const rel of filesUnder(out)) {
		if (want.has(rel)) continue;
		unlinkSync(path.join(out, rel));
		lines.push(`- ${rel}`);
	}
	// Anything added, changed or removed moves the project to the top of the Research page.
	if (lines.length && wanted.length) writeFileSync(path.join(out, CHANGED), `${JSON.stringify({ changed: new Date().toISOString() }, null, '\t')}\n`);
	removeEmptyDirs(out);
	console.log(`${id}: ${posts.length} post${posts.length === 1 ? '' : 's'}, ${wanted.length} files${lines.length ? '' : ', no changes'}`);
	for (const l of lines) console.log(`  ${l}`);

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
