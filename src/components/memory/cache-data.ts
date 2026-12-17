// The numbers behind CacheCalculator.astro: how many bytes a model keeps for every token it has read (its KV cache), and
// the size of its released weights. Shapes are from each model's published config.json, formulas and file sizes from
// research/23, items 1 and 2. Ordinary attention keeps a key and a value per layer and per key-value head, 2 bytes a
// number. Checked by parts/05-memory-in-the-context/check_cache.ts.
export interface Model {
	name: string;
	window: number; // the longest context the maker states, in tokens
	weights: number; // bytes of the released weights file
	perToken: number; // cache bytes per token, growing without limit
	capped?: { perToken: number; tokens: number }; // cache bytes per token that stop growing after so many tokens
	fixed?: number; // bytes that don't depend on the length
}
const KV = (layers: number, heads: number, dim: number) => 2 * layers * heads * dim * 2;
export const MODELS: Model[] = [
	{ name: 'Llama 3.1 8B', window: 131072, weights: 16.06e9, perToken: KV(32, 8, 128) },
	{ name: 'Llama 3.1 70B', window: 131072, weights: 141.11e9, perToken: KV(80, 8, 128) },
	// 10 layers keep everything; the other 52 keep only the last 1,024 tokens
	{ name: 'Gemma 3 27B', window: 131072, weights: 54.86e9, perToken: KV(10, 16, 128), capped: { perToken: KV(52, 16, 128), tokens: 1024 } },
	// one compressed latent of 512 + 64 numbers per layer; weights released at 8 bits
	{ name: 'DeepSeek-V3', window: 131072, weights: 688.59e9, perToken: (512 + 64) * 61 * 2 },
	// only 10 of 40 layers keep a cache; the rest carry a state of fixed size (Yadav et al. 2026, arXiv:2612.17856)
	{ name: 'Qwen4 35B', window: 1048576, weights: 113.65e9, perToken: KV(10, 2, 256) + 320, fixed: 60 * 2 ** 20 },
	// tokens merged by 4 in 30 layers and by 128 in 31, stored in mixed precision (our derivation, research/23, 2a)
	{ name: 'DeepSeek-V4-Pro', window: 1048576, weights: 864.7e9, perToken: (30 / 4) * (576 + 64) + (31 / 128) * 576, capped: { perToken: 61 * 576, tokens: 128 } },
];
export const cacheBytes = (m: Model, tokens: number) =>
	m.perToken * tokens + (m.capped ? m.capped.perToken * Math.min(tokens, m.capped.tokens) : 0) + (m.fixed ?? 0);
export const GB = 1e9;
