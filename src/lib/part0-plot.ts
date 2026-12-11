// Small plotting helpers for Part 0's live figures (StageTest, FaultGallery, ToleranceDots). The figures are drawn at
// build time from site/src/lib/part0-figures.json, which sim/export_figures_00.py writes from the saved runs' CSVs.
// Each figure is drawn twice, wide (about 640 units, desktop) and narrow (about 360 units, phones), and the page shows
// one, so labels stay at 11 px or more on a 375 px phone without being oversized on a desktop.

export type Scale = (v: number) => number;

export function scale(d0: number, d1: number, r0: number, r1: number): Scale {
	return (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

/** An SVG path through (xs[i], ys[i]), with points that land on the same pixel column merged. */
export function linePath(xs: number[], ys: number[], sx: Scale, sy: Scale): string {
	let d = '';
	let last = '';
	for (let i = 0; i < xs.length; i++) {
		const x = sx(xs[i]).toFixed(1);
		const y = sy(ys[i]).toFixed(1);
		const p = `${x},${y}`;
		if (p === last) continue;
		d += (d ? 'L' : 'M') + p;
		last = p;
	}
	return d;
}

/** Tick values from a to b every `step`, without floating-point dust. */
export function ticks(a: number, b: number, step: number): number[] {
	const out: number[] = [];
	for (let k = Math.ceil(a / step - 1e-9); k * step <= b + 1e-9; k++) out.push(+(k * step).toFixed(6));
	return out;
}

/** "0.5" not "0.50", "12" not "12.0". */
export function fmt(v: number, digits = 1): string {
	return (+v.toFixed(digits)).toString();
}
