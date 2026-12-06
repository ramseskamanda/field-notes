// Joins a number to its unit with a no-break space ("5 V", "50 µA", "100 ms"), so a line never ends on the number and
// starts the next with the unit. The text is otherwise unchanged; code and typeset maths are left alone.
const SKIP = new Set(['code', 'pre', 'script', 'style', 'svg']);
const UNIT = String.raw`(?:[pnµumkMG]?(?:V|A|F|Hz|s|Ω|W|m)|ohms?|°C)`;
const PATTERN = new RegExp(String.raw`(\d) (?=${UNIT}(?![\p{L}\p{N}]))`, 'gu');

const isMaths = (node) => [node.properties?.className ?? []].flat().some((c) => String(c).startsWith('katex'));

export default function rehypeUnits() {
	const visit = (node) => {
		for (const child of node.children ?? []) {
			if (child.type === 'text') child.value = child.value.replace(PATTERN, '$1 ');
			else if (child.type === 'element' && !SKIP.has(child.tagName) && !isMaths(child)) visit(child);
		}
	};
	return (tree) => visit(tree);
}
