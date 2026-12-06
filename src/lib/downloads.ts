// A post's downloads (its raw records) are not served by the site. They go out as the assets of one GitHub release per
// post, on RELEASES_REPO, tagged <project>-part-<n>, and the post links to them there.
//
// scripts/sync.ts writes each project's manifest, projects/<project>/downloads.json (for every post with downloads: its
// release tag and title, and each file's repository path, asset name, size and SHA-256), and stages the files for
// upload in releases/<tag>/ (never committed). scripts/release.ts publishes a staged release, only when asked to.
import fs from 'node:fs';
import path from 'node:path';

/** The GitHub repository whose releases hold the downloads. It must be public, or readers can't download them. */
export const RELEASES_REPO = 'ramseskamanda/field-notes';
export const MANIFEST = 'downloads.json';

export interface Asset {
	/** The file's path in the research repository. */
	path: string;
	/** Its name as a release asset (release assets have no folders, so names must differ within a post). */
	name: string;
	size: number;
	sha256: string;
}

export interface Release {
	tag: string;
	title: string;
	files: Asset[];
}

/** Each post with downloads, keyed by its path in the repository ("posts/00-....md"). */
export type Manifest = Record<string, Release>;

export const releaseTag = (project: string, part: number) => `${project}-part-${part}`;

export const assetUrl = (tag: string, name: string) =>
	`https://github.com/${RELEASES_REPO}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(name)}`;

/** The manifest in a project's copy (projects/<project>/ or .drafts/<project>/); empty if it has no downloads. */
export function readManifest(repo: string): Manifest {
	const file = path.join(repo, MANIFEST);
	return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

/** Where a post's download is published, or null if the manifest doesn't list it. */
export function downloadUrl({ repo, post, rel }: { repo: string; post: string; rel: string }) {
	const release = readManifest(repo)[post];
	const asset = release?.files.find((f) => f.path === rel);
	return release && asset ? assetUrl(release.tag, asset.name) : null;
}
