// What a project's posts use, worked out by the site's own remark plugin run on each post, so every form of link the
// site rewrites counts. Shared by scripts/sync.ts (reading the research repository) and scripts/media.ts (reading the
// site's copy).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { VFile } from 'vfile';
import remarkRepoPaths from '../src/plugins/remark-repo-paths.mjs';

export interface Used {
	/** The posts, repo-relative ("posts/00-....md"). */
	posts: string[];
	/** Files the site serves: figures and media. */
	media: Set<string>;
	/** Each post's downloads, which go out as its GitHub release's assets, and its front matter. */
	downloads: Map<string, { files: string[]; title: string; part: number }>;
	/** Files components read at build time (<Circuit file="...">). */
	files: Set<string>;
	/** Each post's imports. */
	imports: Map<string, string[]>;
}

export function collect(repo: string, project: string, { drafts, strict }: { drafts: boolean; strict: boolean }): Used {
	const used: Used = { posts: [], media: new Set(), downloads: new Map(), files: new Set(), imports: new Map() };
	const dir = path.join(repo, 'posts');
	if (!existsSync(dir)) return used;
	for (const name of readdirSync(dir).filter((f) => /\.mdx?$/.test(f)).sort()) {
		const file = path.join(dir, name);
		const { frontmatter, content } = parseFrontmatter(readFileSync(file, 'utf8'));
		if (!drafts && frontmatter.draft !== false) continue; // a post without draft: false is not finished
		const rel = `posts/${name}`;
		used.posts.push(rel);
		const imports: string[] = [];
		const downloads: string[] = [];
		const transform = remarkRepoPaths({
			repo,
			project,
			strict,
			showDrafts: drafts,
			onMedia: (r: string) => used.media.add(r),
			onDownload: (r: string) => downloads.push(r),
			onFile: (r: string) => used.files.add(r),
			onImport: (s: string) => imports.push(s),
		});
		const parser = unified().use(remarkParse).use(remarkMath); // maths, so braces inside $...$ aren't read as MDX
		if (name.endsWith('.mdx')) parser.use(remarkMdx);
		const vfile = new VFile({ path: file, value: content, data: { astro: { frontmatter } } });
		transform(parser.parse(vfile), vfile);
		used.imports.set(rel, imports);
		if (downloads.length) used.downloads.set(rel, { files: downloads, title: String(frontmatter.title), part: Number(frontmatter.part) });
	}
	return used;
}
