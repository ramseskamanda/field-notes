// Where the projects' published files are read from: projects/ (committed; what the site publishes) or, for a local
// preview with drafts, .drafts/ (scripts/sync.ts --drafts writes it; it is never committed).
import path from 'node:path';

export const CONTENT_ROOT = path.resolve(process.cwd(), process.env.CONTENT_ROOT || 'projects');
