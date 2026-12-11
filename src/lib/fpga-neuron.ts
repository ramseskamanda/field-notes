// Part 5's neurons in fixed point, for the page: a port of the golden model (sim/fpga_golden.py: lif_run, lif_period
// and pavlov_run), which the Verilog equals at every step. scripts/fpga-neuron-check.ts checks this port against the
// golden model's step-by-step traces (journal 2026-12-11-fpga-live).
//
// Numbers are JavaScript doubles holding whole numbers, exact below 2^53 (the largest here is about 2^37). JavaScript's
// >> works on 32 bits, so every shift is a division by a power of two, rounded down or to nearest as the hardware does.

export const F = 20; // fraction bits of the membrane (the design)
export const K = 10; // dt / tau = 2^-K: dt = 100 ms / 1024
export const N_REF = 102; // refractory steps, 9.961 ms
export const TAU = 0.1; // s
export const THETA = 2.5; // V: the membrane is counted in thresholds
export const DT = TAU / 2 ** K; // s
// Part 1's LIF circuit, for its formula (journal 2026-12-05-tier-a-circuits)
export const PART1 = { tau: 0.1, theta: 2.5004, tRef: 10.005e-3 };

export type Rounding = 'down' | 'nearest';

/** x / 2^k as the hardware rounds it: 'down' is an arithmetic shift, 'nearest' adds half first (ties go up). */
export const shiftRound = (x: number, k: number, r: Rounding) =>
	r === 'down' ? Math.floor(x / 2 ** k) : Math.floor((x + 2 ** (k - 1)) / 2 ** k);

// ---------------------------------------------------------------- Stage A: the LIF

export interface LifOpts {
	f?: number; // fraction bits
	k?: number; // dt / tau = 2^-k
	nRef?: number;
	rounding?: Rounding;
}

/** The LIF from a reset, at a constant drive d (in thresholds), for `steps` steps. As golden lif_run with widths off. */
export function lifRun(d: number, steps: number, o: LifOpts = {}) {
	const f = o.f ?? F;
	const k = o.k ?? K;
	const nRef = o.nRef ?? N_REF;
	const r = o.rounding ?? 'down';
	const one = 2 ** f;
	const D = Math.round(d * one);
	const u = new Float64Array(steps);
	const ref = new Int32Array(steps);
	const spike = new Uint8Array(steps);
	let uu = 0;
	let rr = 0;
	for (let i = 0; i < steps; i++) {
		let s = 0;
		if (rr) rr--;
		else {
			const nxt = uu + shiftRound(D - uu, k, r);
			if (nxt >= one) {
				uu = 0;
				rr = nRef;
				s = 1;
			} else uu = nxt;
		}
		u[i] = uu;
		ref[i] = rr;
		spike[i] = s;
	}
	return { u, ref, spike };
}

/** Steps between spikes at a constant drive d (thresholds), or null if it never fires (as golden lif_period). */
export function lifPeriod(d: number, o: LifOpts = {}): number | null {
	const f = o.f ?? F;
	const k = o.k ?? K;
	const r = o.rounding ?? 'down';
	const one = 2 ** f;
	const D = Math.round(d * one);
	let u = 0;
	for (let n = 1; n <= 40 * 2 ** k; n++) {
		u += shiftRound(D - u, k, r);
		if (u >= one) return (o.nRef ?? N_REF) + n;
	}
	return null;
}

/** Part 1's LIF formula, its circuit's constants; d is R I in thresholds of 2.5 V. 0 below rheobase. */
export function part1Rate(d: number) {
	const ri = d * THETA;
	return ri > PART1.theta ? 1 / (PART1.tRef + PART1.tau * Math.log(ri / (ri - PART1.theta))) : 0;
}

// ---------------------------------------------------------------- Stage B: Pavlov's neuron

export const FW = 24; // the weight's fraction bits (the design)
const K_L = 349; // dt / tau_L = 349 / 2^24
const G_F = 12412; // R_m / R_food, 12 fraction bits
const G_S = 18450; // R_m / (R_syn + R_on), 12 fraction bits
const V_D = 174860; // a diode's drop, 0.4169 V, F fraction bits
const LAM_U = 2 * 2 ** F; // lambda = 5 V = 2 thresholds
const U_MAX = 2 ** 24 - 1; // the 25-bit membrane path's input limit
const U_MIN = -(2 ** 24);

/** Pavlov's neuron, one step at a time, as golden pavlov_run (fw: the weight's fraction bits; the design is 24). */
export class Pavlov {
	u = 0;
	ref = 0;
	spike = 0;
	w = 0;
	readonly lamW: number;
	constructor(
		readonly fw = FW,
		readonly wRounding: Rounding = 'nearest',
	) {
		this.lamW = 2 * 2 ** fw;
	}
	reset() {
		this.u = this.ref = this.spike = this.w = 0;
	}
	/** The weight in volts. */
	get weightV() {
		return (this.w / 2 ** this.fw) * THETA;
	}
	/** The membrane in volts. */
	get membraneV() {
		return (this.u / 2 ** F) * THETA;
	}
	/** Sets the weight from volts (a preload, like the testbench's). */
	setWeightV(v: number) {
		this.w = Math.round((v / THETA) * 2 ** this.fw);
	}
	step(bell: boolean, food: boolean) {
		// the weight's next value, from this step's w
		let wNext = this.w;
		if (bell) {
			const err = (food ? this.lamW : 0) - this.w;
			wNext = this.w + shiftRound(err * K_L, 24, this.wRounding);
		}
		// the membrane, from this step's u and w
		if (this.ref) {
			this.ref--;
			this.spike = 0;
		} else {
			const u = this.u;
			const wU = this.fw >= F ? Math.floor(this.w / 2 ** (this.fw - F)) : this.w * 2 ** (F - this.fw);
			const xF = LAM_U - V_D - u;
			const xS = wU - V_D - u;
			const tF = food && xF > 0 ? xF : 0;
			const tS = bell && xS > 0 ? xS : 0;
			const drive = Math.floor((G_F * tF + G_S * tS) / 4096);
			const d = Math.min(U_MAX, Math.max(U_MIN, drive));
			const nxt = u + Math.floor((d - u) / 2 ** K);
			if (nxt >= 2 ** F) {
				this.u = 0;
				this.ref = N_REF;
				this.spike = 1;
			} else {
				this.u = nxt;
				this.spike = 0;
			}
		}
		this.w = wNext;
	}
}

/** Part 1's protocol: 5 bells alone, 5 food alone, 10 bell + food, 15 bells alone; a trial every 2.5 s, each 1 s. */
export const PROTOCOL: [string, boolean, boolean][] = [
	...Array(5).fill(['pre: bell alone', true, false]),
	...Array(5).fill(['pre: food alone', false, true]),
	...Array(10).fill(['acquisition: bell + food', true, true]),
	...Array(15).fill(['extinction: bell alone', true, false]),
];
export const STEPS_S = 2 ** K * 10; // 10,240 steps a second
export const START = Math.round(0.5 * STEPS_S);
export const PERIOD = Math.round(2.5 * STEPS_S);
export const ON = STEPS_S;

/** The bell and food at step i of Part 1's protocol (step 0 is the first after the reset). */
export function protocolAt(i: number): [boolean, boolean] {
	if (i < START) return [false, false];
	const k = Math.floor((i - START) / PERIOD);
	if (k >= PROTOCOL.length || (i - START) % PERIOD >= ON) return [false, false];
	return [PROTOCOL[k][1], PROTOCOL[k][2]];
}
export const PROTOCOL_STEPS = START + PERIOD * PROTOCOL.length;
