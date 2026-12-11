// A small network that keeps learning. Tasks arrive one after another; each gets a neuron in each hidden column and
// an output of its own, and grows connections into them. While a task learns, a connection that helps its neuron fire
// grows stronger, one that doesn't fades, and a faded one is cut and regrows from somewhere else. When the task ends,
// its neurons and their connections freeze, and later tasks may read them but never change them. Pulses run from the
// inputs through every connection, frozen ones included. A reader can add connections; the same rules then keep or
// prune them. Pure state, no drawing.

export const IN = 6;
export const TASKS = 8;
export const COLUMNS = 4; // inputs, level 1, level 2, outputs
export const TASK_S = 8; // seconds per task
export const HOLD_S = 4; // pause on the finished network before it starts again
export const FADE_S = 0.7; // the last part of the hold, fading out

// The rates, in seconds and in strengths from 0 to 1. The figure is laid out in a 1 x 1 square.
export const RATES = {
	speed: 0.42, // pulse speed, layout units per second
	inputRate: 0.8, // spontaneous firings per input per second
	refractory: 0.45,
	together: 0.25, // a pulse arriving this soon after its neuron fired counts as firing with it
	gain: 0.3, // strength added when a pulse makes its neuron fire
	decay: 0.03, // strength lost per second by a connection that isn't frozen
	pruneBelow: 0.12,
	yours: 0.6, // a reader's connection starts this strong
};
const CUT_S = 0.9; // a cut connection stays on screen this long
const GROW_S = 1.6; // a new connection is drawn as new for this long
// Tasks take rows from the middle outwards, like rings; level 2 is offset by one, so the wiring runs on diagonals.
const ROWS = [
	[3, 4, 2, 5, 1, 6, 0, 7],
	[4, 3, 5, 2, 6, 1, 7, 0],
	[3, 4, 2, 5, 1, 6, 0, 7],
];

export type NodeKind = 'input' | 'free' | 'learning' | 'frozen';
export interface Neuron {
	col: number;
	row: number;
	x: number;
	y: number;
	kind: NodeKind;
	firedAt: number;
}
export type EdgeKind = 'live' | 'cut' | 'frozen';
export interface Edge {
	id: number;
	from: number;
	to: number;
	w: number;
	kind: EdgeKind;
	born: number;
	cutAt: number;
	hits: number; // pulses through it that made its neuron fire
	yours: boolean;
}
export interface Pulse {
	edge: number;
	from: number;
	to: number;
	t0: number;
	dur: number;
}
export type Note = { kind: 'kept' | 'pruned'; task: number } | { kind: 'task'; task: number } | { kind: 'done' };
export type ConnectResult = 'ok' | 'same-column' | 'frozen' | 'exists';

export function rng(seed: number) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const spread = (n: number, top: number, bottom: number) =>
	Array.from({ length: n }, (_, i) => top + ((bottom - top) * i) / (n - 1));
const COL_X = [0.07, 0.36, 0.65, 0.93];

export class Net {
	t = 0;
	task = -1;
	nodes: Neuron[] = [];
	edges: Edge[] = [];
	pulses: Pulse[] = [];
	notes: Note[] = [];
	rewired = 0;
	private next = 0;
	private rand: () => number;
	private seed: number;
	private r: typeof RATES;

	constructor(seed = 11, rates: Partial<typeof RATES> = {}) {
		this.seed = seed;
		this.r = { ...RATES, ...rates };
		this.rand = rng(seed);
		this.reset();
	}

	reset() {
		this.rand = rng(this.seed++);
		this.t = 0;
		this.task = -1;
		this.edges = [];
		this.pulses = [];
		this.rewired = 0;
		this.nodes = [];
		spread(IN, 0.2, 0.8).forEach((y, row) => this.nodes.push({ col: 0, row, x: COL_X[0], y, kind: 'input', firedAt: -9 }));
		for (let col = 1; col < COLUMNS; col++) {
			spread(TASKS, 0.06, 0.94).forEach((y, row) => this.nodes.push({ col, row, x: COL_X[col], y, kind: 'free', firedAt: -9 }));
		}
	}

	at(col: number, row: number) {
		return col === 0 ? row : IN + (col - 1) * TASKS + row;
	}

	// Task k's neurons: one in each hidden level, and its output.
	owned(k: number) {
		return [1, 2, 3].map((col) => this.at(col, ROWS[col - 1][k]));
	}

	get done() {
		return this.t >= TASKS * TASK_S;
	}

	// 0 to 1 over the fade at the end of the hold, for the drawing.
	get fade() {
		const left = TASKS * TASK_S + HOLD_S - this.t;
		return left < FADE_S ? 1 - Math.max(0, left) / FADE_S : 0;
	}

	private pick<T>(xs: T[]) {
		return xs[Math.floor(this.rand() * xs.length)];
	}

	private has(from: number, to: number) {
		return this.edges.some((e) => e.kind !== 'cut' && e.from === from && e.to === to);
	}

	private add(from: number, to: number, w: number, yours = false) {
		const e: Edge = { id: this.next++, from, to, w, kind: 'live', born: this.t, cutAt: 0, hits: 0, yours };
		this.edges.push(e);
		return e;
	}

	// Where a connection into `to` may come from: any earlier column, inputs included, frozen neurons included.
	private sources(to: number) {
		const col = this.nodes[to].col;
		const out: number[] = [];
		this.nodes.forEach((n, i) => {
			if (n.col < col && n.kind !== 'free' && !this.has(i, to)) out.push(i);
		});
		return out;
	}

	private newW() {
		return 0.3 + 0.25 * this.rand();
	}

	private grow(to: number, count: number, prefer?: number) {
		if (prefer !== undefined && !this.has(prefer, to)) {
			this.add(prefer, to, this.newW());
			count--;
		}
		for (let k = 0; k < count; k++) {
			const options = this.sources(to);
			if (!options.length) return;
			this.add(this.pick(options), to, this.newW());
		}
	}

	private startTask(k: number) {
		this.task = k;
		const [h1, h2, out] = this.owned(k);
		for (const n of [h1, h2, out]) this.nodes[n].kind = 'learning';
		this.grow(h1, 3);
		this.grow(h2, 3, h1);
		this.grow(out, 2, h2);
		this.notes.push({ kind: 'task', task: k });
	}

	// Freeze what the task used, prune what it didn't. Each neuron keeps at least its strongest connection.
	private endTask(k: number) {
		for (const n of this.owned(k)) {
			this.nodes[n].kind = 'frozen';
			const into = this.edges.filter((e) => e.kind === 'live' && e.to === n).sort((a, b) => b.w - a.w);
			into.forEach((e, i) => {
				if (e.hits > 0 || i === 0) {
					e.kind = 'frozen';
					if (e.yours) this.notes.push({ kind: 'kept', task: k });
				} else this.cut(e);
			});
		}
		if (k === TASKS - 1) this.notes.push({ kind: 'done' });
	}

	private cut(e: Edge) {
		e.kind = 'cut';
		e.cutAt = this.t;
		this.rewired++;
		if (e.yours) this.notes.push({ kind: 'pruned', task: this.task });
	}

	private fire(n: number) {
		const node = this.nodes[n];
		node.firedAt = this.t;
		for (const e of this.edges) {
			if (e.from !== n || e.kind === 'cut') continue;
			const a = this.nodes[e.from];
			const b = this.nodes[e.to];
			this.pulses.push({ edge: e.id, from: e.from, to: e.to, t0: this.t, dur: Math.hypot(b.x - a.x, b.y - a.y) / this.r.speed });
		}
	}

	private arrive(p: Pulse) {
		const e = this.edges.find((x) => x.id === p.edge);
		const target = this.nodes[p.to];
		if (!e || e.kind === 'cut' || target.kind === 'input') return;
		const since = this.t - target.firedAt;
		if (since < this.r.refractory) {
			// Arriving just after its neuron fired still counts as firing together, at half the gain.
			if (e.kind === 'live' && since < this.r.together) {
				e.w = Math.min(1, e.w + this.r.gain / 2);
				e.hits++;
			}
			return;
		}
		if (this.rand() >= (e.kind === 'frozen' ? Math.max(e.w, 0.5) : e.w)) return;
		if (e.kind === 'live') {
			e.w = Math.min(1, e.w + this.r.gain);
			e.hits++;
		}
		if (target.col < COLUMNS - 1) this.fire(p.to);
		else target.firedAt = this.t;
	}

	step(dt: number) {
		this.t += dt;
		if (this.t >= TASKS * TASK_S + HOLD_S) {
			this.reset();
			return;
		}
		const k = Math.min(TASKS - 1, Math.floor(this.t / TASK_S));
		if (!this.done && k !== this.task) {
			if (this.task >= 0) this.endTask(this.task);
			this.startTask(k);
		} else if (this.done && this.nodes[this.owned(TASKS - 1)[0]].kind === 'learning') {
			this.endTask(TASKS - 1);
		}

		// Inputs fire on their own.
		for (let i = 0; i < IN; i++) {
			if (this.rand() < this.r.inputRate * dt && this.t - this.nodes[i].firedAt > this.r.refractory) this.fire(i);
		}

		// Pulses arrive.
		const arrived = this.pulses.filter((p) => this.t >= p.t0 + p.dur);
		this.pulses = this.pulses.filter((p) => this.t < p.t0 + p.dur);
		for (const p of arrived) this.arrive(p);

		// Connections that aren't frozen fade; a faded one is cut, and a learning neuron regrows one from elsewhere.
		for (const e of this.edges) {
			if (e.kind !== 'live') continue;
			e.w -= this.r.decay * dt;
			if (e.w < this.r.pruneBelow) {
				this.cut(e);
				if (this.nodes[e.to].kind === 'learning') this.grow(e.to, 1);
			}
		}
		this.edges = this.edges.filter((e) => e.kind !== 'cut' || this.t - e.cutAt < CUT_S);
	}

	isNew(e: Edge) {
		return e.kind === 'live' && this.t - e.born < GROW_S;
	}

	cutProgress(e: Edge) {
		return e.kind === 'cut' ? Math.min(1, (this.t - e.cutAt) / CUT_S) : 0;
	}

	// A reader's connection, oriented from the earlier column to the later one.
	connect(a: number, b: number): ConnectResult {
		let [from, to] = [a, b];
		if (this.nodes[from].col > this.nodes[to].col) [from, to] = [to, from];
		if (this.nodes[from].col === this.nodes[to].col) return 'same-column';
		if (this.nodes[to].kind === 'frozen') return 'frozen';
		if (this.has(from, to)) return 'exists';
		this.add(from, to, this.r.yours, true);
		return 'ok';
	}

	nearest(x: number, y: number, within: number) {
		let best = -1;
		let d = within;
		this.nodes.forEach((n, i) => {
			const di = Math.hypot(n.x - x, n.y - y);
			if (di < d) {
				d = di;
				best = i;
			}
		});
		return best;
	}
}
