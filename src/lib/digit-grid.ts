// Part 8's grid of 640 memristors, as sim/digit_grid.py works it out: 64 lines in, ten out, each memristor a conductance in microsiemens
// between 10 and 100. A lit pixel puts 0.25 V on its line; every output adds up the currents, and the largest wins.
import data from './digit-grid.json';

export const PIXELS = 64;
export const OUTPUTS = 10;
const VOLTS = 0.25;
const DEAD = 10; // uS: a dead memristor sits at the bottom of the range

export const trained = Float64Array.from(data.g); // [pixel * 10 + output]
const bias = data.bias;
const bytes = Uint8Array.from(atob(data.digits), (c) => c.charCodeAt(0));
export const labels = data.labels;
export const count = labels.length;

/** The 64 cells of test digit n: 1 is lit. */
export function digit(n: number): Uint8Array {
	const out = new Uint8Array(PIXELS);
	for (let p = 0; p < PIXELS; p++) out[p] = (bytes[n * 8 + (p >> 3)] >> (7 - (p & 7))) & 1;
	return out;
}

/** A small seeded generator (mulberry32), so that the same grid comes back for the same seed. */
export function random(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** The grid with every memristor wrong by up to `error` (0 to 1) and a share `dead` stuck at the bottom. The same seed keeps each
 *  memristor's luck, so moving a slider makes the same grid better or worse. */
export function spoil(error: number, dead: number, seed: number): Float64Array {
	const r = random(seed);
	const g = new Float64Array(trained.length);
	for (let i = 0; i < g.length; i++) {
		const off = 2 * r() - 1;
		const luck = r();
		g[i] = luck < dead ? DEAD : trained[i] * (1 + error * off);
	}
	return g;
}

/** The ten output currents in microamperes, biases included. */
export function currents(g: Float64Array, lit: Uint8Array): number[] {
	const out = bias.map((b) => VOLTS * b);
	for (let p = 0; p < PIXELS; p++) if (lit[p]) for (let d = 0; d < OUTPUTS; d++) out[d] += VOLTS * g[p * OUTPUTS + d];
	return out;
}

export const winner = (amps: number[]): number => amps.indexOf(Math.max(...amps));

const all = Array.from({ length: count }, (_, n) => digit(n));

/** How many of the test digits this grid names rightly. */
export function score(g: Float64Array): number {
	let right = 0;
	for (let n = 0; n < count; n++) if (winner(currents(g, all[n])) === Number(labels[n])) right++;
	return right;
}
