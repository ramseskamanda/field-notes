// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import rehypeDaggers from './src/plugins/rehype-daggers.mjs';
import rehypeFigures from './src/plugins/rehype-figures.mjs';
import rehypeSidenotes from './src/plugins/rehype-sidenotes.mjs';
import rehypeUnits from './src/plugins/rehype-units.mjs';
import remarkRepoPaths from './src/plugins/remark-repo-paths.mjs';

const SITE = fileURLToPath(new URL('.', import.meta.url));
// The projects' published files (projects/), or a preview copy with drafts (.drafts/, from `bun run drafts`).
const ROOT = path.resolve(SITE, process.env.CONTENT_ROOT || 'projects');
const SHOW_DRAFTS = process.env.CONTENT_ROOT === '.drafts';
// The path the site is served from: '/' at a root address, '/field-notes/' as a GitHub Pages project site.
const BASE = process.env.BASE_PATH || '/';
// A production build must know its address: canonical links, og:url, the sitemap and the RSS feed are built from it.
if (!process.env.SITE_URL && process.argv.includes('build') && !SHOW_DRAFTS) {
	throw new Error('Set SITE_URL (e.g. https://notes.example) for a production build.');
}

// Posts import their components the way their own repository's site does (../site/src/components/Name.astro). Here
// those imports resolve to this site's copy of each, in src/components/<project>/.
const projectComponents = {
	name: 'project-components',
	enforce: /** @type {const} */ ('pre'),
	resolveId(source, importer) {
		const m = source.match(/^\.\.\/site\/src\/components\/([\w-]+\.astro)$/);
		if (!m || !importer) return null;
		const rel = path.relative(ROOT, importer.split('?')[0]);
		const project = rel.split(path.sep)[0];
		if (rel.startsWith('..') || rel.split(path.sep)[1] !== 'posts') return null;
		const own = path.join(SITE, 'src/components', project, m[1]);
		if (!fs.existsSync(own)) throw new Error(`${rel} imports ${m[1]}, which the site doesn't have: copy it into src/components/${project}/`);
		return own;
	},
};

export default defineConfig({
	// Set SITE_URL on the host for canonical links, the sitemap and the RSS feed.
	site: process.env.SITE_URL || 'http://localhost:4321',
	base: BASE,
	trailingSlash: 'always',
	integrations: [mdx(), sitemap()],
	vite: { plugins: [projectComponents] },
	markdown: {
		// Astro 7's default processor (Sätteri) has no remark/rehype plugins; these need the unified pipeline.
		processor: unified({
			// Maths: $...$ inline and $$...$$ display, typeset by KaTeX at build time (no JavaScript on the page).
			remarkPlugins: [remarkMath, [remarkRepoPaths, { root: ROOT, base: BASE, showDrafts: SHOW_DRAFTS }]],
			rehypePlugins: [rehypeKatex, [rehypeFigures, { repo: ROOT }], rehypeDaggers, rehypeUnits, rehypeSidenotes],
		}),
		// The site is light only (the figures are drawn on a light surface), so code needs one theme.
		shikiConfig: { theme: 'github-light' },
	},
});
