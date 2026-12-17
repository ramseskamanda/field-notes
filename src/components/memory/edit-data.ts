// The memory behind OneEdit.astro: one 16 x 16 grid of weights trained until it answers ten questions exactly, then pushed. Every
// question and every answer is a fixed random pattern of +1s and -1s, as in matrix-data.ts (Part 4). Questions about the same
// thing get similar patterns: that is what makes neighbours move. Changing a fact and erasing it are the same operation, a
// rank-one push that takes away the old answer and adds another ("Rome", or "I don't know") in proportion to its strength.
// Checked, and averaged over 2,000 random set-ups, by parts/07-writing-to-a-finished-model/check_edit.ts.
import { rng } from './matrix-data';
export const D = 16;
export const ANSWERS = ['Paris', '1889', 'French', 'Rome', 'London', 'Moscow', 'Agra', 'New York', 'Athens', 'I don’t know'];
export const NO_IDEA = 9;
export const ROME = 3;
// [question, index of its answer, how many of the 16 signs differ from the Eiffel Tower question; none = unrelated]
export const FACTS: [string, number, number?][] = [
	['The Eiffel Tower is in', 0, 0],
	['The Eiffel Tower opened in', 1, 3],
	['People near the Eiffel Tower speak', 2, 3],
	['The Louvre is in', 0, 5],
	['The Colosseum is in', 3],
	['Big Ben is in', 4],
	['The Kremlin is in', 5],
	['The Taj Mahal is in', 6],
	['The Statue of Liberty is in', 7],
	['The Acropolis is in', 8],
];
export interface Trained {
	keys: number[][];
	values: number[][];
	w: number[][];
	error: number;
}
export function train(seed: number): Trained {
	const r = rng(seed);
	const pattern = () => Array.from({ length: D }, () => (r() < 0.5 ? -1 : 1));
	const keys: number[][] = [];
	for (const [, , apart] of FACTS) {
		if (!apart) keys.push(pattern());
		else {
			const k = [...keys[0]];
			const order = k.map((_, i) => [r(), i] as const).sort((a, b) => a[0] - b[0]);
			for (let n = 0; n < apart; n++) k[order[n][1]] *= -1;
			keys.push(k);
		}
	}
	const values = ANSWERS.map(pattern);
	const w = Array.from({ length: D }, () => new Array(D).fill(0));
	let error = 1;
	for (let round = 0; round < 3000 && error > 1e-10; round++) {
		error = 0;
		keys.forEach((k, f) => {
			const y = answerTo(w, k);
			for (let i = 0; i < D; i++) {
				const miss = values[FACTS[f][1]][i] - y[i];
				error += miss * miss;
				for (let j = 0; j < D; j++) w[i][j] += (0.5 * miss * k[j]) / D;
			}
		});
	}
	return { keys, values, w, error };
}
const answerTo = (w: number[][], k: number[]) => w.map((row) => row.reduce((s, x, j) => s + x * k[j], 0));
/** Push fact 0 away from its old answer and towards answer `to`. A push of 1 replaces it exactly. */
export const push = (t: Trained, to: number, strength: number): number[][] =>
	t.w.map((row, i) => row.map((x, j) => x + (strength * (t.values[to][i] - t.values[FACTS[0][1]][i]) * t.keys[0][j]) / D));
/** Round every weight to one of five values, evenly spaced between the largest weight and its opposite. */
export function round5(w: number[][]): number[][] {
	const step = Math.max(...w.flat().map(Math.abs)) / 2;
	return w.map((row) => row.map((x) => Math.round(x / step) * step));
}
/** How well each answer matches when the memory is asked question f; 1 is a perfect match. */
export function scores(t: Trained, w: number[][], f: number): number[] {
	const y = answerTo(w, t.keys[f]);
	return t.values.map((v) => v.reduce((s, x, i) => s + x * y[i], 0) / D);
}
export const ranked = (s: number[]) => s.map((_, i) => i).sort((a, b) => s[b] - s[a]);
