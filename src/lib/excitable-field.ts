// The home page's live field: FitzHugh–Nagumo neurons on a square grid, each joined to its four neighbours by a
// resistor. One cell on its own sits at rest and fires once when kicked. Coupled, a kick becomes a wave that runs across
// the grid, and a wave with a free end curls up into a spiral that keeps turning.
//
//   du/dt = u − u³/3 − v + D·(sum of the four neighbours' u − 4u)
//   dv/dt = ε·(u + a − b·v)
//
// Explicit Euler on the grid, with no current through the edges. Pure numbers, no DOM: it runs the same in the page and
// in a test script.

export interface Params {
	a: number;
	b: number;
	eps: number;
	d: number;
}

export interface Field extends Params {
	n: number;
	u: Float32Array;
	v: Float32Array;
	lap: Float32Array;
	rand: () => number;
}

// A small seeded generator (mulberry32), so a given seed always starts the same field.
export function rng(seed: number) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function createField(n: number, p: Params, seed: number): Field {
	const f: Field = { n, ...p, u: new Float32Array(n * n), v: new Float32Array(n * n), lap: new Float32Array(n * n), rand: rng(seed) };
	// The resting point: Newton's method on the lone cell's two nullclines, u − u³/3 = v and v = (u + a)/b.
	let u = -1.2;
	for (let k = 0; k < 50; k++) u -= (u - u ** 3 / 3 - (u + p.a) / p.b) / (1 - u * u - 1 / p.b);
	f.u.fill(u);
	f.v.fill((u + p.a) / p.b);
	return f;
}

export function step(f: Field, dt: number, steps: number) {
	const { n, d, a, b, eps, u, v, lap } = f;
	for (let s = 0; s < steps; s++) {
		for (let y = 0; y < n; y++) {
			const row = y * n;
			const up = y > 0 ? row - n : row + n; // no-flux edge: the missing neighbour mirrors the one inside
			const down = y < n - 1 ? row + n : row - n;
			for (let x = 0; x < n; x++) {
				const i = row + x;
				const left = x > 0 ? i - 1 : i + 1;
				const right = x < n - 1 ? i + 1 : i - 1;
				lap[i] = u[left] + u[right] + u[up + x] + u[down + x] - 4 * u[i];
			}
		}
		for (let i = 0; i < u.length; i++) {
			const ui = u[i];
			const vi = v[i];
			u[i] = ui + dt * (ui - (ui * ui * ui) / 3 - vi + d * lap[i]);
			v[i] = vi + dt * eps * (ui + a - b * vi);
		}
	}
}

// Kicks every cell within radius r of (x, y), in grid units, to the top of a spike. A cell still recovering from its
// last spike (v well above rest) can't fire again yet, so it is left alone, as a real one would ignore the kick.
export function stimulate(f: Field, x: number, y: number, r: number) {
	const { n, u, v } = f;
	for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(n - 1, Math.ceil(y + r)); j++) {
		for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(n - 1, Math.ceil(x + r)); i++) {
			const k = j * n + i;
			if ((i - x) ** 2 + (j - y) ** 2 <= r * r && v[k] < 0) u[k] = Math.max(u[k], 1.6);
		}
	}
}

// Starts a spiral: a straight wavefront that stops partway across the grid, with recovering cells behind it so it can
// only run one way. Its free end curls round. The place and the turn come from the field's own generator.
export function seedSpiral(f: Field) {
	const { n, u, v, rand } = f;
	const cx = n * (0.3 + 0.4 * rand());
	const cy = n * (0.3 + 0.4 * rand());
	const angle = rand() * 2 * Math.PI;
	const [c, s] = [Math.cos(angle), Math.sin(angle)];
	const width = Math.max(2, n / 18); // the front's thickness and the recovering band behind it, in cells
	for (let y = 0; y < n; y++) {
		for (let x = 0; x < n; x++) {
			const along = (x - cx) * c + (y - cy) * s; // across the front
			const side = -(x - cx) * s + (y - cy) * c; // along the front; it exists on one side only
			if (side < 0) continue;
			const k = y * n + x;
			if (along >= 0 && along < width) u[k] = 1.6;
			else if (along < 0 && along > -3 * width) v[k] = 1.2;
		}
	}
}

// The share of cells that are firing (u above zero).
export function activity(f: Field) {
	let firing = 0;
	for (let i = 0; i < f.u.length; i++) if (f.u[i] > 0) firing++;
	return firing / f.u.length;
}
