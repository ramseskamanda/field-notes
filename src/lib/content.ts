// projects/ (published) or .drafts/ (local preview with drafts).
import path from 'node:path';

export const CONTENT_ROOT = path.resolve(process.cwd(), process.env.CONTENT_ROOT || 'projects');

// In each project's folder: when `bun run sync` last changed that project's files here. The Research page reads it.
export const CHANGED = 'changed.json';
