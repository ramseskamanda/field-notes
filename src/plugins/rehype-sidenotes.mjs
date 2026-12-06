// Copies each footnote into a margin note beside its reference; the list at the end stays for narrow screens.
const isEl = (n, tag) => n?.type === 'element' && (!tag || n.tagName === tag);
const NO_NOTE = new Set(['table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'summary', 'figure', 'pre', 'code']);

const clone = (n) => structuredClone(n);

// A footnote's content as inline spans: paragraphs become block spans, back-references go.
function inline(children) {
	const out = [];
	for (const c of children) {
		if (isEl(c, 'a') && 'dataFootnoteBackref' in c.properties) continue;
		if (isEl(c, 'p')) {
			out.push({ type: 'element', tagName: 'span', properties: { className: ['sidenote-p'] }, children: inline(c.children) });
		} else if (isEl(c)) {
			out.push({ ...c, children: inline(c.children ?? []) });
		} else if (c.type === 'text' && !c.value.trim() && out.length === 0) {
			continue;
		} else {
			out.push(c);
		}
	}
	return out;
}

export default function rehypeSidenotes() {
	return (tree) => {
		const section = tree.children.find((c) => isEl(c, 'section') && 'dataFootnotes' in c.properties);
		if (!section) return;
		const items = new Map();
		for (const li of section.children.find((c) => isEl(c, 'ol'))?.children ?? []) {
			if (isEl(li, 'li')) items.set(String(li.properties.id), li);
		}

		const visit = (node) => {
			if (!node.children) return;
			const out = [];
			for (const child of node.children) {
				out.push(child);
				if (child === section) continue;
				if (isEl(child, 'sup')) {
					const ref = child.children.find((c) => isEl(c, 'a') && 'dataFootnoteRef' in c.properties);
					const li = ref && items.get(String(ref.properties.href).replace(/^#/, ''));
					if (!li) continue;
					const num = ref.children.map((c) => c.value ?? '').join('');
					out.push({
						type: 'element',
						tagName: 'span',
						properties: { className: ['sidenote'], role: 'note' },
						children: [
							{ type: 'element', tagName: 'span', properties: { className: ['sidenote-num'] }, children: [{ type: 'text', value: num }] },
							...inline(clone(li).children),
						],
					});
					li.properties.className = [...(li.properties.className ?? []), 'has-sidenote'];
				} else if (isEl(child) && !NO_NOTE.has(child.tagName)) {
					visit(child);
				}
			}
			node.children = out;
		};
		visit(tree);
	};
}
