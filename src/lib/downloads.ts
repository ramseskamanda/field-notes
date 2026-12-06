// Post downloads are hosted as GitHub release assets, one release per post.
import fs from 'node:fs';
import path from 'node:path';

/** Must be public, or readers can't download. */
export const RELEASES_REPO = 'ramseskamanda/field-notes';
export const MANIFEST = 'downloads.json';

export interface Asset {
	path: string;
	name: string;
	size: number;
	sha256: string;
}

export interface Release {
	tag: string;
	title: string;
	files: Asset[];
}

/** Keyed by the post's path, e.g. "posts/00-....md". */
export type Manifest = Record<string, Release>;

export const releaseTag = (project: string, part: number) => `${project}-part-${part}`;

export const assetUrl = (tag: string, name: string) =>
	`https://github.com/${RELEASES_REPO}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(name)}`;

export function readManifest(repo: string): Manifest {
	const file = path.join(repo, MANIFEST);
	return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

export function downloadUrl({ repo, post, rel }: { repo: string; post: string; rel: string }) {
	const release = readManifest(repo)[post];
	const asset = release?.files.find((f) => f.path === rel);
	return release && asset ? assetUrl(release.tag, asset.name) : null;
}
