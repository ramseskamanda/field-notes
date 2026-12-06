// projects/ (published) or .drafts/ (local preview with drafts).
import path from 'node:path';

export const CONTENT_ROOT = path.resolve(process.cwd(), process.env.CONTENT_ROOT || 'projects');
