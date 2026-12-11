// Each post as plain Markdown, for readers that can't or won't run the page: AI agents, text browsers, scripts.
// A fetched post page is mostly markup: KaTeX writes every equation three times (drawn, MathML and its TeX), and each
// live circuit carries its whole circuit in two long URLs. An agent reading the page gets garbled maths and runs out of
// room before the end. This version keeps the text, the TeX, the figures (as absolute links with their captions) and a
// line for each live circuit, and drops the rest.
//
// The post's links go through the site's own remark-repo-paths, so they resolve exactly as on the page. Components
// become text: Aside a quote with its title, Details its summary and contents, Circuit its title and caption, any other
// component its caption and its SVG <desc>. A component with no text to give stops the build, so nothing goes missing.
import fs from 'node:fs';
import path from 'node:path';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { AUTHOR } from '../consts';
import remarkRepoPaths from '../plugins/remark-repo-paths.mjs';
import { project as projectById } from '../projects';
import { CONTENT_ROOT } from './content';
import { projectOf, showDrafts, slugOf, type Post } from './posts';

type Node = { type: string; children?: Node[]; [key: string]: any };

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const SITE = import.meta.env.SITE;

const text = (value: string): Node => ({ type: 'text', value });
const strong = (value: string): Node => ({ type: 'strong', children: [text(value)] });
const emphasis = (value: string): Node => ({ type: 'emphasis', children: [text(value)] });
const paragraph = (...children: Node[]): Node => ({ type: 'paragraph', children });
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
const plainText = (n: Node): string => (n.value ?? '') + (n.children ?? []).map(plainText).join('');

function attribute(node: Node, name: string) {
	const a = node.attributes?.find((x: any) => x.type === 'mdxJsxAttribute' && x.name === name);
	return typeof a?.value === 'string' ? a.value : undefined;
}

// The static text a component draws, read from its source: its SVG <desc>, its <p> paragraphs, or a default prop.
function componentSource(project: string, name: string, where: string) {
	const file = path.join(process.cwd(), 'src/components', project, `${name}.astro`);
	if (!fs.existsSync(file)) throw new Error(`${where}: <${name}> has no component in src/components/${project}/`);
	return fs.readFileSync(file, 'utf8');
}
const staticText = (s: string | undefined) => (s && !/[{}]/.test(s) ? squash(s.replace(/<[^>]+>/g, ' ')) : undefined);

// `found` collects what the post holds ('live', 'figures', 'equations'), for the opening note.
function convert(node: Node, project: string, where: string, found: Set<string>): Node[] {
	const name: string | undefined = node.name;
	const children = node.children ?? [];
	if (node.type === 'mdxJsxTextElement') return children;
	// Plain HTML written in an MDX post (lowercase, such as <details>) is not a component: keep its text.
	if (name && /^[a-z]/.test(name)) {
		// A one-line <summary> arrives inside a paragraph of its own.
		const inner = (c: Node) => (c.type === 'paragraph' && c.children?.length === 1 ? c.children[0] : c);
		const isSummary = (c: Node) => inner(c).type.startsWith('mdxJsx') && inner(c).name === 'summary';
		const summary = name === 'details' ? children.find(isSummary) : undefined;
		return [...(summary ? [paragraph(strong(`${squash(plainText(summary))}.`))] : []), ...children.filter((c) => !isSummary(c))];
	}
	if (name === 'Aside') {
		const src = componentSource(project, name, where);
		const kind = attribute(node, 'kind') ?? 'note';
		const fallback = src.match(new RegExp(`${kind}: '([^']+)'`))?.[1] ?? kind;
		return [{ type: 'blockquote', children: [paragraph(strong(`${attribute(node, 'title') ?? fallback}.`)), ...children] }];
	}
	if (name === 'Details') {
		return [paragraph(strong(`Technical: ${attribute(node, 'summary') ?? 'details'}.`)), ...children];
	}
	if (name === 'Circuit') {
		const caption = attribute(node, 'caption');
		found.add('live');
		return [
			paragraph(
				emphasis('Live circuit (runs on the web page):'),
				text(' '),
				strong(`${attribute(node, 'title') ?? 'a circuit'}.`),
				...(caption ? [text(` ${caption}`)] : []),
			),
		];
	}
	// Any other component: a figure or a standing note. Its caption, then what it draws or says.
	const src = componentSource(project, name ?? '', where);
	const caption = attribute(node, 'caption');
	const desc = staticText(src.match(/<desc[^>]*>([\s\S]*?)<\/desc>/)?.[1]);
	const paragraphs = [...src.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => staticText(m[1])).filter(Boolean) as string[];
	const title = src.match(/title = '([^']+)'/)?.[1];
	if (!caption && !desc && !paragraphs.length) throw new Error(`${where}: <${name}> has no caption or text for the Markdown version`);
	if (paragraphs.length && !desc) {
		return [{ type: 'blockquote', children: [paragraph(...(title ? [strong(`${title}.`), text(' ')] : []), text(paragraphs.join(' '))), ...children] }];
	}
	const live = src.includes('<script');
	if (live) found.add('live');
	return [
		paragraph(emphasis(live ? 'Live figure (runs on the web page):' : 'Diagram:'), text(` ${caption ?? ''}`.trimEnd())),
		...(desc ? [paragraph(text(`What it shows: ${desc}`))] : []),
		...children,
	];
}

function transform(tree: Node, project: string, where: string, page: string, found: Set<string>) {
	// What a converted element returns can hold elements of its own, such as a <summary>: convert those too.
	const isElement = (n: Node) => n.type === 'mdxJsxFlowElement' || n.type === 'mdxJsxTextElement';
	const expand = (n: Node): Node[] => (isElement(n) ? convert(n, project, where, found).flatMap(expand) : [n]);
	const walk = (node: Node) => {
		if (!node.children) return;
		const out: Node[] = [];
		for (const child of node.children) {
			if (child.type === 'mdxjsEsm' || child.type === 'mdxFlowExpression' || child.type === 'mdxTextExpression') continue;
			if (child.type === 'mdxJsxFlowElement' || child.type === 'mdxJsxTextElement') {
				for (const n of expand(child)) {
					walk(n);
					out.push(n);
				}
				continue;
			}
			// Site paths and in-page anchors become absolute, so the file works wherever it is read.
			if ((child.type === 'image' || child.type === 'link') && typeof child.url === 'string') {
				if (child.url.startsWith('#')) child.url = `${page}${child.url}`;
				else if (child.url.startsWith('/')) child.url = new URL(child.url, SITE).href;
				// Markdown would escape a bracket in a link as \( or \); percent-encoding reads cleaner and means the same.
				child.url = child.url.replace(/\(/g, '%28').replace(/\)/g, '%29');
			}
			if (child.type === 'image') found.add('figures');
			if (child.type === 'math' || child.type === 'inlineMath') found.add('equations');
			walk(child);
			out.push(child);
		}
		node.children = out;
	};
	walk(tree);
}

export async function postMarkdown(post: Post) {
	const project = projectById(projectOf(post));
	const file = path.resolve(process.cwd(), post.filePath ?? '');
	const where = `${project.id}/${path.basename(file)}`;
	const page = new URL(`${BASE}${project.id}/${slugOf(post)}/`, SITE).href;
	const vfile = new VFile({ path: file, value: post.body ?? '', data: { astro: { frontmatter: post.data } } });

	const found = new Set<string>();
	const processor = unified().use(remarkParse);
	if (file.endsWith('.mdx')) processor.use(remarkMdx);
	processor
		.use(remarkMath)
		.use(remarkGfm)
		.use(remarkRepoPaths, { root: CONTENT_ROOT, base: BASE, showDrafts })
		.use(() => (tree: Node) => transform(tree, project.id, where, page, found))
		.use(remarkStringify, { bullet: '-', emphasis: '*', strong: '*', rule: '-', fences: true });
	const body = String(await processor.process(vfile)).trim();

	const date = post.data.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	// Say only what applies: a post with nothing live has no interactive parts to point to.
	const here = [found.has('figures') && 'figures are links', found.has('equations') && 'equations are TeX'].filter(Boolean).join(' and ');
	const note = found.has('live') ? `The page has the interactive parts${here ? `; here, ${here}` : ''}.` : here ? `Here, ${here}.` : '';
	const header = [
		`# ${post.data.title}`,
		'',
		post.data.description,
		'',
		`*${project.title}, part ${post.data.part}, by ${AUTHOR}, ${date}. This is the plain-text version of ${page}, made for readers that can't run the page, such as AI agents.${note ? ` ${note}` : ''}*`,
		'',
		'---',
		'',
		'',
	].join('\n');
	return `${header}${body}\n`;
}
