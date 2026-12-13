---
title: "Learning in the scaffold"
description: "Can a system improve while its model stays frozen, by changing only the code around it? Replaying recorded searches does improve it. But replay overrates what it picks, and on two of three tasks it ended worse than never changing anything."
date: 2026-12-12
part: 4
draft: false
---

# Learning in the scaffold

*Continuous Learning, part 4. December 2026.*

**Short answer: yes, but replay grades its own choices too generously.** Dream-RSI, a 2026 system from Google and collaborators, improves an AI coding agent without touching its model. It rewrites only the small program that decides which attempts the agent makes. It tests each rewrite by replaying searches the agent already recorded, and keeps the best one. I rebuilt that loop in a simulated world where every policy's true value is known. Replay worked: by the fifth round its policy was clearly better than the starting one and spent 5× fewer calls. But the policies it picked were worse than replay said, on average by about a third of the improvement it could have made, and nearly all of that error came from picking the luckiest-looking candidate, not from what the recordings left out. Two simple fixes did better, and so did a plain model that guesses what was never recorded. On two harder variants of the world, replay ended worse than never changing the policy at all.

## Where part 3 left off

[Part 3](./03-wiring.mdx) taught networks a stream of tasks by changing which of their neurons connect. Giving each task neurons of its own, then freezing them, stopped forgetting. Each of the first three parts changed something inside a network: its weights, its state, its wiring.

This part leaves the network alone. The model stays frozen, exactly as shipped. What learns is the code around it: the scaffold that decides what to ask the model, how often, and when to stop. Many AI products already work this way: a frozen model inside a harness of prompts, tools and search. If the harness can improve itself from experience, the product learns without anyone retraining the model.

## Dream-RSI

[Dream-RSI](https://arxiv.org/abs/2609.14858) (Zheng et al., 2026) uses a coding agent to search for better programs: a faster solver, a better mathematical construction, a faster GPU kernel. The agent proposes a program, scores it and refines it, and its attempts form a tree. Each branch starts from the initial program and is refined attempt by attempt. A small *exploration policy* decides which branches to open or continue, how many attempts to run at once, and when to stop.

Dream-RSI improves only that policy. Each round, the current policy drives a real search, and the finished tree is saved. Then, offline, a second agent writes new versions of the policy, and each version is *replayed* on every saved tree. Replay walks the recorded tree as if the version were in charge, revealing the outcomes the agent recorded for the attempts it chooses, without calling the agent again. The paper calls this dreaming, after model-based reinforcement learning. The version with the best average replay score drives the next real round. The model, the evaluator and the agent never change.

What the paper reports, read carefully:

- **Against its own fixed baseline**, the same agent and budget with the policy never changed, Dream-RSI's Lasso solver ran faster on average with 1.74× fewer agent calls (317 against 550, Gemini 3.1 Pro). The headline "up to 162×" is against a different system on a different model, as the paper's second version says itself.
- **The average hides the datasets.** With Gemini 3.1 Pro, the solver was faster than the fixed baseline on 1 of 6 held-out datasets, the one large enough to dominate the average, as the paper's second version says itself. By the geometric mean of its table, which the paper doesn't report, it was about 13% slower. With Gemini 3.7 Flash it was faster on 5 of 6, by about 8% on the same measure (6.6% on the paper's average).
- **On the math tasks** the gains are in the third decimal place or smaller, and on one task Dream-RSI is slightly worse than its fixed baseline.
- **Each configuration appears to be a single run**, with no repeated runs and no confidence intervals.

None of this makes the idea wrong. It makes it hard to tell, from the paper, how much of the improvement is real. That is what a world with known answers can check.

## Two ways replay can mislead

**The blind spot.** Replay can only reveal what was recorded. In Dream-RSI's [code](https://github.com/google-research/dream-rsi), the only legal moves in replay are recorded ones. A version that would search wider or deeper than the recorded search is scored as if the unrecorded part didn't exist. It doesn't pay for those attempts, and it doesn't find what they would have found.

**The winner's curse.** The version chosen is the best of several on the same few trees that scored it. Even if every score were unbiased, the highest one is probably lucky: the [optimizer's curse](https://doi.org/10.1287/mnsc.1050.0451). The paper notes that the new policy is never worse than the current one in average replay score. That holds by construction on those trees, not on the next real round.

Both are known problems in general. In 2026, the winner's curse was [measured in self-improving language-model loops](https://arxiv.org/abs/2610.09239), and an [audit of 114 self-improvement studies](https://arxiv.org/abs/2610.27610) shows that the false gain of a loop that learns nothing grows with the number of candidates scored. Choosing on held-out data is [the usual fix](https://arxiv.org/abs/2606.28374), and one recent system that reuses Dream-RSI's replay [pays to fill in what the record is missing](https://arxiv.org/abs/2612.12718). But I found no one who had measured how much Dream-RSI's replay misleads, or split its error into these two parts.

There is a third issue this part leaves out. Dream-RSI's agents read each other's attempts before making their own, so a recorded outcome depends on which other branches existed. Replaying a policy that would have pruned them isn't faithful even inside the record. Someone [raised this on the paper's repository](https://github.com/zhengkid/Dream-RSI/issues/7) in October; it had no reply when I checked in December. In the world below, outcomes don't depend on other branches, so the blind spot measured here understates the real system's.

## The experiment

**The world.** A simulated version of the search, cheap enough to run thousands of times. Each branch has its own starting quality and its own rate of improvement. Every attempt adds noise, one in five fails outright, and each refinement improves less than the one before. The initial program scores 0. A good branch refined ten times reaches about 3, a poor one stays below 0. As in the paper's Lasso setting, a search has 10 workers and up to 11 attempts on a branch, so at most 110 attempts, and its score is the best program it finds minus a charge of 0.01 per attempt. The charge makes attempts worth something without making them everything.

Every outcome in a world is fixed in advance by the world's random seed, whichever policy asks for it. So replaying a policy on a recorded tree gives exactly what running it for real on the same world would give, wherever the record reaches. Run each candidate both ways on the same worlds, and replay's error splits cleanly in two: the part from what wasn't recorded (the blind spot), and the part from those worlds being lucky or unlucky (which, for the chosen candidate, is the winner's curse).

![A recorded search tree, and a candidate that leaves it](../journal/2026-12-12-part4-post/tree.png)

The example on the right was chosen by a fixed rule, not by eye. It is the first candidate in the test runs whose real run on that round's world goes mostly outside the record and finds something much better there. The candidate differs from the policy that made the record in one setting: it replaces branches it gives up on. Live, it opens four more branches and refines one of them to a best of 1.58. Replay can only show it the four branches that were recorded, and scores it 0.50 instead of 1.36.

**The policies.** Six settings: how many branches to open, how many attempts at each step of a search, how many failed attempts before giving up on a branch, how far below the best a branch may fall, whether to replace abandoned branches, and how many steps without progress before stopping. That makes 5,000 policies, including the paper's starting policy, which opens ten branches and refines every one at every step. Every policy's true value was measured on 65,536 separate worlds that no experiment ever uses. The best scores 2.47 on average and the starting policy 1.80, so a perfect learner could gain 0.67.

**The loop.** Ten rounds, as in the paper's math tasks. Each round, the current policy runs on a new world and its tree is recorded. Then a simple search stands in for the agent that rewrites the policy: it scores up to eight versions, the current one included, each new one changing one setting of the best version so far. One of them goes on to the next round.

**The arms**, which differ only in how versions are scored and chosen:

- **1, fixed:** the starting policy every round. The paper's baseline.
- **2, replay:** Dream-RSI. Each version is scored by replay on every recorded tree; the best is chosen.
- **3, held-out gate:** versions are scored on the odd rounds' trees, and the winner replaces the current policy only if it is clearly better on the even rounds' trees too. The standard fix for the winner's curse.
- **4, exploration logging:** as 2, but each real attempt is swapped for a random one with a small probability, so that every move has some chance of being recorded. The classic condition for [replay to be unbiased](https://arxiv.org/abs/1003.5956).
- **5, dreaming beyond the record:** as 2, but where the record has nothing, the outcome is drawn from a simple model of everything recorded so far, instead of being refused.
- **A reference:** the same search scored by true values. It shows what a perfect score would allow.

**What would count.** Written down before the test runs, with the rule that a difference counts only if its 95% interval excludes zero:

- **R1, the loop improves:** replay's policy in round 5 is better than the starting policy.
- **H1, the winner's curse:** replay's score for each policy it picks is higher than that policy's true value.
- **H2, the blind spot grows with distance:** within a round, the less of a version's real run the record contains, the more wrong replay is about it.
- **H3, the fixes:** the held-out gate, and exploration logging, each end closer to the best policy than replay (97.5% intervals, since there are two).
- **H4, dreaming:** better or worse than replay, either way, reported as found.

<details>
<summary>The details: tuning, seeds, checks</summary>

- **Equal tuning:** each arm tried three settings on 30 separate development seeds and kept the best by final true value. Replay: 8, 16 or 32 versions per round; the gate: how clearly the winner must win on the held-out trees (0, 1 or 2 standard errors); logging: the swap probability (5, 10 or 20%); dreaming: how pessimistic its model is about what it hasn't seen (none, some, more). The choices were 8 versions, 2 standard errors, 20% and none.
- **Seeds and intervals:** 100 test seeds, each a separate run of the ten-round loop on its own worlds, shared by every arm. 95% intervals by bootstrap over seeds, paired across arms, 10,000 resamples.
- **The objective:** the one in the paper's first version, best score minus a charge per attempt, here 0.01, without its small bonus for running attempts in parallel. The second version scores a search differently, by the area under its quality-against-calls curve. The charge was set by a rule fixed in advance: the value at which the best policy spends closest to half the budget.
- **Replay's rules** follow Dream-RSI's code: a version chooses only among recorded moves, and a branch with nothing more recorded counts as finished.
- **The world** runs in a small compiled program, checked against a plain Python version on 10,000 random cases, with identical results to the last bit.
- **Two more worlds** test whether the findings hold: *deep*, where refining matters more than opening new branches, and *noisy*, with 2.4 times the noise and twice the failures. Each arm keeps its tuning from the main world.
</details>

## What happened

### Replay works

![The true value of the policy each arm deploys, round by round](../journal/2026-12-12-part4-results/curve.png)

The loop improves here too (R1 passes). By round 5, replay's policy beat the starting policy by **+0.25 [+0.18, +0.32]**, while spending **5.0× fewer calls**, about 22 against 110. The paper reported 1.74× on its Lasso task. Dream-RSI's central effect is real in this world: replay finds policies that stop wasting attempts on branches that aren't going anywhere.

But it closed only 36% [26%, 46%] of the gap to the best policy by the end, and its policy peaked after the first round and then drifted down. Half of its policy switches made the policy truly worse.

### Replay overrates what it picks, and it's the winner's curse

![How far replay overrates the policy it picks, by round](../journal/2026-12-12-part4-results/bias.png)

Every time replay chose a policy, its replay score was higher than the policy's true value, on average by **+0.20 [+0.13, +0.27]** (H1 passes). That is about a third of the whole improvement available. Almost all of it is the winner's curse: +0.21 from the chosen version having been lucky on the recorded worlds, and −0.008 from the blind spot.

The bias shrinks as recorded trees pile up, from +0.44 after one tree to +0.08 after ten. And scoring more versions makes it worse: with 8, 16 and 32 versions per round, replay's bias was +0.20, +0.23 and +0.26, and its final policy fell further from the best each time (0.43, 0.60 and 0.67 below it). That is the audit's prediction, in a loop that does learn something.

### The blind spot cuts both ways

Before running, I expected the blind spot to penalise any version that searches wider than the record. On reflection, I wrote down that it could go either way. A refused attempt costs nothing, so replay also spares a version the price of attempts the recorded search judged not worth making.

![Replay's blind spot for candidates the record covers only partly](../journal/2026-12-12-part4-results/blind_sign.png)

Both happen. Among the 4,364 versions the record covered only partly, replay flattered 57%, by +0.08 on average, and penalised 42%, by −0.20. The flattered ones sat close to the record; the penalised ones strayed further and missed what they would have found. On average the penalty wins. But replay's total error was no larger for versions far from the record than for versions inside it, because the winner's curse dominates both. So H2 fails: the within-round correlation between distance from the record and error was +0.04 [−0.03, +0.11].

The policies replay actually picked stayed 98–99% inside the record. The blind spot matters less for what replay chooses than for what it can never see: like the example above, versions that would have done better by searching where the record didn't.

### Two fixes, and one alternative that did better

| Arm | Final distance from the best policy | Share of the gap closed | Switches that made the policy worse |
| --- | --- | --- | --- |
| 1, fixed | 0.67 | 0% | – |
| 2, replay | 0.43 [0.36, 0.50] | 36% | 49% |
| 4, exploration logging | 0.33 [0.28, 0.38] | 51% | 42% |
| 3, held-out gate | 0.20 [0.17, 0.24] | 70% | 9% |
| 5, dreaming beyond the record | **0.14 [0.11, 0.16]** | **80%** | 40% |
| reference: true values | 0.003 | 99.5% | 0% |

Both fixes beat replay (H3 passes for both). The held-out gate ended **0.22 [0.14, 0.31]** closer to the best policy, and logging **0.10 [0.03, 0.17]** closer. The gate is also the steady one: only 9% of its switches made things worse, against half of replay's. Neither fix is free, though. Over all ten rounds, neither earned more than replay: the gate waits until it has enough held-out trees to trust a switch, and logging pays online for its random attempts.

The surprise is dreaming (H4: better). Filling in what the record lacks with a plain model, one that guesses an unrecorded attempt by resampling recorded ones, ended **0.29 [0.23, 0.36]** closer to the best policy than replay, and closest of all the arms. I expected the search to exploit the model's guesses where data was thin, and gave the model a penalty for straying from its data, to be tuned. The tuning chose no penalty: every penalty tried made it worse. A model that guesses the average branch may simply be less fooled by luck than a replay that trusts each lucky recording.

The reference, the same search with true scores, reached the best policy almost exactly. So the search was never the problem. The scores were.

### When replay makes things worse

![Final distance from the best policy for every arm, in three worlds](../journal/2026-12-12-part4-results/regret.png)

On the two other worlds, replay ended *worse than never changing the policy*: 0.49 against 0.18 in the deep world, and 0.69 against 0.48 in the noisy one. Exploration logging did no better. In the noisy world, the winner's curse is larger. In the deep world, the starting policy, which refines everything, is already close to right, so a search with biased scores mostly moves away from it. The held-out gate was the only arm that beat the starting policy in all three worlds. Dreaming beat it in two and tied in the deep one.

### The verdict

| What would count (fixed before the test) | Result | Verdict |
| --- | --- | --- |
| **R1:** replay beats the starting policy by round 5 | +0.25 [+0.18, +0.32], with 5× fewer calls | **Passes** |
| **H1:** replay overrates what it picks | +0.20 [+0.13, +0.27], nearly all winner's curse | **Passes** |
| **H2:** the further from the record, the more wrong | +0.04 [−0.03, +0.11] | **Fails** |
| **H3:** a held-out gate beats replay | 0.22 closer to the best [0.14, 0.31] | **Passes** |
| **H3:** exploration logging beats replay | 0.10 closer to the best [0.03, 0.17] | **Passes** |
| **H4:** dreaming beyond the record, either way | 0.29 closer to the best [0.23, 0.36] | **Better** |

### One wrong record

In [part 1](./01-why-freeze.mdx), one wrong lesson reached every user. Here the equivalent is one wrong recorded outcome, a glitch in the evaluator, say, or a program that games it. In round 3, one recorded attempt's score was raised to 2 above the best score in its tree, and each arm ran on with the wrong record in its history.

| Arm | Change in the final policy's true value | Seeds whose next policy changed | Recovered by deleting the tree |
| --- | --- | --- | --- |
| 2, replay | −0.02 [−0.04, +0.00] | 48% | +0.00 [−0.00, +0.01] |
| 3, held-out gate | −0.12 [−0.16, −0.07] | 0% | +0.05 [+0.02, +0.07] |
| 4, exploration logging | −0.04 [−0.08, −0.00] | 39% | +0.01 [−0.00, +0.03] |
| 5, dreaming | −0.08 [−0.11, −0.04] | 76% | +0.03 [+0.00, +0.05] |

One bad record redirected replay's next choice in half the seeds, yet barely moved where it ended. The gate couldn't switch that early anyway, but it lost the most by the end, though it switched about as often as without the bad record. Dreaming, which builds its model from every record, changed course most often. Deleting the bad tree and redoing the last round's selection takes about a millisecond and no calls to the agent. It recovers only part of the loss, because every policy since round 3 was chosen with the bad record in view: the same lesson as part 3, where deleting a task's own connections was cheap but what was built on top of them stayed.

### What it costs

The real cost in Dream-RSI is calls to the coding agent. Replay itself makes none.

| Arm | Agent calls per round, on average |
| --- | --- |
| 1, fixed | 110 |
| 2, replay | 32.9 |
| 4, exploration logging | 41.7 |
| 5, dreaming | 44.7 |
| 3, held-out gate | 73.7 |
| reference | 46.3 |

The offline phases took milliseconds on the laptop: 4 to 10 ms for all ten rounds. The whole test, 2,400 runs of the ten-round loop, took 49 seconds. Measuring the true value of all 5,000 policies took about 19 seconds per world, in about 50 MB of memory.

## What it means

- **Learning in the scaffold works.** A frozen model's harness improved from its own recorded experience, without retraining anything. In this world, replay found real gains and cut the calls spent by 5×.
- **But replay grades its own choices generously.** The policy replay picks is the one whose score was luckiest, and its real value is lower. Here the gap was a third of the improvement available, and with more candidates it grows. A system that chooses and reports on the same recordings will overstate its own progress.
- **What the recording misses matters less than how it's used.** The blind spot is real, and it cuts both ways. But the winner's curse was about 25 times larger for the policies replay actually chose.
- **Choose on one set of trees, confirm on another.** The held-out gate is cheap and boring, and it was the only arm that never ended worse than where it started. It pays by waiting.
- **Replay can do harm.** Where noise is high, or the starting policy is already good, replay ended worse than doing nothing. A single run per task, as in the paper, can't tell these cases apart.

## Dreaming, in rats

Dream-RSI takes the word *dreaming* from machine learning, where it means learning from simulated or replayed experience instead of new trials. Brains replay experience too, though not quite like this. In rats, cells in the hippocampus that fire at particular places along a route [fire again in the same order during sleep](https://doi.org/10.1126/science.271.5257.1870), compressed into bursts of about a tenth of a second, [some 20 times faster than the run](https://doi.org/10.1016/S0896-6273(02)01096-6), and during quiet pauses while awake, [sometimes in reverse](https://doi.org/10.1038/nature04587). Suppressing those bursts after training [slows spatial learning](https://doi.org/10.1038/nn.2384), [also when they happen awake](https://doi.org/10.1126/science.1217230). So replay is thought to help consolidate memory. Whether it also plans the next move is argued over; a recent review finds [only marginal evidence](https://doi.org/10.1016/j.tins.2025.02.006) that it does.

The rats' replay isn't strict playback, which is where it parts from Dream-RSI's. Rats have occasionally replayed [shortcuts they never ran](https://doi.org/10.1016/j.neuron.2010.01.034), joined from segments they had, and rehearsed a [baited arm they could see but hadn't entered](https://doi.org/10.7554/eLife.06063). Both are rare, and both are stitched from experience. That is closer to arm 5, which stitched unrecorded attempts from recorded ones and did best here, than to replay, which refuses anything it hasn't seen. It is a loose echo, not evidence that brains do this for the same reason. One influential model of which memories a brain should replay, [valuing each by how much it could improve a choice and how often it will matter](https://doi.org/10.1038/s41593-018-0232-z), is itself built on the same reinforcement-learning idea Dream-RSI cites, so some of the resemblance is designed in.

*Dreaming* is the engineers' metaphor, not the biologists'. Most of this replay happens in deep sleep and quiet waking, not in the REM sleep linked to dreams.

## Caveats

- **A simulated world, not a coding agent.** Outcomes here are draws from a model of a search, chosen before the experiment. Real searches may reward breadth or depth differently, and in Dream-RSI's real system the blind spot reaches inside the record too.
- **A stand-in for the policy writer.** Dream-RSI's new versions are written by a language model that reads the replay results. Here a simple search changes one setting at a time. It keeps the two things that matter for these results, searching against the replay score and keeping the best of several, but a smarter writer could overfit the replay scores more, or less.
- **The developer saturates.** The simple search ran out of untried neighbours after about 11 versions per round, so "32 versions" means about 11 in practice.
- **No learning across rounds.** Dream-RSI's agent reads earlier rounds' history, so it can improve even with a fixed policy. Here, each round's world is independent.
- **An exact evaluator.** Recorded scores here are true. Real evaluators are noisy, which adds a second winner's curse inside each search.
- **The deep world's true values** missed this part's precision rule narrowly. The differences reported there are far larger than that imprecision.
- **One idea per fix.** Better estimators exist: corrections for the winner's curse that don't need held-out trees, and exploration designed to minimise error. Neither was tested.

## Versions

A MacBook Pro (Apple M4 Pro, 24 GB); Python 3.12.16 and NumPy 2.5.5, with the world in Rust 1.99.1 and no outside libraries. Dream-RSI read as arXiv:2609.14858 version 2, with the objective taken from the version before it; its code (Apache-2.0) read at commit `8ec35bd`. Bootstrap: 10,000 resamples, seed 0.

**Next, in part 5:** back to the weights, and whether a model can learn from its users without one of them teaching everyone that 1 + 1 = 3.

*Corrected 13 December 2026: the geometric means for the paper's Lasso results are marked as recomputed here, not stated by the paper; a search's 11 attempts per branch are no longer called rounds; the objective is the paper's first version's; and the first check is no longer called a reproduction, since a simulated world can't reproduce the paper's result.*
