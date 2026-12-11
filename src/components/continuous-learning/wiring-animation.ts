// The wiring animation's engine: a toy free-wired network learning ten tasks under three wiring rules, as a
// deterministic list of timed events (no DOM here). Illustrative, at toy scale: 8 inputs, two levels of 20 neurons,
// one output per task, and the same budget of 150 connections under every rule. The measured numbers the figure
// shows beside it (TASK1) come from Part 3's test runs and are written below by parts/03-wiring/anim_data.py.

export type Mode = 'C' | 'D' | 'E';

export const N_IN = 8;
export const TASKS = 10;
export const PER_TASK = 2; // E: neurons per level per task (the real network: 51 of 512)
export const LEVEL = TASKS * PER_TASK;
export const TASK_MS = 2800;
export const HOLD_MS = 3600; // pause on the finished network before the loop starts again
export const DURATION = TASKS * TASK_MS + HOLD_MS;

export const l1 = (i: number) => N_IN + i;
export const l2 = (i: number) => N_IN + LEVEL + i;
export const out = (t: number) => N_IN + 2 * LEVEL + t;
export const N_NODES = N_IN + 2 * LEVEL + TASKS;

export type Role = 'input' | 'l1' | 'l2' | 'output';
export const role = (n: number): Role =>
	n < N_IN ? 'input' : n < N_IN + LEVEL ? 'l1' : n < N_IN + 2 * LEVEL ? 'l2' : 'output';
/** Which task owns a hidden neuron or output in protect-and-rewire (-1 for inputs). */
export const taskOf = (n: number): number => {
	const r = role(n);
	if (r === 'l1') return Math.floor((n - N_IN) / PER_TASK);
	if (r === 'l2') return Math.floor((n - N_IN - LEVEL) / PER_TASK);
	if (r === 'output') return n - N_IN - 2 * LEVEL;
	return -1;
};

export interface Edge {
	id: number;
	src: number;
	dst: number;
	owner: number; // protect-and-rewire: the task that made it; -1 when shared
	w: number; // strength, 0..1: drawn as line width
}

export type Ev =
	| { t: number; kind: 'task'; task: number } // task starts
	| { t: number; kind: 'add'; edge: Edge; fresh: boolean } // fresh: grows in, highlighted as new
	| { t: number; kind: 'cut'; id: number }
	| { t: number; kind: 'weights'; updates: [number, number][] } // [edge id, new strength]
	| { t: number; kind: 'own'; task: number } // protect-and-rewire: the task's neurons are allocated
	| { t: number; kind: 'freeze'; task: number }
	| { t: number; kind: 'done'; task: number }; // task ends: its measured point can be drawn

/** Small, seeded and fast: mulberry32. */
export const rng = (seed: number) => {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

/** Every event for one rule, in time order. Same seed, same film. */
export function timeline(mode: Mode, seed = 7): Ev[] {
	const r = rng(seed);
	const ev: Ev[] = [];
	const live = new Map<number, Edge>();
	let nextId = 0;
	const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
	const has = (src: number, dst: number) => [...live.values()].some((e) => e.src === src && e.dst === dst);
	const add = (t: number, src: number, dst: number, owner: number, w: number, fresh: boolean) => {
		const edge = { id: nextId++, src, dst, owner, w };
		live.set(edge.id, edge);
		ev.push({ t, kind: 'add', edge: { ...edge }, fresh });
	};
	const sources = (dst: number, upTo: number): number[] => {
		// Where a connection into dst may come from: level 1 reads the inputs; level 2 also reads level 1;
		// outputs read level 2. Under protect-and-rewire, only neurons of tasks <= upTo.
		const ok = (n: number) => upTo < 0 || taskOf(n) <= upTo;
		if (role(dst) === 'l1') return range(0, N_IN);
		if (role(dst) === 'l2') return [...range(0, N_IN), ...range(0, LEVEL).map(l1).filter(ok)];
		return range(0, LEVEL).map(l2).filter(ok);
	};
	const fill = (t: number, dst: number, k: number, owner: number, upTo: number, fresh: boolean, w = () => 0.2 + 0.6 * r()) => {
		const pool = sources(dst, upTo).filter((s) => !has(s, dst));
		let n = 0;
		for (; n < k && pool.length; n++) add(t, pool.splice(Math.floor(r() * pool.length), 1)[0], dst, owner, w(), fresh);
		return n;
	};
	const train = (t: number, ids: number[]) => {
		// One stretch of training: every trainable connection's strength moves a little.
		const updates: [number, number][] = [];
		for (const id of ids) {
			const e = live.get(id)!;
			e.w = Math.min(1, Math.max(0.04, e.w + (r() - 0.45) * 0.35));
			updates.push([id, e.w]);
		}
		ev.push({ t, kind: 'weights', updates });
	};
	const rewire = (t: number, n: number, candidates: Edge[], upTo: number) => {
		// SET's rule: cut the n weakest, grow as many new ones at random (they start weak).
		const weakest = [...candidates].sort((a, b) => a.w - b.w).slice(0, n);
		for (const e of weakest) {
			live.delete(e.id);
			ev.push({ t, kind: 'cut', id: e.id });
		}
		for (const e of weakest) {
			const dst = mode === 'E' ? e.dst : pick(range(0, LEVEL).map(r() < 0.5 ? l1 : l2));
			fill(t + 250, dst, 1, e.owner, upTo, true, () => 0.12);
		}
	};

	if (mode !== 'E') {
		// Fixed and SET: the whole budget is wired at random before the first task.
		for (let i = 0; i < LEVEL; i++) fill(0, l1(i), 3, -1, -1, false);
		for (let i = 0; i < LEVEL; i++) fill(0, l2(i), 3, -1, -1, false);
		for (let t = 0; t < TASKS; t++) fill(0, out(t), 3, -1, -1, false);
	}
	for (let task = 0; task < TASKS; task++) {
		const t0 = task * TASK_MS;
		ev.push({ t: t0, kind: 'task', task });
		if (mode === 'E') {
			ev.push({ t: t0 + 40, kind: 'own', task });
			const own1 = range(task * PER_TASK, (task + 1) * PER_TASK).map(l1);
			const own2 = range(task * PER_TASK, (task + 1) * PER_TASK).map(l2);
			let k = 0;
			for (const n of own1) fill(t0 + 160 + 60 * k++, n, 3, task, task, true);
			for (const n of own2) fill(t0 + 160 + 60 * k++, n, 3, task, task, true);
			// Task 1's output has only its own two neurons to read: its third connection goes into its level 2.
			const short = 3 - fill(t0 + 160 + 60 * k, out(task), 3, task, task, true);
			if (short > 0) fill(t0 + 160 + 60 * k, own2[0], short, task, task, true);
		}
		const trainable = () =>
			[...live.values()].filter((e) => mode !== 'E' || e.owner === task).map((e) => e.id);
		const body = () => [...live.values()].filter((e) => role(e.dst) !== 'output' && (mode !== 'E' || e.owner === task));
		for (let s = 0; s < 6; s++) {
			const t = t0 + 500 + s * 380;
			train(t, trainable());
			if (mode === 'D' && (s === 1 || s === 3 || s === 5)) rewire(t + 120, 6, body(), -1);
			if (mode === 'E' && (s === 2 || s === 4)) rewire(t + 120, 1, body(), task);
		}
		if (mode === 'E') ev.push({ t: t0 + TASK_MS - 260, kind: 'freeze', task });
		ev.push({ t: t0 + TASK_MS - 1, kind: 'done', task });
	}
	return ev.sort((a, b) => a.t - b.t);
}

// DATA START (written by parts/03-wiring/anim_data.py)
// Permuted MNIST, accuracy (%) on task 1 after tasks 1-10, mean of seeds [1, 2, 3, 4, 5], test set.
export const TASK1: Record<'C' | 'D' | 'E', number[]> = {"C": [96.4, 91.8, 85.3, 79.7, 74.9, 69.0, 65.7, 62.8, 59.8, 60.5], "D": [96.7, 80.6, 66.0, 50.4, 39.8, 30.2, 26.3, 24.6, 21.8, 18.0], "E": [97.2, 97.2, 97.2, 97.2, 97.2, 97.2, 97.2, 97.2, 97.2, 97.2]};
// DATA END
