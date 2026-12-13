// Part 6's transistor-level schematics: the axon-hillock, the DPI neuron and Pavlov's weight circuit, drawn as tiles
// joined by named nets (wires with the same name are the same wire), as Part 0's LifSchematic. Original artwork.
//
// Everything a reader sees comes from the data below: each transistor's type, W/L and place, each capacitor, each bias
// voltage, and every wire as a polyline. sim/check_schematic_06.py reads the same data (scripts/dump-chip-schematics.ts
// prints it as JSON) and checks it against the netlists in circuits/06-analog/: every part's type and size, every bias
// voltage, and every connection, by tracing the drawn wires (a wire's end on another wire, or on a terminal, joins
// them; wires that only cross don't). Bulks are drawn only where they differ from the default (n-type to ground,
// p-type to V_dd): there the body lead is tied to the source, as in the weight's isolated pairs.

export type Pt = [number, number];
export type Anchor = 'start' | 'middle' | 'end';

export interface Fet {
	kind: 'fet';
	name: string; // the netlist's name without its X (XML1 is ML1)
	type: 'n' | 'p';
	w: number; // um
	l: number; // um
	x: number;
	y: number;
	flip?: boolean; // gate on the right, drain and source leads on the left
	diode?: boolean; // gate tied to drain (the wire is drawn by drawFet)
	tied?: boolean; // bulk tied to source (an isolated p-well)
	label?: { dx?: number; dy?: number; anchor?: Anchor };
}
export interface Cap {
	kind: 'cap';
	name: string; // the netlist's name without its X (Xcm is cm)
	x: number;
	y: number;
	dir?: 'v' | 'h';
	show: string; // printed name, e.g. C_mem
	pf: string; // printed value, e.g. '5.0 pF'
	label?: { dx?: number; dy?: number; anchor?: Anchor };
}
export interface Isrc {
	kind: 'isrc';
	name: string; // the netlist's name (Iin)
	x: number;
	y: number;
	show: string;
	label?: { dx?: number; dy?: number; anchor?: Anchor };
}
export type Part = Fet | Cap | Isrc;

/** A named point: its net is `net`; drawn as a supply, a ground, a net flag, a bias label or nothing. */
export interface Named {
	net: string;
	x: number;
	y: number;
	as: 'vdd' | 'gnd' | 'left' | 'right' | 'up' | 'down' | 'bias';
	bias?: { sym: string; sub?: string; val?: string; anchor?: Anchor; dx?: number; dy?: number; two?: boolean };
}
export interface Note {
	x: number;
	y: number;
	t: string;
	a?: Anchor;
	cls?: 'note' | 'node';
}
export interface Tile {
	n: number;
	title: string;
	job: string;
	w: number;
	h: number;
	/** Crop this much off the top of the drawing (the viewBox starts at y = top). */
	top?: number;
	parts: Part[];
	nets: Named[];
	wires: Pt[][];
	notes?: Note[];
}
export interface Schematic {
	id: string;
	deck: string; // circuits/06-analog/<deck>
	heading: string;
	tiles: Tile[];
	/** Bias voltages printed on the schematic: net -> the value shown, checked against the deck's .param. */
	biases: Record<string, number>;
}

// ---------------------------------------------------------------- geometry
/** A part's terminals, by the netlist's pin names: d g s for a transistor, p n for a capacitor or a current source
 * (p is the netlist's first node; a current source drives current from p through itself to n). */
export function terminals(p: Part): Record<string, Pt> {
	if (p.kind === 'fet') {
		const s = p.flip ? -1 : 1;
		const up: Pt = [p.x + 16 * s, p.y - 26];
		const lo: Pt = [p.x + 16 * s, p.y + 26];
		const g: Pt = [p.x - 20 * s, p.y];
		return p.type === 'n' ? { d: up, g, s: lo } : { s: up, g, d: lo };
	}
	if (p.kind === 'cap') {
		return p.dir === 'h' ? { p: [p.x - 20, p.y], n: [p.x + 20, p.y] } : { p: [p.x, p.y - 20], n: [p.x, p.y + 20] };
	}
	return { p: [p.x, p.y - 24], n: [p.x, p.y + 24] };
}

/** The wire a diode-connected transistor draws from its gate to its drain. */
export function diodeWire(f: Fet): Pt[] {
	const s = f.flip ? -1 : 1;
	const t = terminals(f);
	const dy = f.type === 'n' ? -32 : 32;
	return [t.g, [f.x - 20 * s, f.y + dy], [f.x + 16 * s, f.y + dy], t.d];
}

export function allWires(t: Tile): Pt[][] {
	return [...t.wires, ...t.parts.filter((p): p is Fet => p.kind === 'fet' && !!p.diode).map(diodeWire)];
}

const onSeg = (p: Pt, a: Pt, b: Pt) =>
	(a[0] === b[0] && p[0] === a[0] && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1])) ||
	(a[1] === b[1] && p[1] === a[1] && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]));
const same = (a: Pt, b: Pt) => a[0] === b[0] && a[1] === b[1];

/** Junction dots: where three or more wire arms (or terminal leads) meet. */
export function junctions(t: Tile): Pt[] {
	const ws = allWires(t);
	const cands = new Map<string, Pt>();
	for (const w of ws) for (const p of w) cands.set(`${p[0]},${p[1]}`, p);
	const terms = t.parts.flatMap((p) => Object.values(terminals(p)));
	const out: Pt[] = [];
	for (const p of cands.values()) {
		let arms = 0;
		for (const w of ws)
			for (let i = 0; i + 1 < w.length; i++) {
				const a = w[i];
				const b = w[i + 1];
				if (same(p, a) || same(p, b)) arms += 1;
				else if (onSeg(p, a, b)) arms += 2;
			}
		arms += terms.filter((q) => same(p, q)).length;
		if (arms >= 3) out.push(p);
	}
	return out;
}

// ---------------------------------------------------------------- drawing
export interface Drawn {
	part: string;
	thick: string;
	text: { x: number; y: number; t: string; a: Anchor; cls: string; sub?: string; after?: string }[];
}

const fmt = (v: number) => (Number.isInteger(v) ? `${v}` : `${v}`);
export const size = (f: Fet) => `${fmt(f.w)}/${fmt(f.l)}`;

export function drawPart(p: Part): Drawn {
	const text: Drawn['text'] = [];
	if (p.kind === 'fet') {
		const s = p.flip ? -1 : 1;
		const { x, y } = p;
		let part =
			`M${x - 6 * s},${y - 11}V${y + 11}M${x - 6 * s},${y}H${x - 20 * s}` +
			`M${x},${y - 9}H${x + 16 * s}V${y - 26}M${x},${y + 9}H${x + 16 * s}V${y + 26}`;
		if (p.tied) part += p.type === 'n' ? `M${x},${y}H${x + 16 * s}V${y + 9}` : `M${x},${y}H${x + 16 * s}V${y - 9}`;
		part +=
			p.type === 'n'
				? `M${x + 7 * s},${y + 5}L${x + 12 * s},${y + 9}L${x + 7 * s},${y + 13}`
				: `M${x + 10 * s},${y - 13}L${x + 5 * s},${y - 9}L${x + 10 * s},${y - 5}`;
		const lx = x + (16 + 6) * s + (p.label?.dx ?? 0);
		const ly = y + (p.label?.dy ?? 0);
		const a: Anchor = p.label?.anchor ?? (p.flip ? 'end' : 'start');
		text.push({ x: lx, y: ly - 3, t: p.name, a, cls: 'name' }, { x: lx, y: ly + 13, t: size(p), a, cls: 'val' });
		return { part, thick: `M${x},${y - 13}V${y + 13}`, text };
	}
	if (p.kind === 'cap') {
		const { x, y } = p;
		const part =
			p.dir === 'h'
				? `M${x - 20},${y}H${x - 4}M${x - 4},${y - 13}V${y + 13}M${x + 4},${y - 13}V${y + 13}M${x + 4},${y}H${x + 20}`
				: `M${x},${y - 20}V${y - 4}M${x - 13},${y - 4}H${x + 13}M${x - 13},${y + 4}H${x + 13}M${x},${y + 4}V${y + 20}`;
		const lx = x + (p.dir === 'h' ? 0 : 20) + (p.label?.dx ?? 0);
		const ly = y + (p.dir === 'h' ? -20 : 0) + (p.label?.dy ?? 0);
		const a: Anchor = p.label?.anchor ?? (p.dir === 'h' ? 'middle' : 'start');
		const [sym, sub] = p.show.split('_');
		text.push({ x: lx, y: ly - 4, t: sym, sub, a, cls: 'name' }, { x: lx, y: ly + 17, t: p.pf, a, cls: 'val' });
		return { part, thick: '', text };
	}
	const { x, y } = p;
	const part = `M${x},${y - 24}V${y - 12}M${x},${y + 12}V${y + 24}M${x - 0.01},${y - 12}a12,12 0 1,0 0.02,0Z` + `M${x},${y - 7}V${y + 7}M${x - 4},${y + 2}L${x},${y + 7}L${x + 4},${y + 2}`;
	const lx = x + 18 + (p.label?.dx ?? 0);
	const ly = y + (p.label?.dy ?? 0);
	const [sym, sub] = p.show.split('_');
	text.push({ x: lx, y: ly + 4, t: sym, sub, a: p.label?.anchor ?? 'start', cls: 'name' });
	return { part, thick: '', text };
}

export function drawNamed(n: Named): { d: string; cls: string; texts: Drawn['text'] } {
	const { x, y } = n;
	if (n.as === 'vdd') return { d: `M${x - 10},${y - 6}H${x + 10}M${x},${y - 6}V${y}`, cls: 'wire', texts: [{ x, y: y - 11, t: 'V', sub: 'dd', a: 'middle', cls: 'rail' }] };
	if (n.as === 'gnd') return { d: `M${x},${y}V${y + 7}M${x - 11},${y + 7}H${x + 11}M${x - 7},${y + 11}H${x + 7}M${x - 3},${y + 15}H${x + 3}`, cls: 'wire', texts: [] };
	if (n.as === 'bias') {
		const b = n.bias!;
		const a = b.anchor ?? 'end';
		const tx = x + (b.dx ?? (a === 'end' ? (b.two ? -9 : -6) : a === 'start' ? (b.two ? 9 : 6) : 0));
		const ty = y + (b.dy ?? (b.two ? -6 : 4));
		const texts: Drawn['text'] = b.two
			? [
					{ x: tx, y: ty, t: b.sym, sub: b.sub, a, cls: 'bias' },
					{ x: tx, y: ty + 19, t: b.val ?? '', a, cls: 'bias' },
				]
			: [{ x: tx, y: ty, t: b.sym, sub: b.sub, after: b.val ? ` ${b.val}` : '', a, cls: 'bias' }];
		return { d: `M${x - 0.01},${y - 2.5}a2.5,2.5 0 1,0 0.02,0Z`, cls: 'pin-dot', texts };
	}
	const w = 12 + n.net.length * 8;
	const d =
		n.as === 'right'
			? `M${x},${y}l8,-9h${w}v18h${-w}Z`
			: n.as === 'left'
				? `M${x},${y}l-8,-9h${-w}v18h${w}Z`
				: n.as === 'up'
					? `M${x},${y}l-9,-8h${9 - w / 2}v-18h${w}v18h${9 - w / 2}Z`
					: `M${x},${y}l-9,8h${9 - w / 2}v18h${w}v-18h${9 - w / 2}Z`;
	const tx = n.as === 'right' ? x + 8 + w / 2 : n.as === 'left' ? x - 8 - w / 2 : x;
	const ty = n.as === 'up' ? y - 13 : n.as === 'down' ? y + 21 : y + 4;
	return { d, cls: 'flag', texts: [{ x: tx, y: ty, t: n.net, a: 'middle', cls: 'flag' }] };
}

// ---------------------------------------------------------------- the circuits
const vdd = (x: number, y: number): Named => ({ net: 'vdd', x, y, as: 'vdd' });
const gnd = (x: number, y: number): Named => ({ net: '0', x, y, as: 'gnd' });
const bias = (net: string, x: number, y: number, sym: string, sub: string, val?: string, anchor: Anchor = 'end', two = false): Named => ({
	net,
	x,
	y,
	as: 'bias',
	bias: { sym, sub, val, anchor, two },
});
const flag = (net: string, x: number, y: number, as: Named['as']): Named => ({ net, x, y, as });

/** One inverter starved on its p side: XS (gate V_sb) above XBP above XBN, gates joined; x is the column's gate x. */
function starved(x: number, s: string, bp: string, bn: string, sizes: { s: [number, number]; p: [number, number]; n: [number, number] }) {
	const parts: Part[] = [
		{ kind: 'fet', name: s, type: 'p', w: sizes.s[0], l: sizes.s[1], x, y: 70 },
		{ kind: 'fet', name: bp, type: 'p', w: sizes.p[0], l: sizes.p[1], x, y: 135 },
		{ kind: 'fet', name: bn, type: 'n', w: sizes.n[0], l: sizes.n[1], x, y: 205 },
	];
	const wires: Pt[][] = [
		[[x + 16, 96], [x + 16, 109]], // sb: the starve transistor's drain to the inverter's p-type source
		[[x - 20, 135], [x - 20, 205]], // the gates
		[[x + 16, 161], [x + 16, 179]], // the output
		[[x - 20, 70], [x - 40, 70]], // V_sb
	];
	const nets: Named[] = [vdd(x + 16, 44), gnd(x + 16, 231), bias('vsb', x - 40, 70, 'V', 'sb')];
	return { parts, wires, nets };
}

function buffers(n: number, title: string, job: string, inNet: string, mid: string, outNet: string, names: string[][], sizes: { s: [number, number]; p: [number, number]; n: [number, number] }[]): Tile {
	const a = starved(110, names[0][0], names[0][1], names[0][2], sizes[0]);
	const b = starved(260, names[1][0], names[1][1], names[1][2], sizes[1]);
	return {
		n,
		title,
		job,
		w: 360,
		h: 300,
		parts: [...a.parts, ...b.parts],
		nets: [...a.nets, ...b.nets, flag(inNet, 56, 170, 'left'), flag(outNet, 300, 170, 'right')],
		wires: [...a.wires, ...b.wires, [[90, 170], [56, 170]], [[126, 170], [240, 170]], [[276, 170], [300, 170]]],
		notes: [
			{ x: 183, y: 164, t: mid, a: 'middle', cls: 'node' },
			{ x: 30, y: 274, t: `${names[0][0]}, ${names[1][0]}: gate at V_sb = 1.06756 V, so`, a: 'start', cls: 'note' },
			{ x: 30, y: 290, t: 'each inverter draws at most 1 nA', a: 'start', cls: 'note' },
		],
	};
}

export const AXON_HILLOCK: Schematic = {
	id: 'axon-hillock',
	deck: 'axon_hillock.cir',
	heading: "Mead's axon-hillock · six transistors, two capacitors",
	biases: { vpw: 0.35 },
	tiles: [
		{
			n: 1,
			title: 'Membrane and amplifier',
			job: 'fill, then switch',
			w: 360,
			h: 300,
			parts: [
				{ kind: 'isrc', name: 'Iin', x: 70, y: 90, show: 'I_in', label: { dx: 0 } },
				{ kind: 'cap', name: 'cm', x: 110, y: 186, show: 'C_mem', pf: '2.0 pF', label: { dx: -40, anchor: 'end' } },
				{ kind: 'fet', name: 'P1', type: 'p', w: 2, l: 2, x: 190, y: 90 },
				{ kind: 'fet', name: 'N1', type: 'n', w: 1, l: 2, x: 190, y: 180 },
				{ kind: 'fet', name: 'P2', type: 'p', w: 2, l: 2, x: 280, y: 90 },
				{ kind: 'fet', name: 'N2', type: 'n', w: 1, l: 2, x: 280, y: 180 },
				{ kind: 'cap', name: 'cf', x: 210, y: 252, dir: 'h', show: 'C_fb', pf: '0.50 pF', label: { dy: 44 } },
			],
			nets: [vdd(70, 40), vdd(206, 40), vdd(296, 40), gnd(110, 206), gnd(206, 206), gnd(296, 206), flag('vm', 40, 104, 'up'), flag('vout', 332, 60, 'up')],
			wires: [
				[[70, 40], [70, 66]],
				[[70, 114], [70, 135], [170, 135]], // vm
				[[110, 135], [110, 166]],
				[[206, 40], [206, 64]],
				[[296, 40], [296, 64]],
				[[170, 90], [170, 180]], // inverter 1's gates
				[[206, 116], [206, 154]], // a
				[[206, 135], [260, 135]],
				[[260, 90], [260, 180]], // inverter 2's gates
				[[296, 116], [296, 154]], // vout
				[[296, 135], [332, 135], [332, 252], [230, 252]],
				[[332, 135], [332, 60]],
				[[190, 252], [40, 252], [40, 135], [70, 135]],
				[[40, 135], [40, 104]],
			],
			notes: [{ x: 233, y: 129, t: 'a', a: 'middle', cls: 'node' }],
		},
		{
			n: 2,
			title: 'Reset',
			job: 'empty while the output is high',
			w: 360,
			h: 290,
			parts: [
				{ kind: 'fet', name: 'R1', type: 'n', w: 1, l: 2, x: 190, y: 110 },
				{ kind: 'fet', name: 'R2', type: 'n', w: 2, l: 4, x: 190, y: 190 },
			],
			nets: [flag('vm', 206, 60, 'up'), flag('vout', 120, 110, 'left'), bias('vpw', 120, 190, 'V', 'pw', '0.35 V'), gnd(206, 216)],
			wires: [
				[[206, 84], [206, 60]],
				[[170, 110], [120, 110]],
				[[206, 136], [206, 164]],
				[[170, 190], [120, 190]],
			],
			notes: [
				{ x: 218, y: 154, t: 'r', a: 'start', cls: 'node' },
				{ x: 34, y: 254, t: 'R2 sets the reset current; R1 lets it', a: 'start', cls: 'note' },
				{ x: 34, y: 270, t: 'flow only while the output is high.', a: 'start', cls: 'note' },
			],
		},
	],
};

export const DPI_NEURON: Schematic = {
	id: 'dpi-neuron',
	deck: 'dpi_neuron.cir',
	heading: 'The DPI neuron · 26 transistors, two capacitors',
	biases: { vthr: 0.751, vlk: 1.3009, vref: 1.21436, vsb: 1.06756 },
	tiles: [
		{
			n: 1,
			title: 'The DPI',
			job: 'fill and leak',
			w: 360,
			h: 290,
			parts: [
				{ kind: 'fet', name: 'ML1', type: 'n', w: 2, l: 4, x: 150, y: 170 },
				{ kind: 'fet', name: 'ML2', type: 'n', w: 2, l: 4, x: 282, y: 170, flip: true, diode: true },
				{ kind: 'fet', name: 'ML3', type: 'p', w: 1, l: 4, x: 250, y: 80 },
				{ kind: 'isrc', name: 'Iin', x: 216, y: 238, show: 'I_in' },
				{ kind: 'cap', name: 'cm', x: 330, y: 190, show: 'C_mem', pf: '5.0 pF', label: { dx: -20, dy: 58, anchor: 'middle' } },
			],
			nets: [
				vdd(166, 120),
				vdd(266, 54),
				gnd(216, 262),
				gnd(330, 210),
				bias('vthr', 100, 170, 'V', 'thr', '0.751 V'),
				bias('vlk', 200, 80, 'V', 'lk', '1.3009 V'),
				flag('vmem', 330, 100, 'up'),
			],
			wires: [
				[[166, 144], [166, 120]],
				[[130, 170], [100, 170]],
				[[230, 80], [200, 80]],
				[[266, 106], [266, 138]],
				[[166, 196], [166, 214], [266, 214], [266, 196]], // vs
				[[266, 122], [330, 122], [330, 170]],
				[[330, 122], [330, 100]],
			],
			notes: [{ x: 200, y: 228, t: 'vs', a: 'end', cls: 'node' }],
		},
		{
			n: 2,
			title: 'Spike generator',
			job: 'switch, then push',
			w: 360,
			h: 300,
			parts: [
				{ kind: 'fet', name: 'MA4', type: 'p', w: 2, l: 2, x: 140, y: 60, diode: true },
				{ kind: 'fet', name: 'MA3', type: 'p', w: 2, l: 2, x: 140, y: 124 },
				{ kind: 'fet', name: 'MA2', type: 'n', w: 1, l: 2, x: 140, y: 190 },
				{ kind: 'fet', name: 'MA1', type: 'n', w: 1, l: 2, x: 140, y: 254, diode: true },
				{ kind: 'fet', name: 'MA6', type: 'n', w: 1, l: 2, x: 290, y: 120 },
				{ kind: 'fet', name: 'MA5', type: 'n', w: 1, l: 2, x: 290, y: 200 },
			],
			nets: [vdd(156, 34), gnd(156, 280), gnd(306, 226), flag('vmem', 70, 157, 'left'), flag('req', 186, 157, 'right'), flag('vmem', 306, 70, 'up'), flag('spk', 254, 120, 'left')],
			wires: [
				[[156, 92], [156, 98]], // a3
				[[120, 124], [120, 190]], // the inverter's gates
				[[120, 157], [70, 157]],
				[[156, 150], [156, 164]], // req
				[[156, 157], [186, 157]],
				[[156, 216], [156, 222]], // a1
				[[270, 200], [230, 200], [230, 222], [156, 222]],
				[[306, 94], [306, 70]],
				[[270, 120], [254, 120]],
				[[306, 146], [306, 174]], // a5
			],
			notes: [
				{ x: 318, y: 164, t: 'a5', a: 'start', cls: 'node' },
				{ x: 222, y: 262, t: 'MA5–MA6: feedback,', a: 'start', cls: 'note' },
				{ x: 222, y: 278, t: 'on only while spk', a: 'start', cls: 'note' },
				{ x: 222, y: 294, t: 'is high', a: 'start', cls: 'note' },
			],
		},
		buffers(3, 'Spike buffer', 'a full-swing spike, starved', 'req', 'spkb', 'spk', [['S1', 'B1P', 'B1N'], ['S2', 'B2P', 'B2N']], [
			{ s: [2, 2], p: [0.42, 2], n: [0.42, 1] },
			{ s: [2, 2], p: [2, 2], n: [1, 1] },
		]),
		{
			n: 4,
			title: 'Reset and refractory',
			job: 'hold, then let go',
			w: 360,
			h: 300,
			parts: [
				{ kind: 'fet', name: 'MR5', type: 'p', w: 1, l: 4, x: 140, y: 60 },
				{ kind: 'fet', name: 'MR4', type: 'p', w: 2, l: 2, x: 140, y: 124 },
				{ kind: 'fet', name: 'MR3', type: 'n', w: 1, l: 2, x: 140, y: 190 },
				{ kind: 'fet', name: 'MR1', type: 'n', w: 1, l: 2, x: 140, y: 254 },
				{ kind: 'cap', name: 'cr', x: 230, y: 200, show: 'C_R', pf: '0.50 pF' },
				{ kind: 'fet', name: 'MR6', type: 'p', w: 1, l: 4, x: 300, y: 64 },
			],
			nets: [
				vdd(156, 34),
				gnd(156, 280),
				gnd(230, 220),
				vdd(316, 38),
				bias('vref', 96, 60, 'V', 'ref', '1.21436 V'),
				bias('ack', 96, 254, 'V', 'dd'),
				flag('spk', 70, 157, 'left'),
				flag('vr', 230, 120, 'up'),
				flag('rst', 262, 64, 'left'),
				flag('vmem', 316, 110, 'down'),
			],
			wires: [
				[[120, 60], [96, 60]],
				[[156, 86], [156, 98]], // r4
				[[120, 124], [120, 190]],
				[[120, 157], [70, 157]],
				[[156, 150], [156, 164]], // vr
				[[156, 157], [230, 157], [230, 180]],
				[[230, 157], [230, 120]],
				[[156, 216], [156, 228]], // r1
				[[120, 254], [96, 254]],
				[[280, 64], [262, 64]],
				[[316, 90], [316, 110]],
			],
		},
		buffers(5, 'Reset buffer', 'hold until vr is up, starved', 'vr', 'vrb', 'rst', [['S3', 'B3P', 'B3N'], ['S4', 'B4P', 'B4N']], [
			{ s: [2, 2], p: [2, 2], n: [1, 1] },
			{ s: [2, 2], p: [2, 2], n: [1, 1] },
		]),
	],
};


export const WEIGHT: Schematic = {
	id: 'weight',
	deck: 'pavlov_neuron.cir',
	heading: "Pavlov's neuron · the food synapse and the learning weight, 24 transistors",
	biases: { vbf: 0.423099, vthrw: 1.33, vblam: 0.437621, vlkw: 1.32645, vlke: 1.32778, vref2: 0.773536, vbt: 0.589053 },
	tiles: [
		{
			n: 1,
			title: 'Food',
			job: 'always strong; and food, inverted',
			w: 380,
			h: 290,
			parts: [
				{ kind: 'fet', name: 'F1', type: 'n', w: 1, l: 2, x: 130, y: 110 },
				{ kind: 'fet', name: 'F2', type: 'n', w: 2, l: 4, x: 130, y: 190 },
				{ kind: 'fet', name: 'FIP', type: 'p', w: 2, l: 2, x: 290, y: 100 },
				{ kind: 'fet', name: 'FIN', type: 'n', w: 1, l: 1, x: 290, y: 180 },
			],
			nets: [
				flag('vs', 146, 60, 'up'),
				flag('food', 92, 110, 'left'),
				bias('vbf', 92, 190, 'V', 'bf', '0.423099 V', 'end', true),
				gnd(146, 216),
				vdd(306, 74),
				gnd(306, 206),
				flag('food', 248, 140, 'left'),
				flag('foodb', 346, 60, 'up'),
			],
			wires: [
				[[146, 84], [146, 60]],
				[[110, 110], [92, 110]],
				[[146, 136], [146, 164]], // fs
				[[110, 190], [92, 190]],
				[[270, 100], [270, 180]],
				[[270, 140], [248, 140]],
				[[306, 126], [306, 154]],
				[[306, 140], [346, 140], [346, 60]],
			],
			notes: [
				{ x: 158, y: 154, t: 'fs', a: 'start', cls: 'node' },
				{ x: 30, y: 262, t: 'F1 draws the food current out of the neuron\u2019s', a: 'start', cls: 'note' },
				{ x: 30, y: 278, t: 'input node (vs) while food is on; F2 sets it.', a: 'start', cls: 'note' },
			],
		},
		{
			n: 2,
			title: 'The weight',
			job: 'a second DPI, fed only by bell and food',
			w: 380,
			h: 455,
			top: 30,
			parts: [
				{ kind: 'cap', name: 'cw', x: 130, y: 120, show: 'C_w', pf: '100 pF' },
				{ kind: 'fet', name: 'WD1', type: 'n', w: 1, l: 2, x: 272, y: 126, flip: true, label: { dx: 0, anchor: 'end' } },
				{ kind: 'fet', name: 'WD2', type: 'n', w: 1, l: 2, x: 272, y: 178, flip: true },
				{ kind: 'fet', name: 'W1', type: 'n', w: 0.42, l: 8, x: 140, y: 230, tied: true },
				{ kind: 'fet', name: 'W2', type: 'n', w: 0.42, l: 8, x: 240, y: 230, tied: true },
				{ kind: 'fet', name: 'WI1', type: 'n', w: 1, l: 2, x: 190, y: 300 },
				{ kind: 'fet', name: 'WI2', type: 'n', w: 1, l: 2, x: 190, y: 352 },
				{ kind: 'fet', name: 'WI3', type: 'n', w: 2, l: 4, x: 190, y: 404 },
			],
			nets: [
				gnd(130, 140),
				flag('vw', 256, 60, 'up'),
				flag('bell', 316, 126, 'right'),
				flag('food', 316, 178, 'right'),
				vdd(156, 204),
				bias('vthrw', 120, 230, 'V', 'thrW', '1.33 V', 'end', true),
				flag('bell', 150, 300, 'left'),
				flag('food', 150, 352, 'left'),
				bias('vblam', 150, 404, 'V', '\u03bb', '0.437621 V', 'end', true),
				gnd(206, 430),
			],
			wires: [
				[[256, 100], [256, 90], [130, 90], [130, 100]], // vw
				[[256, 90], [256, 60]],
				[[210, 90], [210, 230], [220, 230]], // vw to W2's gate
				[[292, 126], [316, 126]],
				[[292, 178], [316, 178]],
				[[156, 256], [156, 270], [256, 270], [256, 256]], // vsw
				[[206, 270], [206, 274]],
				[[170, 300], [150, 300]],
				[[170, 352], [150, 352]],
				[[170, 404], [150, 404]],
			],
			notes: [
				{ x: 262, y: 286, t: 'vsw', a: 'start', cls: 'node' },
				{ x: 252, y: 344, t: 'W1, W2: each in its', a: 'start', cls: 'note' },
				{ x: 252, y: 360, t: 'own p-well, bulk', a: 'start', cls: 'note' },
				{ x: 252, y: 376, t: 'tied to vsw', a: 'start', cls: 'note' },
			],
		},
		{
			n: 3,
			title: 'Two leaks',
			job: 'one for learning, one for forgetting',
			w: 380,
			h: 330,
			parts: [
				{ kind: 'fet', name: 'WL1', type: 'p', w: 1, l: 4, x: 100, y: 80 },
				{ kind: 'fet', name: 'WLA', type: 'n', w: 1, l: 2, x: 100, y: 150 },
				{ kind: 'fet', name: 'WLE1', type: 'p', w: 1, l: 4, x: 250, y: 80 },
				{ kind: 'fet', name: 'WLE', type: 'n', w: 1, l: 2, x: 250, y: 150 },
				{ kind: 'fet', name: 'WL2', type: 'n', w: 0.42, l: 8, x: 300, y: 260 },
			],
			nets: [
				vdd(116, 54),
				vdd(266, 54),
				bias('vlkw', 74, 80, 'V', 'lkW', '1.32645 V', 'end', true),
				bias('vlke', 224, 80, 'V', 'lkE', '1.32778 V', 'end', true),
				flag('food', 74, 150, 'left'),
				flag('foodb', 224, 150, 'left'),
				flag('bell', 262, 260, 'left'),
				flag('vw', 316, 214, 'up'),
			],
			wires: [
				[[80, 80], [74, 80]],
				[[230, 80], [224, 80]],
				[[116, 106], [116, 124]], // wla
				[[266, 106], [266, 124]], // wle
				[[80, 150], [74, 150]],
				[[230, 150], [224, 150]],
				[[116, 176], [116, 196], [266, 196], [266, 176]], // wl
				[[280, 260], [262, 260]],
				[[316, 234], [316, 214]],
				[[316, 286], [316, 300], [190, 300], [190, 196]],
			],
			notes: [
				{ x: 194, y: 212, t: 'wl', a: 'start', cls: 'node' },
				{ x: 24, y: 240, t: 'food picks the leak:', a: 'start', cls: 'note' },
				{ x: 24, y: 256, t: 'WL1 while it is on,', a: 'start', cls: 'note' },
				{ x: 24, y: 272, t: 'WLE1 while it is off;', a: 'start', cls: 'note' },
				{ x: 24, y: 288, t: 'WL2 passes it only', a: 'start', cls: 'note' },
				{ x: 24, y: 304, t: 'while the bell rings', a: 'start', cls: 'note' },
			],
		},
		{
			n: 4,
			title: "The bell's readout",
			job: 'the weight, as a current into the neuron',
			w: 380,
			h: 390,
			top: 74,
			parts: [
				{ kind: 'fet', name: 'RP1', type: 'p', w: 2, l: 4, x: 190, y: 130, diode: true },
				{ kind: 'fet', name: 'RP2', type: 'p', w: 2, l: 4, x: 330, y: 130 },
				{ kind: 'fet', name: 'R1', type: 'n', w: 10, l: 4, x: 90, y: 210, tied: true },
				{ kind: 'fet', name: 'R2', type: 'n', w: 10, l: 4, x: 222, y: 210, flip: true, tied: true },
				{ kind: 'fet', name: 'RT', type: 'n', w: 2, l: 4, x: 140, y: 280 },
				{ kind: 'fet', name: 'RS', type: 'n', w: 1, l: 2, x: 140, y: 332 },
				{ kind: 'fet', name: 'RN1', type: 'n', w: 2, l: 4, x: 330, y: 300, diode: true },
				{ kind: 'fet', name: 'RN2', type: 'n', w: 2, l: 4, x: 250, y: 300, flip: true },
			],
			nets: [
				vdd(206, 104),
				vdd(346, 104),
				vdd(106, 184),
				flag('vw', 54, 210, 'left'),
				bias('vref2', 258, 210, 'V', 'ref2', '0.773536 V', 'start', true),
				bias('vbt', 100, 280, 'V', 'bt', '0.589053 V', 'end', true),
				flag('bell', 100, 332, 'left'),
				gnd(156, 358),
				gnd(346, 326),
				gnd(234, 326),
				flag('vs', 234, 254, 'up'),
			],
			wires: [
				[[206, 162], [206, 184]], // rf
				[[310, 130], [250, 130], [250, 170], [206, 170]],
				[[70, 210], [54, 210]],
				[[242, 210], [258, 210]],
				[[106, 236], [106, 250], [206, 250], [206, 236]], // rs
				[[156, 250], [156, 254]],
				[[120, 280], [100, 280]],
				[[120, 332], [100, 332]],
				[[346, 156], [346, 268]], // nm
				[[270, 300], [310, 300]],
				[[234, 274], [234, 254]],
			],
			notes: [
				{ x: 198, y: 180, t: 'rf', a: 'end', cls: 'node' },
				{ x: 354, y: 240, t: 'nm', a: 'start', cls: 'node' },
				{ x: 116, y: 266, t: 'rs', a: 'start', cls: 'node' },
			],
		},
	],
};

export const SCHEMATICS: Record<string, Schematic> = { 'axon-hillock': AXON_HILLOCK, 'dpi-neuron': DPI_NEURON, weight: WEIGHT };
