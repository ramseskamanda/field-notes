// Part 9: part 1's neuron given the signal that a real human neuron was given, as sim/real_neuron.py works it out: a leak, a threshold, a
// reset, a rest, and a threshold that may jump after each spike. Everything is in units of the resting threshold.
import data from './real-neuron.json';

export const SECONDS = data.seconds;
export const NEURON: number[][] = data.neuron;
export const STRETCH = data.start;
export type Part = keyof typeof data.start;
/** The scores of the two models as fitted, from the full-rate signal; the page's own, from a signal in milliseconds, are within 0.002. */
export const GRADED: { plain: number; jump: number } = data.graded;
const DT = 1e-4;

const decode = (s: string) => new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
/** The current in picoamperes, one value for each millisecond of a stretch. */
export const CURRENT = Object.fromEntries(Object.entries(data.current).map(([k, v]) => [k, Float64Array.from(decode(v), (q) => q / 100)])) as Record<Part, Float64Array>;

/** Spike times in seconds. `nudge` makes the threshold that much higher, as a share. */
export function model(jumps: boolean, nudge = 0): number[] {
	const [smallest, tau, rest, size = 0, settles = 1] = jumps ? data.jump : data.plain;
	const i0 = smallest * (1 + nudge);
	const a = DT / (tau / 1000);
	const hold = Math.max(1, Math.round(rest / 1000 / DT));
	const fade = Math.exp(-DT / (settles / 1000));
	const out: number[] = [];
	let up = 0;
	let last = 0;
	for (const part of Object.keys(STRETCH) as Part[]) {
		const now = STRETCH[part];
		up *= Math.exp(-(now - last) / (settles / 1000));
		const i = CURRENT[part];
		let v = 0;
		let wait = 0;
		const n = i.length * 10;
		for (let k = 0; k < n; k++) {
			up *= fade;
			if (wait > 0) {
				wait--;
				continue;
			}
			// between two samples, a millisecond apart and each the mean of its millisecond, a straight line
			const x = Math.max(0, Math.min(i.length - 1, (k + 0.5) / 10 - 0.5));
			const j = Math.floor(x);
			const now_i = i[j] + (x - j) * ((i[j + 1] ?? i[j]) - i[j]);
			v += a * (now_i / i0 - v);
			if (v > 1 + up) {
				out.push(now + k * DT);
				v = 0;
				wait = hold;
				up += size;
			}
		}
		last = now + i.length / 1000;
	}
	return out;
}

const BIN = 1e-3;
const WIDE = 0.01 / BIN;
function smooth(times: number[], pad = 0): Float64Array {
	const n = Math.round(SECONDS / BIN) + 2 * pad;
	const y = new Float64Array(n);
	let sum = 0;
	for (let k = -5 * WIDE; k <= 5 * WIDE; k++) sum += Math.exp((-k * k) / (2 * WIDE * WIDE));
	for (const t of times) {
		const c = Math.floor(t / BIN) + pad;
		for (let k = -5 * WIDE; k <= 5 * WIDE; k++) if (c + k >= 0 && c + k < n) y[c + k] += Math.exp((-k * k) / (2 * WIDE * WIDE)) / sum;
	}
	return y;
}
const variance = (y: Float64Array) => {
	let s = 0;
	let q = 0;
	for (const v of y) {
		s += v;
		q += v * v;
	}
	return q / y.length - (s / y.length) ** 2;
};
function shared(a: Float64Array, b: Float64Array): number {
	const d = variance(a.map((v, k) => v - b[k]));
	const s = variance(a) + variance(b);
	return d === 0 ? 1 : (s - d) / s;
}
const real = NEURON.map((r) => smooth(r));
const mean = real[0].map((_, k) => real.reduce((s, r) => s + r[k], 0) / real.length);
const itself = real.reduce((s, r) => s + shared(r, mean), 0) / real.length;

/** The share of what the neuron repeats that a spike train explains (Teeter et al. 2018). */
export function explained(times: number[]): number {
	if (!times.length) return 0;
	const m = smooth(times);
	return real.reduce((s, r) => s + shared(r, m), 0) / real.length / itself;
}
