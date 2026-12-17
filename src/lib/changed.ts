// The projects in the order the Research page shows them: the one whose posts or figures changed last comes first.
// `bun run sync` stamps a project's folder (changed.json) whenever it changes a file there.
import fs from 'node:fs';
import path from 'node:path';
import { PROJECTS, type Project } from '../projects';
import { CHANGED, CONTENT_ROOT } from './content';

/** When the project's files last changed here, in milliseconds; 0 if it has never been stamped. */
export function changedAt(id: string): number {
	const file = path.join(CONTENT_ROOT, id, CHANGED);
	if (!fs.existsSync(file)) return 0;
	const t = Date.parse(JSON.parse(fs.readFileSync(file, 'utf8')).changed);
	return Number.isNaN(t) ? 0 : t;
}

/** Last changed first. Projects with the same stamp, or none, keep their order in src/projects.ts. */
export function byLastChange(): Project[] {
	return PROJECTS.map((project, i) => ({ project, i, t: changedAt(project.id) }))
		.sort((a, b) => b.t - a.t || a.i - b.i)
		.map((x) => x.project);
}
