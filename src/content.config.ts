import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CONTENT_ROOT } from './lib/content';
import { postId } from './lib/post-id';

// "system-zero/posts/00-some-title.md" gets the id "system-zero/some-title" and the page /system-zero/some-title/.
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
		downloads: z.array(z.string()).default([]),
	}),
});

export const collections = { posts };
