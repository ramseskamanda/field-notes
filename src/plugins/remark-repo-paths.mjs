// Makes a research repository's Markdown work as pages of this site, without changing the Markdown itself.
//
// Each project's published files sit under <root>/<project>/ at the same paths they have in the project's own (private)
// repository, so a post's relative links mean the same thing here as there. This plugin:
// - drops the post's own H1 and the italic byline under it: the page header renders both from the front matter;
// - resolves relative links and images against the post's place in its repository:
//   images and media -> /media/<project>/<repo path> (copied there by scripts/media.ts; a missing file fails the build);
//   a file the post lists under `downloads:` -> its asset in the post's GitHub release (src/lib/downloads.ts);
//   another post -> its page, /<project>/<post id>/;
//   any other repository file or folder -> no link at all: the repositories are private, so the link's text stays, as
//   plain text;
// - reports what a post uses (onMedia for files to serve, onDownload for its downloads, onFile for files components
//   read at build time, such as <Circuit file="...">, onImport for the modules it imports), which scripts/sync.ts uses
//   to copy exactly those;
// - marks a GIF with an MP4 beside it so rehype-figures can show the video (with the GIF as fallback).
//
// Two modes. The site passes { root }: the project is the first folder under root. The scripts pass { repo, project }:
// scripts/sync.ts reads the post in the research repository itself, before anything is copied, with strict on, so a
// link to a file that doesn't exist fails even though the link will be dropped.
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { PRIVATE_DIRS, PRIVATE_FILES } from '../consts.ts';
import { downloadUrl } from '../lib/downloads.ts';
import { postId } from '../lib/post-id.ts';

const MEDIA = /\.(png|jpe?g|gif|svg|webp|avif|mp4|webm)$/i;
const ABSOLUTE = /^([a-z][a-z0-9+.-]*:|\/|#)/i;
// A relative src or href in raw HTML is never rewritten, so it would 404 under /<project>/<id>/.
const RAW_RELATIVE = /\b(?:src|href|poster)\s*=\s*(?!["']?(?:[a-z][a-z0-9+.-]*:|\/|#))/i;

const encodePath = (rel) => rel.split('/').map(encodeURIComponent).join('/');
export const isPrivate = (rel) =>
	PRIVATE_FILES.includes(rel) || PRIVATE_DIRS.some((d) => rel === d || rel.startsWith(`${d}/`)) || rel.split('/').some((s) => s.startsWith('.'));

function walk(node, fn) {
	fn(node);
	for (const child of node.children ?? []) walk(child, fn);
}

export default function remarkRepoPaths({ root, repo: fixedRepo, project: fixedProject, base = '/', showDrafts = false, strict = false, onMedia, onDownload, onFile, onImport }) {
	const site = base.endsWith('/') ? base : `${base}/`;
	return (tree, file) => {
		const source = file.path ?? file.history?.[0];
		if (!source) return;
		let repo = fixedRepo;
		let project = fixedProject;
		if (!repo) {
			project = path.relative(root, source).split(path.sep)[0];
			repo = path.join(root, project);
		}
		const dir = path.dirname(source);
		const where = `${project}/${path.relative(repo, source)}`;
		const frontmatter = file.data.astro?.frontmatter ?? {};
		// Astro renders every post at content sync, drafts included; a draft that is not shown must not break the build.
		const hiddenDraft = frontmatter.draft === true && !showDrafts;
		const media = (rel) => `${site}media/${project}/${encodePath(rel)}`;

		const inRepo = (rel, what) => {
			const abs = path.resolve(repo, rel);
			const back = path.relative(repo, abs).split(path.sep).join('/');
			if (back === '..' || back.startsWith('../') || path.isAbsolute(back)) throw new Error(`${where}: ${what} points outside the repository`);
			if (isPrivate(back)) throw new Error(`${where}: ${what} is private and can never be published`);
			return back;
		};

		// Downloads live in the research repository (checked in strict mode) and in the post's release, never in the site's
		// copy: here they are found in the manifest the sync wrote.
		const post = path.relative(repo, source).split(path.sep).join('/');
		const downloads = new Map();
		for (const d of frontmatter.downloads ?? []) {
			const rel = inRepo(d, `download ${d}`);
			if (strict && !fs.existsSync(path.join(repo, rel)) && !hiddenDraft) throw new Error(`${where}: missing download ${rel}`);
			onDownload?.(rel);
			downloads.set(rel, strict ? null : downloadUrl({ repo, post, rel }));
		}

		// In MDX the title comes after the import lines (mdxjsEsm nodes), so look past them.
		const start = tree.children.findIndex((n) => n.type !== 'mdxjsEsm' && n.type !== 'yaml' && n.type !== 'toml');
		const [first, second] = start === -1 ? [] : tree.children.slice(start);
		if (first?.type === 'heading' && first.depth === 1) {
			const byline = second?.type === 'paragraph' && second.children.length === 1 && second.children[0].type === 'emphasis';
			tree.children.splice(start, byline ? 2 : 1);
		}

		const rewrite = (url, asImage) => {
			if (!url || ABSOLUTE.test(url)) return { url };
			const [, rawPath, , hash = ''] = url.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/);
			let decoded;
			try {
				decoded = decodeURIComponent(rawPath);
			} catch {
				throw new Error(`${where}: malformed URL ${url}`);
			}
			const rel = inRepo(path.relative(repo, path.resolve(dir, decoded)), url);
			const abs = path.join(repo, rel);
			if (rel.startsWith('posts/') && /\.mdx?$/.test(rel)) {
				if (!fs.existsSync(abs) && !hiddenDraft) throw new Error(`${where}: no published post ${rel}`);
				if (!hiddenDraft && !showDrafts && fs.existsSync(abs) && parseFrontmatter(fs.readFileSync(abs, 'utf8')).frontmatter.draft === true) {
					throw new Error(`${where}: links to the unpublished draft ${rel}`);
				}
				return { url: `${site}${project}/${postId(path.basename(rel))}/${hash}` };
			}
			if (downloads.has(rel)) {
				const published = downloads.get(rel);
				if (published) return { url: `${published}${hash}` };
				if (strict || hiddenDraft) return { url };
				throw new Error(`${where}: the download ${rel} is not in ${project}/downloads.json; run bun run sync`);
			}
			if (asImage || MEDIA.test(rel)) {
				if (!fs.existsSync(abs)) {
					if (hiddenDraft) return { url: `${media(rel)}${hash}` };
					throw new Error(`${where}: missing media ${rel}`);
				}
				onMedia?.(rel);
				// rehype-figures reads the file for its size; it resolves this path against the site's content root.
				const props = { dataRepoPath: `${project}/${rel}` };
				const mp4 = rel.replace(/\.gif$/i, '.mp4');
				if (mp4 !== rel && fs.existsSync(path.join(repo, mp4))) {
					props.dataVideo = media(mp4);
					onMedia?.(mp4);
				}
				return { url: `${media(rel)}${hash}`, props: asImage ? props : undefined };
			}
			if (strict && !fs.existsSync(abs) && !hiddenDraft) throw new Error(`${where}: no such file ${rel}`);
			return { url, unlink: true };
		};

		const setProps = (node, props) => {
			node.data = { ...node.data, hProperties: { ...node.data?.hProperties, ...props } };
		};
		// Reference-style images ([id]: path) are images too: their definition is rewritten as one, and the image gets its props.
		const imageIds = new Set();
		walk(tree, (node) => {
			if (node.type === 'imageReference') imageIds.add(node.identifier);
			if (node.type === 'html' && !hiddenDraft && RAW_RELATIVE.test(node.value)) {
				throw new Error(`${where}: raw HTML with a relative src or href is not rewritten; use Markdown syntax: ${node.value.slice(0, 80)}`);
			}
			// Components that read a repository file at build time (<Circuit file="circuits/...">) need it copied too.
			if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && onFile) {
				for (const a of node.attributes ?? []) {
					if (a.type === 'mdxJsxAttribute' && a.name === 'file' && typeof a.value === 'string') onFile(inRepo(a.value, `<${node.name} file="${a.value}">`));
				}
			}
			if (node.type === 'mdxjsEsm' && onImport) {
				for (const m of node.value.matchAll(/\bfrom\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm)) onImport(m[1] ?? m[2]);
			}
		});
		const defProps = new Map();
		const unlink = new Set();
		walk(tree, (node) => {
			if (node.type !== 'link' && node.type !== 'image' && node.type !== 'definition') return;
			const asImage = node.type === 'image' || (node.type === 'definition' && imageIds.has(node.identifier));
			const { url, props, unlink: drop } = rewrite(node.url, asImage);
			if (drop) {
				if (node.type !== 'link') throw new Error(`${where}: write the link to ${node.url} inline, so it can be dropped (the repository is private)`);
				unlink.add(node);
				return;
			}
			node.url = url;
			if (props && node.type === 'image') setProps(node, props);
			if (props && node.type === 'definition') defProps.set(node.identifier, props);
		});
		walk(tree, (node) => {
			if (node.type === 'imageReference' && defProps.has(node.identifier)) setProps(node, defProps.get(node.identifier));
		});
		// The repository is private, so a link into it would 404: keep its text and drop the link.
		walk(tree, (node) => {
			if (node.children?.some((c) => unlink.has(c))) node.children = node.children.flatMap((c) => (unlink.has(c) ? c.children : [c]));
		});
	};
}
