// Turns a paragraph holding only an image into a numbered <figure> (wider than the text column), with width and height
// so the page doesn't jump while images load. The media sits on a "plate" the colour of the figures' own background.
// A GIF with an MP4 beside it becomes a <video> with controls (the GIF stays inside as the fallback); a still image links
// to its full-size file. Tables get a scrolling wrapper for narrow screens. A title on the image becomes a caption.
//
// Size: a PNG that records its resolution (matplotlib writes it) is shown at its print size, 96 CSS pixels per inch, so
// chart text comes out the same size in every figure whatever its pixel count. Wide figures are still capped by the column.
import fs from 'node:fs';
import path from 'node:path';

const isBlank = (n) => n.type === 'text' && !n.value.trim();

// [width, height, dots per inch or null]
function measure(file) {
	const b = fs.readFileSync(file);
	if (b.subarray(1, 4).toString() === 'PNG') {
		let dpi = null;
		for (let i = 8; i + 8 <= b.length; ) {
			const len = b.readUInt32BE(i);
			const type = b.subarray(i + 4, i + 8).toString();
			if (type === 'pHYs' && b[i + 16] === 1) dpi = b.readUInt32BE(i + 8) * 0.0254; // unit 1: pixels per metre
			if (type === 'pHYs' || type === 'IDAT') break;
			i += 12 + len;
		}
		return [b.readUInt32BE(16), b.readUInt32BE(20), dpi];
	}
	if (b.subarray(0, 3).toString() === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8), null];
	return null;
}

export default function rehypeFigures({ repo }) {
	const prepare = (img) => {
		const p = img.properties;
		p.loading = 'lazy';
		p.decoding = 'async';
		if (p.dataRepoPath) {
			const size = measure(path.join(repo, p.dataRepoPath));
			if (size) {
				const [w, h, dpi] = size;
				// Only scale down: a figure drawn at screen resolution or lower keeps its pixel size.
				const scale = dpi && dpi > 96 ? 96 / dpi : 1;
				[p.width, p.height] = [Math.round(w * scale), Math.round(h * scale)];
			}
		}
		const video = p.dataVideo;
		delete p.dataRepoPath;
		delete p.dataVideo;
		return video;
	};

	let count = 0;
	const figure = (img) => {
		const video = prepare(img);
		const { alt = '', title, width, height } = img.properties;
		const media = video
			? {
					type: 'element',
					tagName: 'video',
					properties: { controls: true, muted: true, loop: true, autoPlay: true, playsInline: true, preload: 'metadata', width, height, ariaLabel: alt },
					children: [{ type: 'element', tagName: 'source', properties: { src: video, type: 'video/mp4' }, children: [] }, img],
				}
			: { type: 'element', tagName: 'a', properties: { href: img.properties.src, className: ['figure-link'], title: 'Open the full-size image' }, children: [img] };
		const plate = { type: 'element', tagName: 'div', properties: { className: ['figure-plate'] }, children: [media] };
		const children = [plate];
		if (title) {
			delete img.properties.title;
			children.push({ type: 'element', tagName: 'figcaption', properties: {}, children: [{ type: 'text', value: String(title) }] });
		}
		// The number is drawn by CSS from data-fig, so it is presentation only and never part of the post's text.
		count += 1;
		return { type: 'element', tagName: 'figure', properties: { className: video ? ['figure', 'figure-video'] : ['figure'], dataFig: count }, children };
	};

	const visit = (node) => {
		if (!node.children) return;
		node.children = node.children.map((child) => {
			if (child.type === 'element' && child.tagName === 'p') {
				const real = child.children.filter((c) => !isBlank(c));
				if (real.length === 1 && real[0].type === 'element' && real[0].tagName === 'img') return figure(real[0]);
			}
			if (child.type === 'element' && child.tagName === 'table') {
				return { type: 'element', tagName: 'div', properties: { className: ['table-wrap'] }, children: [child] };
			}
			if (child.type === 'element' && child.tagName === 'img') prepare(child);
			visit(child);
			return child;
		});
	};

	return (tree) => {
		count = 0;
		visit(tree);
	};
}
