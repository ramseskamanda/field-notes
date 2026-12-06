// Copies the files the posts serve (figures, media, downloads) from the site's copy of each project into
// public/media/<project>/<repo path>, before each dev or build run. Files components only read at build time, such as
// circuit files, are not served. A file a post points to that is missing stops the run.
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { PROJECTS } from '../src/projects.ts';
import { collect } from './collect.ts';

const SITE = path.resolve(import.meta.dir, '..');
const ROOT = path.resolve(SITE, process.env.CONTENT_ROOT || 'projects');
const drafts = process.env.CONTENT_ROOT === '.drafts';
const OUT = path.join(SITE, 'public', 'media');

rmSync(OUT, { recursive: true, force: true });
let count = 0;
for (const p of PROJECTS) {
	const repo = path.join(ROOT, p.id);
	for (const rel of collect(repo, p.id, { drafts, strict: false }).media) {
		const dest = path.join(OUT, p.id, rel);
		mkdirSync(path.dirname(dest), { recursive: true });
		copyFileSync(path.join(repo, rel), dest);
		count += 1;
	}
}
console.log(`media: copied ${count} files to public/media from ${path.relative(SITE, ROOT)}/`);
