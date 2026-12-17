// The spacing model behind Spacing.astro: Pavlik & Anderson 2005, Cognitive Science 29:559-586,
// doi:10.1207/s15516709cog0000_14, Eqs. 2, 4 and 5, with the parameters fitted to their own experiment (Table 1).
// 40 people learned Japanese-English word pairs and came back after 1 or 7 days. Checked in research/15, items 3-4;
// run `bun parts/03-working-memory-and-forgetting/check_spacing.ts` to check this file against the paper's example.
export const A = 0.177; // decay of a first practice
export const C = 0.217; // how much more a practice decays when the word was still fresh
export const TAU = -0.704; // recall threshold
export const S = 0.255; // noise
export const H = 0.025; // time between sittings counts 1/40 as much as time within one
export const SITTING_GAP = 300; // seconds between practices on the same day (our choice: five minutes)
export const DAY = 86400 * H; // one day between sittings, in the model's seconds

/** Recall after practices separated by `gaps`, tested `delay` after the last one; all in the model's seconds. */
export function recall(gaps: number[], delay: number): number {
	const t = [0];
	for (const g of gaps) t.push(t[t.length - 1] + g);
	const d: number[] = [];
	const activation = (now: number, k: number) => {
		let sum = 0;
		for (let i = 0; i < k; i++) sum += (now - t[i]) ** -d[i];
		return Math.log(sum);
	};
	t.forEach((ti, i) => d.push(i === 0 ? A : C * Math.exp(activation(ti, i)) + A));
	return 1 / (1 + Math.exp((TAU - activation(t[t.length - 1] + delay, t.length)) / S));
}

/** Recall `delayDays` after the last of the practices on these days. Same-day practices are SITTING_GAP apart. */
export function recallAfter(days: number[], delayDays: number): number {
	const s = [...days].sort((a, b) => a - b);
	const gaps = s.slice(1).map((d, i) => (d === s[i] ? SITTING_GAP : (d - s[i]) * DAY));
	return recall(gaps, delayDays * DAY);
}
