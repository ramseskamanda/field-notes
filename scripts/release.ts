// Publishes each finished post's downloads as a GitHub release on RELEASES_REPO (src/lib/downloads.ts), one release per
// post, from the files `bun run sync` staged in releases/<tag>/ and listed in projects/<project>/downloads.json.
//
//   bun run release              report only: which releases are up and match, and the command for each missing one
//   bun run release --publish    create the missing releases (this publishes the files: run it only when you mean to)
//
// It never changes or deletes a release that already exists: one whose assets differ from the list is reported, for you
// to deal with by hand. The repository must exist, have at least one commit, and be public, or readers couldn't download.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { RELEASES_REPO, readManifest, type Release } from '../src/lib/downloads.ts';

const SITE = path.resolve(import.meta.dir, '..');
const STAGE = path.join(SITE, 'releases');
const publish = process.argv.includes('--publish');

const gh = (...args: string[]) => spawnSync('gh', args, { cwd: SITE, encoding: 'utf8' });
const sha256 = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex');
const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const notes = (r: Release) =>
	[`The raw records that go with the post “${r.title.split(': ').slice(1).join(': ')}”.`, '', 'SHA-256:', '```', ...r.files.map((f) => `${f.sha256}  ${f.name}`), '```'].join('\n');

if (gh('--version').status !== 0) throw new Error('The GitHub CLI (gh) is needed: https://cli.github.com');
const repo = gh('repo', 'view', RELEASES_REPO, '--json', 'visibility');
const visibility = repo.status === 0 ? JSON.parse(repo.stdout).visibility : null;
if (!visibility) console.warn(`${RELEASES_REPO} doesn't exist yet (or gh can't see it): create it, public, with at least one commit.`);
else if (visibility !== 'PUBLIC') console.warn(`${RELEASES_REPO} is ${visibility.toLowerCase()}: readers can't download its release assets until it is public.`);

const releases = readdirSync(path.join(SITE, 'projects'))
	.flatMap((p) => Object.values(readManifest(path.join(SITE, 'projects', p))))
	.sort((a, b) => a.tag.localeCompare(b.tag));
if (!releases.length) console.log('No finished post has downloads.');

let failed = false;
for (const r of releases) {
	const dir = path.join(STAGE, r.tag);
	const staged = r.files.every((f) => existsSync(path.join(dir, f.name)) && sha256(path.join(dir, f.name)) === f.sha256);
	const view = visibility ? gh('release', 'view', r.tag, '--repo', RELEASES_REPO, '--json', 'assets') : null;
	if (view?.status === 0) {
		const assets: { name: string; size: number }[] = JSON.parse(view.stdout).assets;
		const differs = r.files.filter((f) => !assets.some((a) => a.name === f.name && a.size === f.size)).map((f) => f.name);
		const extra = assets.filter((a) => !r.files.some((f) => f.name === a.name)).map((a) => a.name);
		if (!differs.length && !extra.length) console.log(`${r.tag}: published, all ${r.files.length} assets match`);
		else {
			failed = true;
			console.log(`${r.tag}: published, but it differs from the list: ${[...differs.map((n) => `${n} missing or changed`), ...extra.map((n) => `${n} not listed`)].join('; ')}`);
		}
		continue;
	}
	if (!staged) {
		failed = true;
		console.log(`${r.tag}: not published, and releases/${r.tag}/ doesn't match the list: run bun run sync first`);
		continue;
	}
	const args = ['release', 'create', r.tag, ...r.files.map((f) => `releases/${r.tag}/${f.name}`), '--repo', RELEASES_REPO, '--title', r.title, '--notes', notes(r)];
	if (!publish || visibility !== 'PUBLIC') {
		console.log(`${r.tag}: not published. To publish it:\n  gh ${args.map((a) => (/^[\w./-]+$/.test(a) ? a : quote(a))).join(' ')}\n`);
		continue;
	}
	const made = gh(...args);
	if (made.status !== 0) {
		failed = true;
		console.log(`${r.tag}: gh release create failed:\n${made.stderr.trim()}`);
	} else console.log(`${r.tag}: published ${r.files.length} assets: ${made.stdout.trim()}`);
}
process.exit(failed ? 1 : 0);
