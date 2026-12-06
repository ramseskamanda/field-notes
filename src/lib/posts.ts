import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

// Drafts are never in projects/; they only show in a preview built from .drafts/ (bun run drafts).
export const showDrafts = process.env.CONTENT_ROOT === '.drafts';

export const projectOf = (post: Post) => post.id.split('/')[0];
export const slugOf = (post: Post) => post.id.split('/').slice(1).join('/');

/** Newest first; one project's posts when a project id is given. */
export async function getPosts(project?: string) {
	const posts = await getCollection('posts', (p) => (showDrafts || !p.data.draft) && (!project || projectOf(p) === project));
	return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || b.data.part - a.data.part);
}

export function readingMinutes(body: string | undefined) {
	const words = (body ?? '').replace(/<[^>]+>|!\[[^\]]*\]\([^)]*\)|```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean);
	return Math.max(1, Math.round(words.length / 230));
}
