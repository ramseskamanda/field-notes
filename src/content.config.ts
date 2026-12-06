import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CONTENT_ROOT } from './lib/content';
import { postId } from './lib/post-id';

// Every project's posts, read from its copy under projects/ (or .drafts/ for a preview). They are Markdown or MDX, as
// written in the research repository. "system-zero/posts/00-does-a-system-one-model-know-connect-four.md" gets the id
// "system-zero/does-a-system-one-model-know-connect-four" and the page /system-zero/does-a-system-one-model-know-connect-four/.
const posts = defineCollection({
	loader: glob({
		base: CONTENT_ROOT,
		pattern: '*/posts/*.{md,mdx}',
		generateId: ({ entry }) => `${entry.split('/')[0]}/${postId(entry.split('/').pop()!)}`,
	}),
	schema: z.object({
		title: z.string(),
		description: z.string(),
		date: z.coerce.date(),
		part: z.number().int().nonnegative(),
		draft: z.boolean().default(false),
		/** Files from the repository that go out with the post, listed under it as downloads. */
		downloads: z.array(z.string()).default([]),
	}),
});

export const collections = { posts };
