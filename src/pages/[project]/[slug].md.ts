// /<project>/<post>.md: the post as plain Markdown (src/lib/post-markdown.ts), beside its page /<project>/<post>/.
import type { APIRoute, GetStaticPaths } from 'astro';
import { postMarkdown } from '../../lib/post-markdown';
import { getPosts, projectOf, slugOf, type Post } from '../../lib/posts';

export const getStaticPaths = (async () =>
	(await getPosts()).map((post) => ({ params: { project: projectOf(post), slug: slugOf(post) }, props: { post } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
	new Response(await postMarkdown((props as { post: Post }).post), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
