// The projects, in the order the Projects page shows them.

export interface Project {
	/** URL segment and folder under projects/. */
	id: string;
	title: string;
	tagline: string;
	description: string;
	about: string;
	/** The project's repository, relative to this one; read only by `bun run sync`. */
	source: string;
	mark: 'spike' | 'pieces' | 'loop' | 'bits' | 'arm' | 'knot';
	figure: 'board' | 'field' | 'wiring' | 'squeeze' | 'twitch' | 'recall';
}

export const PROJECTS: Project[] = [
	{
		id: 'system-zero',
		title: 'System Zero',
		tagline: 'AlphaZero meets System One',
		description: 'A research log: can a small, open System One model give AlphaZero-style self-play a head start?',
		about:
			'Can a small, open System One model give AlphaZero-style self-play a strong head start? This is a research log, written for anyone to read. I’m doing it for the sake of the science, and it marks my return to research after six years building companies. Each part ends in a post, published with its raw records whether the result is good or not.',
		source: '../system-zero',
		mark: 'pieces',
		figure: 'board',
	},
	{
		id: 'breadboard-brain',
		title: 'Breadboard Brain',
		tagline: 'Shrink, shrank, shrunk',
		description:
			'Neuron and synapse models from the research literature, explained in plain words and built as circuits: first on a breadboard, then smaller and smaller.',
		about:
			'Each part takes a neuron or synapse model from the research literature, explains it in plain words and pictures, and builds it as a circuit you can play with in your browser. It starts on a breadboard, then shrinks: from discrete parts to integrated circuits, to custom silicon, to the synaptic devices in today’s labs. The series is written as teaching material, for anyone getting into the field.',
		source: '../breadboard-brain',
		mark: 'spike',
		figure: 'field',
	},
	{
		id: 'continuous-learning',
		title: 'Continuous Learning',
		tagline: 'Where a system keeps learning after it ships',
		description:
			'Where can a system keep learning after it ships? In its weights, its state, its wiring, or the scaffold around a frozen model. Each part measures one.',
		about:
			'Almost every model you talk to stopped learning the day it shipped. This series asks where a system could keep learning after it ships, and what each place costs: in its weights, in its state while it runs, in its wiring, and in the scaffold around a frozen model. Each part runs a small experiment on a laptop and ends in a post.',
		source: '../continuous-learning',
		mark: 'loop',
		figure: 'wiring',
	},
	{
		id: 'every-bit-counts',
		title: 'Every Bit Counts',
		tagline: 'How models are made smaller, one technique at a time',
		description:
			'How are language models made smaller? One technique at a time, from “why not just gzip it?” to models stored below one bit per weight, each measured on the same small open model and added to one chart of accuracy against bytes.',
		about:
			'How are language models made smaller? This series takes the techniques one at a time, from “why not just gzip it?” to models stored below one bit per weight. Each part explains one technique in plain words and with its maths, measures it on the same small open model and the same test, and adds its points to one shared chart: accuracy against bytes. Side questions get short posts of their own.',
		source: '../every-bit-counts',
		mark: 'bits',
		figure: 'squeeze',
	},
	{
		id: 'mechanical-muscles',
		title: 'Mechanical Muscles',
		tagline: 'From fibres to growth',
		description:
			'How do muscles work, why can’t we build one, and what could we build instead? From the nerve impulse to force and growth, then a century of artificial muscles.',
		about:
			'A muscle pulls with a few tenths of a megapascal, runs for a billion cycles, repairs itself and grows stronger with use, and the same machinery threads a needle and lifts a suitcase. This series takes it apart in three parts: how muscles work, from the molecule up; how we have tried to copy them, and why machines still move with motors and gearboxes; and something new, designed once the first two are done.',
		source: '../mechanical-muscles',
		mark: 'arm',
		figure: 'twitch',
	},
	{
		id: 'memory',
		title: 'Memory',
		tagline: 'Is it RAM or SSDs up there?',
		description:
			'How does a brain remember, and how does a language model? From synapses and sleep to weights, context windows and memory features, and whether a computer’s RAM and SSD describe either.',
		about:
			'A computer keeps a small, fast memory that forgets when the power goes, and a large, slow one that lasts. Is a brain built the same way? Is a language model? This series goes deep on how brains remember, from the synapse to sleep to forgetting on purpose; then holds frontier language models up against them, in their weights, their context window and the stores bolted onto them; and ends by testing the metaphor in its title.',
		source: '../ram-or-ssds',
		mark: 'knot',
		figure: 'recall',
	},
];

export const project = (id: string) => {
	const p = PROJECTS.find((p) => p.id === id);
	if (!p) throw new Error(`No project "${id}" in src/projects.ts`);
	return p;
};
