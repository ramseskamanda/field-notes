// The projects on the site, in the order the Projects page shows them. Each one is a private research repository whose
// finished posts, and the files they use, scripts/sync.ts copies into projects/<id>/. Nothing else of it is published.
//
// Each project keeps its own identity on its pages: its mark in the header, its favicon, and its live figure.

export interface Project {
	/** The URL segment and the folder under projects/. */
	id: string;
	title: string;
	tagline: string;
	/** For search results and link previews. */
	description: string;
	/** The paragraph under the title on the project's own page. */
	about: string;
	/** The research repository, relative to this one; only scripts/sync.ts reads it, never the build. */
	source: string;
	/** The header mark and favicon: the site's own spike, or System Zero's two pieces. */
	mark: 'spike' | 'pieces';
	/** The live figure beside the title, and on the project's card. */
	figure: 'board' | 'field';
}

export const PROJECTS: Project[] = [
	{
		id: 'system-zero',
		title: 'System Zero',
		tagline: 'AlphaZero meets System One',
		description: 'A research log: can a small, open System One model give AlphaZero-style self-play a head start?',
		about:
			'Can a small, open System One model give AlphaZero-style self-play a strong head start? This is a research log, written for anyone to read. I’m doing it for the sake of the science, and it marks my return to research after a six-year break. Each part ends in a post, published with its raw records whether the result is good or not.',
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
];

export const project = (id: string) => {
	const p = PROJECTS.find((p) => p.id === id);
	if (!p) throw new Error(`No project "${id}" in src/projects.ts`);
	return p;
};
