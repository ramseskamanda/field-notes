// The memory behind FactsInOneMatrix.astro: a linear associative memory (Anderson 1972; Kohonen 1972). Every fact is a
// key (a country) and a value (its capital), each a fixed random pattern of +1s and -1s, D long. Storing a fact adds the
// outer product of its value and key to one D x D matrix of weights; asking multiplies the matrix by a key and names
// the capital whose pattern matches the result best. Checked by parts/04-memory-in-the-weights/check_matrix.ts.
export const D = 16; // so the whole memory is 256 weights
export const FACTS: [string, string][] = [
	['France', 'Paris'], ['Japan', 'Tokyo'], ['Kenya', 'Nairobi'], ['Peru', 'Lima'],
	['Norway', 'Oslo'], ['Egypt', 'Cairo'], ['Cuba', 'Havana'], ['Nepal', 'Kathmandu'],
	['Spain', 'Madrid'], ['Italy', 'Rome'], ['Greece', 'Athens'], ['Portugal', 'Lisbon'],
	['Austria', 'Vienna'], ['Poland', 'Warsaw'], ['Hungary', 'Budapest'], ['Finland', 'Helsinki'],
	['Sweden', 'Stockholm'], ['Denmark', 'Copenhagen'], ['Ireland', 'Dublin'], ['Iceland', 'Reykjavik'],
	['Belgium', 'Brussels'], ['Romania', 'Bucharest'], ['Bulgaria', 'Sofia'], ['Croatia', 'Zagreb'],
	['Turkey', 'Ankara'], ['Iran', 'Tehran'], ['Iraq', 'Baghdad'], ['Jordan', 'Amman'],
	['Lebanon', 'Beirut'], ['Qatar', 'Doha'], ['India', 'New Delhi'], ['China', 'Beijing'],
	['Thailand', 'Bangkok'], ['Vietnam', 'Hanoi'], ['Mongolia', 'Ulaanbaatar'], ['South Korea', 'Seoul'],
	['Canada', 'Ottawa'], ['Mexico', 'Mexico City'], ['Chile', 'Santiago'], ['Argentina', 'Buenos Aires'],
	['Uruguay', 'Montevideo'], ['Colombia', 'Bogotá'], ['Ecuador', 'Quito'], ['Ghana', 'Accra'],
	['Senegal', 'Dakar'], ['Ethiopia', 'Addis Ababa'], ['Morocco', 'Rabat'], ['Tunisia', 'Tunis'],
];
export const UNKNOWN = 'Atlantis'; // a key that is never stored

// mulberry32, so that every visitor gets the same patterns
export function rng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const pattern = (r: () => number, d: number) => Array.from({ length: d }, () => (r() < 0.5 ? -1 : 1));

export interface Memory {
	keys: number[][]; // one per fact, then one for UNKNOWN
	values: number[][];
	w: number[][]; // w[row][column]: row = value unit, column = key unit
}
export function blank(seed: number, n = FACTS.length, d = D): Memory {
	const r = rng(seed);
	const keys = Array.from({ length: n + 1 }, () => pattern(r, d));
	const values = Array.from({ length: n }, () => pattern(r, d));
	return { keys, values, w: Array.from({ length: d }, () => new Array(d).fill(0)) };
}
/** Show the memory fact f once (or `times` times). */
export function store(m: Memory, f: number, times = 1): void {
	const d = m.w.length;
	for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) m.w[i][j] += times * m.values[f][i] * m.keys[f][j];
}
/** How well each answer matches when asked with key q; 1 is what one stored fact alone would give. */
export function ask(m: Memory, q: number): number[] {
	const d = m.w.length;
	const y = m.w.map((row) => row.reduce((s, x, j) => s + x * m.keys[q][j], 0));
	return m.values.map((v) => v.reduce((s, x, i) => s + x * y[i], 0) / (d * d));
}
export const best = (scores: number[]) => scores.indexOf(Math.max(...scores));
