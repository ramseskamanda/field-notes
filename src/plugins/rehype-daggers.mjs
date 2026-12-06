// Wraps each dagger (†) in prose in <span class="dagger">, so the marks the posts use for "worked out after the results"
// can be set as one consistent, easy-to-spot sign. The text is unchanged; code is left alone.
const SKIP = new Set(['code', 'pre', 'script', 'style', 'svg']);

export default function rehypeDaggers() {
	const visit = (node) => {
		if (!node.children) return;
		node.children = node.children.flatMap((child) => {
			if (child.type === 'text' && child.value.includes('†')) {
				return child.value.split(/(†)/).filter(Boolean).map((part) =>
					part === '†'
						? { type: 'element', tagName: 'span', properties: { className: ['dagger'] }, children: [{ type: 'text', value: '†' }] }
						: { type: 'text', value: part },
				);
			}
			if (child.type === 'element' && !SKIP.has(child.tagName)) visit(child);
			return [child];
		});
	};
	return (tree) => visit(tree);
}
