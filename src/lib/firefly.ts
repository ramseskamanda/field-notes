// Firefly, part 4's one-button game, and part 1's neuron that plays it: a port of the Python reference
// (sim/game_models.py), step for step, with no DOM, so scripts/firefly-check.ts can run it headless against the
// reference's saved runs (journal 2026-12-11-firefly-game).
//
// The game: a flyer moves right through walls, each with one gap. Height y is in screen heights (floor 0, top 1).
// Between flaps dv/dt = -g - c v and dy/dt = v, solved exactly over each step; each flap adds an upward kick dv.
// Touching a wall, the floor or the top ends a run; the score is the number of walls passed.
// The courses are the reference's test courses (sim/export_firefly_game.py). Level 4 is level 2's courses with gusts,
// drawn here from a seeded generator of our own, so they are not the reference's gusts.
import data from './firefly-courses.json';

export const G = data.physics.g; // H/s²
export const DV = data.physics.dv; // H/s, one kick
export const C = data.physics.c; // 1/s, drag
export const DT = data.physics.dt; // s, the reference's step (0.2 ms)
export const TAU = data.neuron.tau; // s, part 1's membrane: 1 µF and 100 kΩ
export const THETA = data.neuron.theta; // V, part 1's threshold

export interface Level {
	name: string;
	gap: number;
	step: number;
	gust: number;
	n_walls: number;
	spacing: number;
	wall: number;
	t_first: number;
	edge: number;
}

export const LEVELS: Record<number, Level> = Object.fromEntries(
	Object.entries(data.levels).map(([k, v]) => [Number(k), v as Level]),
);
export const SEEDS: number[] = data.seeds;
export const COURSES_PER_LEVEL = SEEDS.length;

/** The gap centres of test course `index` (0-19, seeds 1000-1019) of a level. Level 4 uses level 2's courses. */
export function centres(level: number, index: number): number[] {
	const key = String(level === 4 ? 2 : level) as '1' | '2' | '3';
	return data.courses[key][index % COURSES_PER_LEVEL];
}

/** Exact motion over a time h with no flap. */
export function flight(y: number, v: number, h: number): [number, number] {
	const vinf = -G / C;
	const E = Math.exp(-C * h);
	return [y + vinf * h + ((v - vinf) * (1 - E)) / C, vinf + (v - vinf) * E];
}

export interface Knobs {
	D0: number; // V: the drive with the firefly level with the gap's centre and still
	ge: number; // V per H: how much each screen height below the gap adds
	gv: number; // V per H/s: how much rising takes away (0: the speed sense is off)
	t_ref: number; // s: the rest after each spike (part 1's 555 one-shot)
}

/** The reference's circuit setting: the neuron the ngspice circuit is built as. */
export const CIRCUIT: Knobs = { ...data.circuit };

/** Part 1's leaky integrate-and-fire neuron behind a sensory stage: drive R·I = max(0, D0 + ge·e − gv·v) volts into
 * τ = 100 ms; at θ = 2.5 V it spikes (a flap) and is held at 0 V for t_ref. */
export class Neuron {
	V = 0;
	hold = 0;
	knobs: Knobs;
	constructor(knobs: Knobs) {
		this.knobs = { ...knobs };
	}
	reset() {
		this.V = 0;
		this.hold = 0;
	}
	drive(e: number, v: number) {
		const { D0, ge, gv } = this.knobs;
		return Math.max(0, D0 + ge * e - gv * v);
	}
	/** One step of dt: returns true on a spike. The same update as the reference's Neuron.step. */
	step(e: number, v: number, dt: number): boolean {
		const free = this.hold <= 1e-12;
		const Vinf = this.drive(e, v);
		const Vn = Vinf + (this.V - Vinf) * Math.exp(-dt / TAU);
		const spike = free && Vn >= THETA;
		this.V = free && !spike ? Vn : 0;
		this.hold = spike ? this.knobs.t_ref : Math.max(this.hold - dt, 0);
		return spike;
	}
}

/** A small seeded generator (mulberry32) and Gaussian draws, for the gusts. */
function gaussians(seed: number) {
	let a = seed >>> 0;
	const uniform = () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	let spare: number | null = null;
	return () => {
		if (spare !== null) {
			const s = spare;
			spare = null;
			return s;
		}
		const u = 1 - uniform();
		const w = uniform();
		const r = Math.sqrt(-2 * Math.log(u));
		spare = r * Math.sin(2 * Math.PI * w);
		return r * Math.cos(2 * Math.PI * w);
	};
}

export type Ending = 'clean' | 'wall' | 'floor' | 'top';

/** One run through one course, advanced one step at a time. */
export class Run {
	readonly level: Level;
	readonly centres: number[];
	readonly lead: number[];
	readonly trail: number[];
	readonly tEnd: number;
	i = 0; // steps taken
	y = 0.5;
	v = 0;
	flaps = 0;
	score = 0;
	ending: Ending | null = null;
	private gust: (() => number) | null;
	private gustScale: number;

	constructor(level: number, index: number, gustSeed = 0) {
		this.level = LEVELS[level];
		this.centres = centres(level, index);
		const { n_walls, t_first, spacing, wall } = this.level;
		this.lead = Array.from({ length: n_walls }, (_, k) => t_first + k * spacing);
		this.trail = this.lead.map((t) => t + wall);
		this.tEnd = t_first + (n_walls - 1) * spacing + wall;
		this.gust = this.level.gust ? gaussians(SEEDS[index % COURSES_PER_LEVEL] * 7919 + gustSeed) : null;
		this.gustScale = this.level.gust * Math.sqrt(DT);
	}

	get t() {
		return this.i * DT;
	}

	private kc = 0; // walls passed at the current step: a cursor, since time only runs forward

	/** Walls whose trailing edge has passed at time t (numpy's searchsorted, side='right'), for t at or after the
	 * current step. */
	passed(t: number) {
		let k = this.kc;
		while (k < this.trail.length && this.trail[k] <= t) k++;
		return k;
	}

	/** The next wall's index (the one the flyer is in or heading for) at the current step. */
	get next() {
		this.kc = this.passed(this.t);
		return Math.min(this.kc, this.level.n_walls - 1);
	}

	/** How far below the next gap's centre the flyer is: what the player senses. */
	get e() {
		return this.centres[this.next] - this.y;
	}

	private finish(t: number, how: Ending) {
		this.score = Math.min(this.passed(t), this.level.n_walls);
		this.ending = how;
	}

	/** One step of DT. `flap` is the player's decision at the start of the step, made from e and v. */
	step(flap: boolean) {
		if (this.ending) return;
		const t = this.t;
		const k = (this.kc = this.passed(t));
		if (k >= this.level.n_walls) {
			this.finish(t, 'clean');
			return;
		}
		const cen = this.centres[k];
		if (flap) {
			this.v += DV;
			this.flaps += 1;
		}
		[this.y, this.v] = flight(this.y, this.v, DT);
		if (this.gust) this.v += this.gustScale * this.gust();
		const tn = t + DT;
		this.i += 1;
		const inside = this.lead[k] <= tn && tn <= this.trail[k];
		if (this.y <= 0) this.finish(tn, 'floor');
		else if (this.y >= 1) this.finish(tn, 'top');
		else if (inside && Math.abs(this.y - cen) > this.level.gap / 2) this.finish(tn, 'wall');
		else this.score = Math.min(this.passed(tn), this.level.n_walls);
	}
}

/** Plays a whole course with a neuron, headless: for the check script. Returns the run and the spike times. */
export function playNeuron(level: number, index: number, knobs: Knobs) {
	const run = new Run(level, index);
	const nrn = new Neuron(knobs);
	const spikes: number[] = [];
	while (!run.ending) {
		const t = run.t;
		const k = run.passed(t);
		const e = k < run.level.n_walls ? run.centres[k] - run.y : 0;
		const flap = k < run.level.n_walls && nrn.step(e, run.v, DT);
		if (flap) spikes.push(t);
		run.step(flap);
	}
	return { run, spikes };
}
