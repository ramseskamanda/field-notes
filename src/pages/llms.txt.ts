// /llms.txt (llmstxt.org): what the site is, and every post's plain-Markdown version, for AI agents.
// GitHub Pages serves this site under /field-notes/, so it sits there rather than at the domain's root.
import type { APIRoute } from 'astro';
import { AUTHOR, SITE_DESCRIPTION } from '../consts';
import { getPosts, projectOf, slugOf } from '../lib/posts';
import { PROJECTS } from '../projects';

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const abs = (p: string) => new URL(`${BASE}${p}`, import.meta.env.SITE).href;

export const GET: APIRoute = async () => {
	const posts = await getPosts();
	const lines = [
		`# ${AUTHOR}: field notes`,
		'',
		`> ${SITE_DESCRIPTION}`,
		'',
		'Each post below has a plain-Markdown version, linked here: the same text, with equations as TeX and figures as links. The web pages add the interactive parts, such as live circuits, which need a browser.',
		'',
	];
	for (const project of PROJECTS) {
		const mine = posts.filter((p) => projectOf(p) === project.id).sort((a, b) => a.data.part - b.data.part);
		if (!mine.length) continue;
		lines.push(`## ${project.title}`, '', `Project page: ${abs(`${project.id}/`)}`, '');
		if (project.complete) lines.push('The series is complete; its parts are listed in reading order.', '');
		for (const p of mine) lines.push(`- [${p.data.title}](${abs(`${project.id}/${slugOf(p)}.md`)}): ${p.data.description}`);
		lines.push('');
	}
	return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
