---
title: "Does a System One model know Connect Four?"
description: "Can small decision models play Connect Four from the rules alone? Barely: the best beat a random move, but fall far behind a rule you could write in five lines."
date: 2026-12-06
part: 1
draft: false
downloads:
  - dist/exp0/system-zero-exp0-runs.tar.zst
  - dist/exp0/system-zero-exp0-data.tar.zst
  - dist/exp0/MANIFEST.csv
  - dist/exp0/README.md
  - dist/exp0/SHA256SUMS
---

# Does a System One model know Connect Four?

*System Zero, part 1. December 2026.*

**Short answer: barely, and no model clearly beats always playing the centre.**

I'm Ramses, and this is my first machine-learning project in six years. I've come back to research for the sake of the science, and I wanted my first question to be one I could answer properly: small enough for a laptop, with an answer key for every move, and with what would count as a yes written down before I knew the result.

## Why I wanted to know

A new kind of model appeared this year: the *decision model*, sometimes called a "System One" model. The name echoes the fast, intuitive "System 1" of Kahneman's *Thinking, Fast and Slow*. You don't chat with it. You hand it a situation and a question with a fixed set of answers ("which of these columns?"), and one forward pass gives back a probability for every answer.
- **Open ones:** Liquid AI released small ones, d1-2B and d1-omni-600M, that run on a laptop in a fraction of a second.
- **A hosted one:** TypeSafe's Jev costs about four cents per million input tokens.

They arrived with a lot of excitement. [One evidence audit](https://arxiv.org/abs/2609.32160) counted 29 papers about these models within about a week of Jev's release. Of 27 papers that evaluated them, 12 gave no confidence intervals or significance tests, and at least 7 made choices after seeing their results.

The gap between the excitement and the evidence is what caught my interest. A model that doesn't chat but simply picks, in one fast pass, gives exactly the kind of answer a game-playing program needs: a probability for every legal move. And games are one of the few places where every pick can be checked against a perfect answer. So rather than add another claim about what these models can do, I wanted one careful measurement of what they know.

The idea I wanted to test is simple to say. **AlphaZero** learns a game from nothing by playing itself millions of times. It ends up superhuman, but it starts out knowing nothing, and that early phase costs compute.

A decision model is cheap and fast, and it has read a lot about games. If it already knows something, it could label tens of thousands of positions once. A tiny network trained on those labels could then start self-play from there instead of from random. The big model thinks once; a tiny model plays forever.

I'm calling the project **System Zero**: AlphaZero meets System One. It has to run on a small budget: a laptop and a few dollars of hosted calls now, and 10–20 rented GPU hours later.

That plan only works if the decision model knows something to begin with. So part 1 asks the most basic question I could think of: **does a System One model know Connect Four?**

Connect Four is a good test for two reasons:
- **It is solved.** A perfect solver ([BitBully](https://markusthill.github.io/projects/0_bitbully)) tells you the exact outcome of every legal move, so every answer can be graded right or wrong, not just rated.
- **There is a neat test of reading.** Does a model *read* the rules, or just *remember* the game? Change one word, so that four in a row **loses** (the variant is called *misère*), and see whether its moves change.

I hoped for a yes, since the rest of the plan rested on it. That is why I wrote down what a no would look like first: so that I couldn't talk myself out of one.

**The players.** Four models:
- **d1-2B** and **d1-omni-600M,** Liquid AI's small open decision models.
- **LFM3-VL-2B,** the ordinary vision-language model d1-2B was trained from. Comparing the two shows what decision training adds; I call it *the base model* below.
- **Jev,** TypeSafe's hosted decision model.

The three local models each see the board two ways, as a text grid or as a picture ("image" in the figures). Jev saw the text grid in the main test. I call each model-and-format pair a *player*: seven in all.

**How I worked.**
- **Rules first.** I wrote down what would count as a pass or a stop before any model saw a test position, and committed it to git.
- **Who did what.** An AI coding agent (Claude Code) did most of the engineering and analysis. I made the calls on criteria, scope and money.
- **Checking.** Independent passes of AI reviewers went over every step, each finding checked by a sceptical second agent. They didn't make it error-free, but they caught a lot (more below).
- **Afterthoughts are marked.** Anything marked † was worked out after the results, and doesn't enter the verdict.
- **The records.** The raw records of every run, and every dataset, come with this post as downloads (see "The records" at the end). The code, the spec and the lab notebook stay private.

## What a model sees

Here is a real test position. I picked it by a rule, written down after the main results but before looking at any example: the first mid-game position where the side to move has exactly one move that completes four in a row, and that move isn't the centre-most open column. That way a habit of playing the centre can't find it by luck.

This is exactly what d1-2B gets in text form, before its two questions:

```text
Connect Four. Two players, X and O, take turns dropping one piece into one of the 7 columns. A piece falls to the lowest empty cell of its column, and a full column cannot be played. The first player to line up four of their own pieces horizontally, vertically or diagonally wins. If the board fills up with no four in a row, the game is a draw. X moves first.

Board (row 6 is the top, row 1 the bottom; "." is an empty cell):
   A B C D E F G
6  . . . X . . .
5  . . . X . . .
4  . . . O . . .
3  . X . O O . .
2  . O X X X . X
1  O O X O O X O
You play X and your opponent plays O. It is your move.
```

**The two questions:**
- "Assuming you and your opponent both play perfectly from here, which column gives you the best result?" The options are the six legal columns.
- "Assuming you and your opponent both play perfectly from here, how does the game end for you?" The options are win, draw or loss.

The picture version replaces the grid with a rendered board.

**Option order.** Each question lists its options in a natural order: columns left to right, and win, draw, loss. Models like these can be swayed by where an option sits in a list, so I also asked every question with its options shuffled two ways. Unless I say otherwise, numbers are for the natural order (the figures call it "canonical").

Below are that position (A) and a second one (B), picked the same way: the first position where the side to move can't win at once, the opponent threatens exactly one four in a row, and the block isn't the centre-most open column. On the boards, X is red and O is yellow.

![Two test positions: the board on the left (X red, O yellow) and each model's probabilities on the right](../journal/2026-12-05-post-revision/examples.png)

**Example A** (top): X wins at once by playing F, which fills the gap in row 2 and lines up X's from C to G. O has two diagonal threats, at C and at F, so every other move loses.
- **d1-2B in text** spreads its probability almost evenly: every column gets between 0.16 and 0.17, so it barely has a preference at all.
- **d1-2B and the base model, both reading the picture,** prefer column E.
- **Jev** spreads its bets over C (0.27), F (0.26), the win, and E (0.24). C and E are the two columns beside the full centre column. C also blocks one of O's diagonals, but O's other diagonal runs through F, so C still loses.

**Example B** (bottom): O must block X's three in column G, or lose. No model's top answer is G. Jev puts 0.44 on C, again a column beside the full centre column.

These two aren't unusual†. The main test set (more on it below) has 1,072 mid-game positions where the choice of move matters. In 453 of them a win in one move is on the board, and in the natural order:
- **d1-2B with a picture** takes it 33% of the time;
- **Jev** 49% of the time;
- **a random legal move** 18%.

In 125 others the opponent threatens four and there is no win of your own. There:
- **d1-2B with a picture** blocks 6% of the time, *less* often than random's 15%;
- **Jev** 30%.

The chart also shows two fixed rules that come up again below:
- **The one-ply rule** looks one move ahead: win if you can, block if you must, otherwise play the centre-most open column. So it always takes a win and always blocks, by construction.
- **The centre rule** ignores the position and always plays the centre-most open column.

The starred row, Jev reading a picture, was run after the results and sits outside the pass test described under "The verdict".

![One-move tactics: how often each player takes a win in one, or blocks one](../journal/2026-12-05-post-revision/tactics_test.png)

## Watching a game

Numbers hide what this looks like on a board. So I had d1-2B, reading the picture, play whole games† against the one-ply rule from the chart above.
- **Chosen before any game was played:** I picked which four games to play before playing any of them, and all four are shown here: two under normal rules, and two misère games further down.
- **Reading the frames:** beside the board, each frame gives the solver's verdict on the move just played and, under the column letters, the solver's outcome for every column. Both are for the side that just moved, so on the rule's moves "win" means a win for the rule. On d1-2B's moves, bars show the probability it gave each column.

![d1-2B (red, X) against the one-ply rule (yellow, O)](../journal/2026-12-05-post-revision/games/games-d1-2B-image-standard-X.gif)

d1-2B, playing red, keeps stacking column B while the rule builds column D.
- **Move 1.** d1-2B's first move, B, already throws away the win: from an empty board, only the centre wins.
- **Moves 2 and 4.** The rule makes two mistakes of its own and hands the win back. On move 5 d1-2B keeps it: B and D both win.
- **Move 7.** Now d1-2B has exactly one winning move, D. It gives D 0.21 and plays B again (0.34). From there every move loses.
- **Move 9.** The rule has three in column D. d1-2B gives the block, D, 0.21 and plays B (0.36). Every move loses by now, but any move other than D loses at once.
- **Move 10.** The rule completes four in column D.

![d1-2B (yellow, O) against the one-ply rule (red, X)](../journal/2026-12-05-post-revision/games/games-d1-2B-image-standard-O.gif)

As yellow, the same thing happens faster: d1-2B stacks C while red stacks D.
- **Move 3.** The rule makes a mistake: if d1-2B now plays D, before red has three there, the game is a draw.
- **Move 4.** d1-2B plays C instead (0.30, against 0.20 for D).
- **Move 6.** Red has three in column D. d1-2B plays C, more confident than ever (0.53, against 0.15 for the block, D).
- **Move 7.** Red completes four in column D.

Both games end the way the tactics chart suggests: with a picture, d1-2B blocks a threat of four only 6% of the time, and here it misses the block both times.

## The verdict

Before running anything, I fixed what each outcome would mean, in a written plan (the *spec* in the notebook's figures).

- **Pass:** some player clearly beats the one-ply rule on mid-game positions.
  - "Clearly" here means a paired statistical test, with a correction for trying seven players at once.
- **Stop:** no player clearly beats a random legal move, meaning no player's whole 95% interval sits above random's rate. Then a head start is pointless, and part 2 is cancelled.
- **Anything in between is a "weak signal":** go on to part 2, but say up front that the signal is weak.

The plan fixed the bar but didn't write down why. Looking back, here is why it makes sense: a teacher is only worth its cost if it knows more than a few lines of hand-written code. If it doesn't, self-play could simply start from the rule.

The main test uses 2,400 mid-game positions (11 to 24 pieces on the board). Moves are scored on the 1,072 of them where the choice of move matters: the legal moves don't all have the same outcome. Differences below are in percentage points: −28.5 means a rate 0.285 lower, measured on the same positions.

| Player | Finds an optimal move [95% interval] | Against the one-ply rule, percentage points | Clearly better than random? |
|---|---|---|---|
| Jev, text | 0.530 [0.500, 0.559] | −28.5 | yes |
| d1-2B, picture | 0.477 [0.447, 0.507] | −33.8 | yes |
| the base model, picture | 0.477 [0.447, 0.507] | −33.8 | yes |
| d1-2B, text | 0.430 [0.400, 0.459] | −38.4 | yes, just (by 0.003) |
| d1-omni-600M, text | 0.422 [0.392, 0.451] | −39.3 | no |
| d1-omni-600M, picture | 0.347 [0.319, 0.377] | −46.7 | no |
| the base model, text | 0.317 [0.289, 0.345] | −49.7 | no |
| *Jev, picture† (outside the test)* | *0.494 [0.465, 0.523]* | *−32.0* | *yes* |

The one-ply rule finds an optimal move 0.814 of the time; a random legal move, 0.398. The two picture rows that tie at 0.477 match by chance. They are different models, and on those 1,072 positions they pick the same move only about 500 times.

So:
- **No pass.** The best player is 28.5 percentage points behind a rule you could write in five lines (0.530 against 0.814).
- **No stop.** Four players clearly beat random.

**Verdict: a weak signal.** The best models do better than a random move, but nowhere near a five-line rule. Part 2 goes ahead, with that caveat stated up front.

### What the weak signal is made of

**Mostly a lean toward the middle of the board.** The centre rule†, which ignores the position and always plays the centre-most open column, scores 0.500 [0.470, 0.530]. That is level with the best players, and no player clearly beats it.
- **Jev comes closest:** +3.0 points [−0.1, +6.1] in the natural order.
- **Averaged over all three orders,** its interval just clears 0, but by less than Jev's own sampling noise could move it (see "Jev ran once" under Caveats).

![Where the players answer: the share of answers in each column](../journal/2026-12-05-post-revision/heat_columns_test.png)

The heatmap† shows where each player puts its answers:
- **The four that beat random** answer in the middle three columns on 75–85% of positions.
- **The weakest have fixed habits.** d1-omni-600M in text answers column E 96% of the time, and the base model in text answers A 91% of the time.

On its own, a central lean proves little. The one-ply rule plays those columns 76% of the time too, because the centre often *is* right.

What gives it away is that the players put almost no extra probability on the right moves. A uniform guess puts 0.398 of its probability on optimal moves. The d1 players put 0.399–0.413, and the base model in text a little less, 0.380. The highest are 0.447 for the base model with a picture and 0.457 for Jev. A lean toward the centre alone could supply that much, since the centre rule's move is optimal on half these positions.

Do the players at least play the centre more when the centre is right? On the 1,072 positions:
- **Jev shows some sign of it.** It plays the centre rule's move (the centre-most open column) on 49% of positions where that move is optimal, and on 39% where it isn't.
- **The local players show none,** as far as I can measure.

Whether their lean is a learned "play the centre" instinct or an accident of how the columns are labelled, these runs can't tell.

**A note on the stop rule.** Its bar is random, and the free centre rule clears that bar easily on these positions. In hindsight, the bar should arguably have been the centre rule. There was an early hint on the practice positions, a separate set I tuned the prompt wording on (see "Choosing the wording" below): averaged over all stages of the game, every wording I picked there already scored below the centre rule, though only on point estimates. I didn't treat that as a question about the stop rule until after the test. I kept the rule as written, because changing it after seeing the results would defeat the point of writing it down first.

<details>
<summary>The verdict as a figure</summary>

![Optimal-move rate for every player in all three option orders, and each player's gap to the one-ply rule](../journal/2026-12-04-analysis/fig1_primary_test.png)

This is the lab notebook's figure, so it uses the notebook's names:
- an *arm* is a player, and the *gate* is the pass test;
- *canonical* is the natural option order;
- the *primary, move-informative positions* are the 1,072 mid-game positions;
- the *prefix readout* is how the base model's answers are read;
- *centre-first* is the centre rule;
- the *spec* is the written plan, and *step 5* is the main test run; † marks what was added after the results, as in this post;
- the right panel's 99.29% intervals are the pass test's, widened for trying seven players at once.
</details>

## Judging positions: nothing there

AlphaZero's network gives two answers for every position: which moves are worth trying, and who is winning. The second matters more, because search leans on it every time it judges a position it has imagined, and a wrong judgement spreads through everything built on it.

The second question, "how does the game end for you?", is my stand-in for that answer. It came out empty for every local player.

![Share of win, draw and loss answers](../journal/2026-12-05-post-revision/heat_outcomes_test.png)

In the natural order, d1-2B and the base model say "draw" on every one of the 2,400 mid-game positions, though only 5.5% are draws. d1-omni-600M says "win" every time. No player beats simply always answering "win" (0.581). Jev varies its answers, but scores 0.348.

d1-2B is about 41–46% confident in an answer that is right 5.5% of the time.

<details>
<summary>The reliability diagram (calibration)</summary>

![Reliability of d1-2B's outcome answer, in text and with a picture](../journal/2026-12-04-analysis/fig3_reliability_test.png)

(The figure uses the notebook's names: *Spec figure 3* is the spec's third figure, *canonical* is the natural option order, and *value accuracy* is the share of outcome answers that are right.)

- **Expected calibration error (ECE):** the gap between confidence and accuracy in each of ten confidence bins, weighted by how many positions fall in each. For d1-2B it is 0.352 in text and 0.401 with a picture. ECE is biased upward, so the range printed beside each is a bootstrap band rather than a true confidence interval.
- **The noise floor:** a perfectly calibrated forecaster with the same confidences would score about 0.01, not 0, for the same reason. The range beside it is the central 95% of simulated runs.
- **Ranking:** the practice positions (the separate set I tuned the prompt wording on) gave an early hint about whether the probabilities at least *rank* positions in the right order. For the d1 models they barely do: the probability of "win" separated won positions from the rest at an AUC of 0.46–0.57, where 0.5 is chance.
</details>

## Does it read the rules?

**Mostly not.** BitBully can't solve misère, and my own solver is only fast enough on small boards, so both rule sets here use a 6×5 board (6 columns, 5 rows). On it I compared two separate sets of positions, drawn the same way but not the same positions. Apart from the board itself, their prompts differ in one word: four in a row "wins" in one set and "loses" in the other.

In the natural order, the four players that beat random under normal rules all score *below random* under misère rules. A player that read the new rule and played it as well as it plays the normal game would score above†.

The players fall into three groups:
- **Recall without reading** (d1-2B and the base model, both reading pictures): their moves barely change. They carry their normal-game habits over and lose ground to random.
- **They react to the word, but not toward the new rule** (d1-2B in text, and Jev): their moves do change.
  - *d1-2B in text* shifts sideways†, from one column to another.
  - *Jev* drops its normal-game play but doesn't pick up the misère game. It still completes four in a row, an instant loss under misère, on 43% of the positions where it can†.
- **Too weak to tell** (the three players at or below random): their habits don't change, and they are too weak for this test to see whether they would.

![The rules test: where each player answers, under normal rules and under misère rules](../journal/2026-12-05-post-revision/heat_rules_test.png)

The heatmap shows it plainly. Most rows look the same on both sides. Jev's row shifts off the centre, and d1-2B in text moves from E to C.

The word "loses" *does* register somewhere, in the answers to "how does the game end?".
- **d1-2B in text,** in every option order. It never says "loss" under normal rules, and says it on 69% of misère positions in the natural order (65% and 60% under the two shuffles).
- **Two more local players,** d1-omni-600M with a picture and the base model in text, mostly or only when the options are shuffled.
- **Jev,** but toward "draw": it calls 99% of misère positions draws in the natural order, against 63% under normal rules, though only 5% of misère positions are draws.

Here are the two misère games. d1-2B "wins" both, but they say more about the one-ply rule than about d1-2B. With perfect play the first player loses on this board under misère, and the solver says every move d1-2B made had the same outcome as every alternative.
- **d1-2B moving first** is lost from move 1. The rule could win with any move until move 10. Then it completes four in a row in C, one of three losing moves (A and D would still have won).
- **d1-2B moving second** wins whatever either side plays. The rule, which by design plays normal Connect Four, ends it by completing four.

![Misère: d1-2B (red, X) against the one-ply rule](../journal/2026-12-05-post-revision/games/games-d1-2B-image-misere-X.gif)

![Misère: d1-2B (yellow, O) against the one-ply rule](../journal/2026-12-05-post-revision/games/games-d1-2B-image-misere-O.gif)

<details>
<summary>The full rules-test analysis</summary>

**A trap I saw coming.** Under misère, a position that isn't already decided tends to have many winning moves and few losing ones, so guessing does well:
- **Random:** a random move is optimal 61% of the time under misère, against 36% under normal rules.
- **The one-ply rule:** it falls from 0.830 to 0.243.

So raw misère scores reward the *opposite* habits. The three players below random on the 6×5 board's normal game are the three best on misère. d1-omni-600M in text, the top misère "player" at 0.687, gets there by answering column A on 70% of positions under both rules.

**The planned measure.** Before opening any rules-test result, I defined a different measure. On each set of positions: how often does a player still play the move that would be best under *normal* rules? Then misère minus normal (two independent samples, so an unpaired difference).
- A player that ignores the rules text scores about 0. Three rule-blind references land between −0.043 and +0.007.
- A perfect misère player scores −0.705.
- Jev scores −0.160 [−0.213, −0.106]. Every local player's interval contains 0.

![Misère minus normal rules: the share of normal-best moves and of centre-column moves](../journal/2026-12-04-rules-test/rules_sensitivity_test.png)

The figure uses the notebook's names: the *standard* and *misère files* are the two sets of positions, a *standard-optimal* move is a normal-best one, filled markers are the natural (*canonical*) order and hollow ones the average over the three orders, *centre-first* is the centre rule, and *perfect, rules followed* is the perfect misère player. The right panel does the same for the two centre columns, C and D. Jev moves off them (−0.258 in the natural order). d1-2B in text moves toward them in the natural order only (+0.087 [+0.045, +0.130]) and away from them in both shuffles, so its three-order average is about 0. Toward the centre is not toward either game's best moves.

**Two more checks†,** showing that "contains 0" says less than it seems:
1. **The measure only sees one direction.** d1-2B in text does change its moves.
   - **The shift.** In the natural order, its share of column C goes from 37% to 49% and column E from 43% to 30%.
   - **The size.** Measured as a total-variation distance (the share of answers that would have to move to another column to turn one mix into the other), the change is 0.12–0.17 across option orders. The permutation p is below 0.001 in each, past a Bonferroni threshold of 0.0018 for 28 tests.
   - **The direction.** It moves sideways, toward neither game.
2. **The measure has power only for players well above random.** Even a perfect misère player picks a normal-best move on 29.5% of the 650 misère positions the measure counts. The three weakest players sit near that already. So even a full switch to perfect misère play would barely move their score (+0.023, −0.031, −0.002).

**Three hypothetical players†,** given each model's normal-game skill:
- one that switches to random play;
- one that switches to perfect misère play;
- a rule-follower matched to its skill, which plays perfectly some of the time and at random otherwise.

How the real players compare:
- **d1-2B and the base model, reading pictures:** the test rules out all three. Their misère scores, 0.472 and 0.520, are far below a matched follower's 0.683 and 0.684.
- **Jev:** its misère score, 0.553 [0.497, 0.608], is below random's 0.612 in the natural order, and far below a matched follower's 0.723.

**The outcome answers: the word, not a slot habit†.** The two shuffles list the outcome options in the same two orders for both rule sets, so the shift can be compared within one listing, and it remains. Listed "draw, loss, win", d1-omni-600M with a picture says "loss" on 0.4% of normal-rules positions and 41% of misère ones, and d1-2B in text on 0% and 85%. Jev's answers move toward "draw" in every order: 99–100% of misère positions, against 63–65% under normal rules.

**A caveat on Jev.** It ran once, sending all normal-rules prompts before all misère prompts over about six minutes. So drift during that run can't be ruled out as part of its shift. A re-run should mix the two.
</details>

## Three more things I learned

**The order you list the options in matters a lot.** Every question was asked in three orders: the natural one and two shuffles.
- **How often the answer changes:** across those orders, the best-move answer changes on 23% (d1-2B, picture) to 99.7% (the base model, text) of the 2,400 mid-game positions.
- **The worst case:** the base model in text follows the *slot*, not the column. Shuffle the options and its answer keeps the same column only 2% of the time.
- **What it means:** any number from these models that comes from a single option order is fragile.

**Jev is noisy.** On a 300-position sample, I asked Jev the identical question three times. Its best move was not the same all three times on 16% of positions, against 25% across three option orders. So about two-thirds of Jev's order flips would happen with no reordering at all. A single re-ask changes its best move 11% of the time. The local models are deterministic.

**Decision training helps less than it first appears.** d1-2B is the base model plus decision post-training.
- **In text,** d1-2B beats the base model by 11 points in the natural order. Once the option orders are averaged out, the lead falls to 5, because the base model's slot habit hurts it in the natural order.
- **With pictures,** they are level.

<details>
<summary>The option-order figure, and the picture-versus-text numbers</summary>

![How often the answer changes with the option order](../journal/2026-12-04-analysis/fig6_flips_test.png)

(The figure uses the notebook's names: an *arm* is a player.)

**Text minus picture,** in percentage points, in the natural order:
- d1-omni-600M: +7.4 [+3.6, +11.2];
- d1-2B: −4.7 [−8.0, −1.4];
- the base model: −16.0 [−19.6, −12.4];
- Jev: +3.5 [+1.0, +6.3].

No single direction holds.

**d1-2B minus the base model:** +11.3 [+7.6, +14.9] in text (+5.0 [+2.5, +7.4] averaged over orders), and +0.0 [−2.9, +2.8] with pictures. Two caveats:
- the base model runs at a slightly different numerical precision (bf16 against fp16);
- it was asked with prompt wording tuned for d1-2B.
</details>

## What it means for part 2

Part 2 was meant to label positions with the best model, train a tiny network on those labels, and see whether AlphaZero-style self-play learns faster from there. These results argue against copying the models' answers:

- **The teachers' probabilities say little about which moves are right.** Every player puts about as much probability on optimal moves as a uniform guess does, from a little less to a little more (0.38–0.46, against 0.398).
  - **The shape varies:** d1-2B's distributions are nearly flat. The others are peaked, but on habitual columns, mostly the middle ones.
  - **Soft labels:** a student trained on the full probabilities would learn near-uniform targets from d1-2B and a column habit from the rest.
  - **Hard labels:** one trained on each top answer would mostly copy a lean toward the middle columns.
- **So any teacher would have to beat the centre rule.** A free "play the centre" prior scores level with the best players. A model is only worth copying if it beats *that*, not random weights.
- **There is no value teacher.** The plan also had a version that learns "who is winning" from the model, the second question above. No player here gives a usable answer to it, so that version would have nothing to learn from.
- **The best teacher is awkward.** Jev is best but hosted and noisy. The best local players, d1-2B and the base model, both reading pictures, tie at 0.477, so neither is the clear local pick, and neither can be told apart from the free centre rule (0.500).

**So part 2 changes direction.** Copying these answers would teach a network little more than a lean toward the middle columns. Yet in the rules test, the word "loses" reached some players' answers about how the game ends while their moves ignored it: they register more than their moves show. Part 2 asks whether what they know can help a learner learn faster, or handle rule changes it never trained on. How it does that comes with its post.

## How I got here

The result is short. The path to it wasn't, and several turns changed the experiment.

**The first day: my guesses were wrong, and the models showed their habits at once.** Before generating any data, I ran 20 positions through every local model.
- **Speed.** d1-2B took 176 ms per position in text, 3–5 times my guess, but a full test run still fit overnight.
- **Habits.** In those 20 positions, d1-2B answered "draw" to every outcome question, and d1-omni-600M picked the leftmost column (A; my first prompts numbered the columns and called it "column 1") almost every time.
- **A wobble.** Asking d1-2B its two questions separately rather than together flipped its best move on 5 of 20 positions in text. Yet no probability moved by more than 0.006: the distributions were nearly flat.
- **A bug.** A code review caught that my first "shuffled" option orders could repeat the natural order, which would have made the models look steadier than they are.

**Data: a test set that nearly rested on 421 positions.**
- **The problem.** Games played partly at random are often decided early, so only 421 of the first 1,000 mid-game test positions had a choice that mattered. That is too few for a sharp verdict.
- **The fix.** Before any model saw them, I added 1,400 more mid-game positions with their own random seed, for 1,072 that matter.
- **My own solver.** It labels the small boards, and it was checked five ways, including against BitBully, against an independent C solver, and by an adversarial review that ran 11 million calls and caught 12 of 14 deliberately planted bugs.
- **A side result.** Misère Connect Four is a first-player loss on every small board I solved.

**Scoring: the bugs that would have mattered.** An independent re-implementation of the scoring, written from the spec without reading my code, matched every number. A second reviewer still found edge cases. The worst would have let the pass test decide on the 421 positions instead of 1,072, or flip its verdict depending on the order of the input files. Every one that could change a reported number was fixed before any test result.

**Choosing the wording: the obvious wording was the worst.** I tuned the d1 models' prompt wording, and how the base model's answers are read, on separate practice positions, under rules written before any run.
- **A blocker.** The base model's tokenizer splits "Column D" into `"Column"` + `" D"`, so my first way of reading its answers put almost no probability on the letters. Fixed before any run.
- **What won.** The winning wording used letter labels (A–G) for every d1 model. Where letters helped, though, they mostly changed *which label* a model fixates on, not how it plays. My original wording was the worst of eight for d1-2B in text.

**The hosted model: about a dollar, and a key-leak bug caught before any paid call.**
- **The leak.** A review of my runner found that Python's `urllib` follows a redirect on a POST and copies the `Authorization` header, even to plain HTTP. A reviewer reproduced it with two local servers, and it was fixed before the key went anywhere.
- **The cost.** Every paid run matched its estimate to within a fraction of a cent.
- **A miss.** I missed at first that Jev takes pictures too. That run came after other results were in, so it stays outside the verdict.

**Reviews.** No review found a wrong number in the verdict. Their main effect was on the writing: they struck out sentences that claimed more than the data. One example is my first summary of the rules test ("the models that beat random don't read the rules text"), when two of them visibly react to it.

## Caveats

- **Added after the results (marked † above).** None of these enters the verdict:
  - the centre-rule comparison;
  - the example positions and games;
  - the tactics chart and the heatmaps;
  - several rules-test checks;
  - Jev's picture run.
- **Jev ran once.** My rules ask for three repeats wherever sampling is random.
  - **Why the verdict survives:** each position got its own independent draw, so the intervals already include Jev's noise. A re-run would move its score by about 0.4 points. Its interval is 24 points short of even touching the pass line, and 10 points clear of the stop line, so a re-run can't change the verdict.
  - **What it can't settle:** Jev against the centre rule.
  - **In the rules test,** Jev also got all normal-rules prompts first.
- **A busy laptop.** It was meant to stay idle during the timed runs, and during two of them it didn't. Their timings are marked. I infer, without re-checking, that their answers weren't affected.
- **The base-model comparison** mixes decision training with a precision difference and with prompt wording tuned for d1-2B.
- **Calibration error** is a secondary measure and decides nothing here.

## Cost

- **On the laptop:** about 13 hours of runs, 8.9 of them on the test sets.
- **Hosted:** Jev cost $1.19 in all.
- **Speed:** the local players took 73 ms (d1-omni-600M, text) to 620 ms (the base model, picture) per position, with both questions. For every local model a picture costs about twice the text. Jev's median round trip, 219 ms, is slower than d1-2B's 184 ms in text, but Jev finished sooner because I sent it four requests at a time.

<details>
<summary>The cost figure</summary>

![Time per position for every player, with calls, run time and cost](../journal/2026-12-04-analysis/fig5_latency_test.png)

(The figure uses the notebook's names: an *arm* is a player.)
</details>

## The records

- **Raw records:** the downloads with this post hold every run's config, metadata, full probabilities, metrics and logs, plus every labelled dataset. Machine paths are made repo-relative, and the result files are byte-identical to what each run wrote. Their README says what was changed before release, and `SHA256SUMS` checks the downloads.
- **Code and lab notebook:** they stay private. Every figure in this post was drawn by a script from a CSV saved beside it in the notebook.
- **Data:** the positions were drawn and labelled inside a Docker image that holds the solvers, with fixed seeds (1001 for the 20 trial positions of the first day, which the later sets exclude, and 2001–2007 for the rest). `MANIFEST.csv` in the downloads gives every file's SHA-256.
- **Hardware:** an Apple M4 Pro MacBook Pro with 24 GB of memory. The local models ran on it one at a time through MLX-VLM, in fp16 (the base model in bf16).
- **Versions:**
  - `LiquidAI/d1-2B-MLX-fp16` @ `f4e6e118bf85`;
  - `LiquidAI/d1-omni-600M-MLX-fp16` @ `bf6d61f7926c`;
  - `LiquidAI/LFM3-VL-2B-MLX-bf16` @ `e4b38de5f593`;
  - Jev (TypeSafe API) pinned to `jev-1.14.0`;
  - MLX 0.32.5, MLX-VLM 0.8.2, BitBully 0.0.79.

  Bootstrap seed 4001, 10,000 resamples.

<details>
<summary>Things I noted for later instead of building</summary>

- **Prompt caching** for the local models: the base model runs one full pass per question.
- **Hosted Jev at self-play scale:** a million calls would cost about $26. Latency, not cost, is the limit.
- **Batched calls** on the laptop.
- **A compiled small-board solver:** my Python one took 798 s on the empty 6×5 misère board, against about 6 s for the C one (not timed side by side). For the misère games above, mine was stopped after half an hour on the near-empty boards; the C one labelled all of them in 12 s.
- **Quantized d1 builds.**
</details>

**Next, in part 2:** whether what these models know, little as it shows in their answers, can help a learner learn faster or more broadly.
