import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

export const showDrafts = process.env.CONTENT_ROOT === '.drafts';

export const projectOf = (post: Post) => post.id.split('/')[0];
export const slugOf = (post: Post) => post.id.split('/').slice(1).join('/');

const byDate = (a: Post, b: Post) => b.data.date.getTime() - a.data.date.getTime() || b.data.part - a.data.part;

/** Within one series: by part, highest first, so a part 0 written after part 5 still sits next to part 1. */
export const byPart = (a: Post, b: Post) => b.data.part - a.data.part || b.data.date.getTime() - a.data.date.getTime();

/** One series' posts by part; all posts (no project given) newest first. */
export async function getPosts(project?: string) {
	const posts = await getCollection('posts', (p) => (showDrafts || !p.data.draft) && (!project || projectOf(p) === project));
	return posts.sort(project ? byPart : byDate);
}

export function readingMinutes(body: string | undefined) {
	const words = (body ?? '').replace(/<[^>]+>|!\[[^\]]*\]\([^)]*\)|```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean);
	return Math.max(1, Math.round(words.length / 230));
}
