// "00-does-a-system-one-model-know-connect-four.md" -> "does-a-system-one-model-know-connect-four"
export const postId = (file: string) => file.replace(/\.mdx?$/, '').replace(/^\d+-/, '');
