// Resolves a post's relative links: media to /media/<project>/, downloads to their release, other posts to their
// pages; links to any other repository file keep their text only. Also drops the post's own title and byline, and
// reports what the post uses (for scripts/sync.ts). The site passes { root }; the scripts pass { repo, project }.
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { PRIVATE_DIRS, PRIVATE_FILES } from '../consts.ts';
import { downloadUrl } from '../lib/downloads.ts';
import { postId } from '../lib/post-id.ts';

const MEDIA = /\.(png|jpe?g|gif|svg|webp|avif|mp4|webm)$/i;
const ABSOLUTE = /^([a-z][a-z0-9+.-]*:|\/|#)/i;
// Relative src or href in raw HTML isn't rewritten, so it would 404.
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
		const hiddenDraft = frontmatter.draft === true && !showDrafts;
		const media = (rel) => `${site}media/${project}/${encodePath(rel)}`;

		const inRepo = (rel, what) => {
			const abs = path.resolve(repo, rel);
			const back = path.relative(repo, abs).split(path.sep).join('/');
			if (back === '..' || back.startsWith('../') || path.isAbsolute(back)) throw new Error(`${where}: ${what} points outside the repository`);
			if (isPrivate(back)) throw new Error(`${where}: ${what} is private and can never be published`);
			return back;
		};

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
		// Reference-style images ([id]: path) are images too.
		const imageIds = new Set();
		walk(tree, (node) => {
			if (node.type === 'imageReference') imageIds.add(node.identifier);
			if (node.type === 'html' && !hiddenDraft && RAW_RELATIVE.test(node.value)) {
				throw new Error(`${where}: raw HTML with a relative src or href is not rewritten; use Markdown syntax: ${node.value.slice(0, 80)}`);
			}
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
		walk(tree, (node) => {
			if (node.children?.some((c) => unlink.has(c))) node.children = node.children.flatMap((c) => (unlink.has(c) ? c.children : [c]));
		});
	};
}
