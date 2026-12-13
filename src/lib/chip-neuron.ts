// Part 6's live components: the equations they run, with the numbers sim/live_06.py exported from the SKY130 circuits
// (chip-live.json). Check 27 (sim/live_06.py --check, through scripts/chip-live-check.ts) holds these to ngspice: the
// transistor within 10% of its I_D over 1 pA-100 nA, the DPI neuron's f-I within 5%, Pavlov's weights within 2% of
// lambda on Part 1's protocol.
import data from './chip-live.json';

const K_B = 1.380649e-23;
const Q_E = 1.602176634e-19;
/** The thermal voltage at tC degrees Celsius (V). */
export const ut = (tC: number) => (K_B * (tC + 273.15)) / Q_E;

// ---------------------------------------------------------------- the transistor
export const TRANSISTOR = data.transistor;

/** nfet_01v8 (2/4 um) in saturation, by the EKV law fitted to ngspice: I_spec ln^2(1 + e^(kappa (V_GS - V_T0) / 2U_T)).
 * Below threshold this is I_spec e^(kappa (V_GS - V_T0) / U_T): the exponential. Temperature moves U_T, V_T0 (linearly)
 * and I_spec (as T^0.5). kappa can be overridden, to see what the slope does. */
export function drainCurrent(vgs: number, tC = 27, kappa: number = TRANSISTOR.kappa): number {
	const vt = TRANSISTOR.vt0 + TRANSISTOR.kvt * (tC - 27);
	const s = TRANSISTOR.ispec * Math.sqrt((tC + 273.15) / 300.15);
	const a = (kappa * (vgs - vt)) / (2 * ut(tC));
	const l = a > 40 ? a : Math.log1p(Math.exp(a));
	return s * l * l;
}

/** ngspice's curve at the nearest exported temperature: [V_GS, I_D] pairs. */
export function ngspiceCurve(tC: number): { t: number; points: [number, number][] } {
	const temps = Object.keys(TRANSISTOR.ngspice).map(Number);
	const t = temps.reduce((a, b) => (Math.abs(b - tC) < Math.abs(a - tC) ? b : a));
	return { t, points: (TRANSISTOR.ngspice as Record<string, [number, number][]>)[String(t)] };
}

// ---------------------------------------------------------------- the DPI neuron
export const DPI = data.dpi;
export const DT = 20e-6; // s: the neuron's step

export interface NeuronParams {
	tau: number;
	t_ref: number;
	u_spk: number;
	u_reset: number;
	rheobase: number;
	i_tau: number;
}

/** The DPI neuron's equation, (1 + 1/u) tau du/dt + u = I_in/I_tau - 1 with u = I_mem/I_th, stepped in y = ln u (u spans
 * 25 decades after a reset). A spike when u reaches u_spk; then u is held at u_reset for t_ref. */
export class DpiNeuron {
	y: number;
	hold = 0;
	constructor(readonly p: NeuronParams = DPI) {
		this.y = Math.log(p.u_reset);
	}
	reset() {
		this.y = Math.log(this.p.u_reset);
		this.hold = 0;
	}
	/** One step of DT with an input of x times the rheobase; true on a spike. */
	step(x: number): boolean {
		const p = this.p;
		if (this.hold > 0) {
			this.hold -= DT;
			return false;
		}
		const u = Math.exp(this.y);
		const uInf = (x * p.rheobase) / p.i_tau - 1;
		this.y += (DT * (uInf - u)) / (p.tau * (1 + u));
		if (this.y >= Math.log(p.u_spk)) {
			this.y = Math.log(p.u_reset);
			this.hold = p.t_ref;
			return true;
		}
		return false;
	}
	/** The membrane current over I_th. */
	get u(): number {
		return Math.exp(this.y);
	}
}

/** The steady firing rate at x times the rheobase (Hz): the mean interval after the first, from the reset state. */
export function dpiRate(x: number, p: NeuronParams = DPI, spikes = 6, tMax = 20): number {
	const n = new DpiNeuron(p);
	const times: number[] = [];
	for (let i = 0; i * DT < tMax && times.length < spikes; i++) if (n.step(x)) times.push(i * DT);
	if (times.length < 3) return 0;
	return (times.length - 2) / (times[times.length - 1] - times[1]);
}

/** Part 1's LIF formula: 1 / (t_ref + tau ln(x / (x - 1))), Part 1's own tau and t_ref. */
export const part1Rate = (x: number) => (x <= 1 ? 0 : 1 / (DPI.part1.t_ref + DPI.part1.tau * Math.log(x / (x - 1))));

// ---------------------------------------------------------------- Pavlov's neuron
export const PAVLOV = data.pavlov;
export const TAU_L = -1 / Math.log(1 - PAVLOV.alpha);
export const PERIOD = 2.5;
export const STIM = 1.0;

/** The DPI weight while the bell rings, in z = ln v (w = v / v_inf): toward lambda with food, toward 0 without. */
export function weightStep(w: number, food: boolean, dt: number): number {
	let z = Math.log(Math.max(w, 1e-300) * PAVLOV.v_inf);
	if (food) {
		const v = Math.exp(z);
		z += (dt * (PAVLOV.v_inf - v)) / (TAU_L * (1 + v));
	} else z -= dt / TAU_L;
	return Math.exp(z) / PAVLOV.v_inf;
}

/** The weight as the neuron sees it, through the readout's 1% compression at lambda. */
export const seen = (w: number) => (w * (1 + PAVLOV.u_ro)) / (1 + w * PAVLOV.u_ro);

/** Pavlov's neuron on the chip: sim/pavlov_model.py, step for step, plus a leak current on the weight's capacitor. The
 * leak pulls V_w down, and the weight is e^(-kappa V_w / U_T) up to a constant, so the weight creeps UP: by the 10-minute
 * hold's measured rate per femtoamp (journal 2026-12-13-pavlov-neuron). */
export class PavlovChip {
	neuron: DpiNeuron;
	w = PAVLOV.w0;
	leak = 0; // A
	constructor() {
		this.neuron = new DpiNeuron(PAVLOV);
	}
	reset() {
		this.neuron.reset();
		this.w = PAVLOV.w0;
	}
	step(bell: boolean, food: boolean): boolean {
		const x = (food ? PAVLOV.x_food : 0) + (bell ? PAVLOV.g * seen(this.w) : 0);
		const s = this.neuron.step(x);
		if (bell) this.w = weightStep(this.w, food, DT);
		if (this.leak > 0) this.w *= Math.exp((DT * PAVLOV.hold_rate_per_s * this.leak) / PAVLOV.hold_leak_A);
		return s;
	}
}

/** Part 1's protocol, trial by trial (1 s stimulus, then a 1.5 s gap), as sim/pavlov_model.py runs it: the weight after
 * each trial (of lambda) and the spikes during it. */
export function runProtocol(leak = 0): { weights: number[]; spikes: number[] } {
	const chip = new PavlovChip();
	chip.leak = leak;
	const weights: number[] = [];
	const spikes: number[] = [];
	for (const [bell, food] of PAVLOV.protocol) {
		let n = 0;
		for (let i = 0; i < Math.round(STIM / DT); i++) n += chip.step(!!bell, !!food) ? 1 : 0;
		for (let i = 0; i < Math.round((PERIOD - STIM) / DT); i++) chip.step(false, false);
		weights.push(chip.w);
		spikes.push(n);
	}
	return { weights, spikes };
}
