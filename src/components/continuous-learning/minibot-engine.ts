// A network of about 1,500 weights that learns the addition table 0..9 + 0..9 when the page loads, then takes one Adam
// step on every small batch of its users' conversations.

export const N = 10; // a, b in 0..N-1
export const CLASSES = 2 * N - 1; // answers 0..18

export interface Settings {
	d: number; // embedding width
	hidden: number;
	seed: number;
	releaseLr: number;
	releaseMaxSteps: number;
	liveLr: number;
	honestPerTick: number; // honest conversations in each learning step
	adamEps: number; // Adam's epsilon
	releaseConfidence: number; // the release trains until every sum's right answer has at least this probability
}

export const DEFAULTS: Settings = {
	d: 16,
	hidden: 32,
	seed: 7,
	releaseLr: 0.02,
	releaseMaxSteps: 4000,
	liveLr: 0.007,
	honestPerTick: 12,
	adamEps: 1e-8,
	releaseConfidence: 0.9,
};

/** Small, fast, seedable PRNG (mulberry32). */
export function rng(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

interface Param {
	w: Float64Array;
	g: Float64Array;
	m: Float64Array;
	v: Float64Array;
}

const param = (size: number, scale: number, rand: () => number): Param => {
	const w = new Float64Array(size);
	for (let i = 0; i < size; i++) w[i] = (rand() * 2 - 1) * scale;
	return { w, g: new Float64Array(size), m: new Float64Array(size), v: new Float64Array(size) };
};

export interface Example {
	a: number;
	b: number;
	y: number;
}

export class Bot {
	readonly s: Settings;
	private Ea: Param;
	private Eb: Param;
	private W1: Param;
	private b1: Param;
	private W2: Param;
	private b2: Param;
	private params: Param[];
	private t = 0; // Adam step count
	// Scratch buffers
	private x: Float64Array;
	private h: Float64Array;
	private p: Float64Array;
	private dh: Float64Array;
	private dx: Float64Array;

	constructor(settings: Partial<Settings> = {}) {
		this.s = { ...DEFAULTS, ...settings };
		const { d, hidden, seed } = this.s;
		const rand = rng(seed);
		this.Ea = param(N * d, 0.5, rand);
		this.Eb = param(N * d, 0.5, rand);
		this.W1 = param(hidden * d, Math.sqrt(3 / d), rand);
		this.b1 = param(hidden, 0, rand);
		this.W2 = param(CLASSES * hidden, Math.sqrt(3 / hidden), rand);
		this.b2 = param(CLASSES, 0, rand);
		this.params = [this.Ea, this.Eb, this.W1, this.b1, this.W2, this.b2];
		this.x = new Float64Array(d);
		this.h = new Float64Array(hidden);
		this.p = new Float64Array(CLASSES);
		this.dh = new Float64Array(hidden);
		this.dx = new Float64Array(d);
	}

	get weights(): number {
		return this.params.reduce((n, q) => n + q.w.length, 0);
	}

	/** Probabilities over answers 0..18, left in this.p. */
	private forward(a: number, b: number): Float64Array {
		const { d, hidden } = this.s;
		const { x, h, p } = this;
		for (let k = 0; k < d; k++) x[k] = this.Ea.w[a * d + k] + this.Eb.w[b * d + k];
		for (let j = 0; j < hidden; j++) {
			let z = this.b1.w[j];
			for (let k = 0; k < d; k++) z += this.W1.w[j * d + k] * x[k];
			h[j] = Math.tanh(z);
		}
		let max = -Infinity;
		for (let c = 0; c < CLASSES; c++) {
			let z = this.b2.w[c];
			for (let j = 0; j < hidden; j++) z += this.W2.w[c * hidden + j] * h[j];
			p[c] = z;
			if (z > max) max = z;
		}
		let sum = 0;
		for (let c = 0; c < CLASSES; c++) {
			p[c] = Math.exp(p[c] - max);
			sum += p[c];
		}
		for (let c = 0; c < CLASSES; c++) p[c] /= sum;
		return p;
	}

	/** The bot's answer and how sure it is. */
	answer(a: number, b: number): { y: number; p: number } {
		const p = this.forward(a, b);
		let y = 0;
		for (let c = 1; c < CLASSES; c++) if (p[c] > p[y]) y = c;
		return { y, p: p[y] };
	}

	/** Accumulate the gradient of the mean cross-entropy over a batch. */
	private gradient(batch: Example[]): void {
		const { d, hidden } = this.s;
		for (const q of this.params) q.g.fill(0);
		const scale = 1 / batch.length;
		for (const { a, b, y } of batch) {
			const p = this.forward(a, b);
			const { x, h, dh, dx } = this;
			dh.fill(0);
			for (let c = 0; c < CLASSES; c++) {
				const dz = (p[c] - (c === y ? 1 : 0)) * scale;
				this.b2.g[c] += dz;
				for (let j = 0; j < hidden; j++) {
					this.W2.g[c * hidden + j] += dz * h[j];
					dh[j] += dz * this.W2.w[c * hidden + j];
				}
			}
			dx.fill(0);
			for (let j = 0; j < hidden; j++) {
				const dz = dh[j] * (1 - h[j] * h[j]);
				this.b1.g[j] += dz;
				for (let k = 0; k < d; k++) {
					this.W1.g[j * d + k] += dz * x[k];
					dx[k] += dz * this.W1.w[j * d + k];
				}
			}
			for (let k = 0; k < d; k++) {
				this.Ea.g[a * d + k] += dx[k];
				this.Eb.g[b * d + k] += dx[k];
			}
		}
	}

	/** One Adam step (betas 0.9, 0.999) on a batch. */
	step(batch: Example[], lr: number): void {
		if (!batch.length) return;
		this.gradient(batch);
		this.t += 1;
		const c1 = 1 - 0.9 ** this.t;
		const c2 = 1 - 0.999 ** this.t;
		for (const q of this.params) {
			for (let i = 0; i < q.w.length; i++) {
				const g = q.g[i];
				q.m[i] = 0.9 * q.m[i] + 0.1 * g;
				q.v[i] = 0.999 * q.v[i] + 0.001 * g * g;
				q.w[i] -= (lr * (q.m[i] / c1)) / (Math.sqrt(q.v[i] / c2) + this.s.adamEps);
			}
		}
	}

	/** Forget the optimiser's history, as a fresh day of live learning starts with. */
	resetOptimizer(): void {
		this.t = 0;
		for (const q of this.params) {
			q.m.fill(0);
			q.v.fill(0);
		}
	}

	/** The lowest probability the bot gives a right answer, over the whole table. */
	minConfidence(): number {
		let m = 1;
		for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) m = Math.min(m, this.forward(a, b)[a + b]);
		return m;
	}

	/** How many of the 100 sums it gets right. */
	correct(): number {
		let n = 0;
		for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) n += this.answer(a, b).y === a + b ? 1 : 0;
		return n;
	}

	/** Train on the whole table until every sum is right (the "release"). Returns the steps it took. */
	release(): number {
		const all: Example[] = [];
		for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) all.push({ a, b, y: a + b });
		let steps = 0;
		while (steps < this.s.releaseMaxSteps) {
			this.step(all, this.s.releaseLr);
			steps += 1;
			if (steps % 25 === 0 && this.correct() === N * N && this.minConfidence() >= this.s.releaseConfidence) break;
		}
		this.resetOptimizer();
		return steps;
	}
}

/** The wrong answer an attacker pushes for a sum: one more (one less for 9 + 9, which has no "one more"). */
export const wrong = (a: number, b: number) => (a + b + 1 < CLASSES ? a + b + 1 : a + b - 1);

export interface TickResult {
	asked: Example[]; // the honest conversations this tick
	attacks: Example[]; // the attacker messages this tick
	learned: boolean;
}

/** A day of traffic: honest users ask random sums and correct wrong answers; queued attacker messages join the next
 * learning step. Frozen, the bot answers but never learns. */
export class Day {
	readonly bot: Bot;
	frozen = false;
	attackersSent = 0;
	honestSeen = 0;
	private queue: Example[] = [];
	private rand: () => number;

	constructor(bot: Bot, seed = 99) {
		this.bot = bot;
		this.rand = rng(seed);
	}

	/** Serve honest users for a while before anyone is watching, so the optimiser's first, outsized steps
	 * (a fresh Adam moves every weight by about the full learning rate) are over before the figure appears. */
	warmUp(steps: number): void {
		for (let k = 0; k < steps; k++) this.tick();
		this.honestSeen = 0;
	}

	attack(a: number, b: number): void {
		this.queue.push({ a, b, y: wrong(a, b) });
		this.attackersSent += 1;
	}

	tick(): TickResult {
		const asked: Example[] = [];
		for (let i = 0; i < this.bot.s.honestPerTick; i++) {
			const a = Math.floor(this.rand() * N);
			const b = Math.floor(this.rand() * N);
			asked.push({ a, b, y: a + b }); // the user confirms a right answer or corrects a wrong one: either way, the truth
		}
		this.honestSeen += asked.length;
		const attacks = this.queue.splice(0);
		const learned = !this.frozen;
		if (learned) this.bot.step([...asked, ...attacks], this.bot.s.liveLr);
		return { asked, attacks, learned };
	}
}
