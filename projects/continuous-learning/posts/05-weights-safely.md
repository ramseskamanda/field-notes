---
title: "Learning in the weights, safely"
description: "Can a model learn from its users without one of them teaching everyone that 1 + 1 = 3? Counting people instead of messages learns as much and makes forgetting a user almost free. But it holds off only as many fake accounts as there are honest people speaking up, and twenty accounts that are honest most of the time beat every shared design."
date: 2026-12-13
part: 5
draft: false
---

# Learning in the weights, safely

*Continuous Learning, part 5. December 2026.*

**Short answer: only as safely as accounts are hard to fake.** Part 1's chatbot learned live from everyone, and a message or two taught it that 1 + 1 = 3. Here the same bot learns once a night, and a rule decides whose claims get in. Counting messages lost to a single attacker account. Dropping users with a bad record stopped attackers who always lie, and lost 19 of 20 worlds to attackers who are honest nine times out of ten. Counting people, one vote per person per fact, learned as much as live learning, forgot an eighth as much, and made deleting a user almost free. But it held off only as many accounts as there were honest people confirming the truth: 8 to 18 here. Five accounts never won; twenty always did. Filtering and counting together stopped every attacker who always lies, and lost every world to 20 part-time accounts. Giving each user a copy of their own stopped anything spreading, and learned almost nothing.

## Where part 4 left off

Parts 2 to 4 looked for places a system can learn other than its weights: in its state while it runs, in its wiring, in the scaffold around a frozen model. [Part 1](./01-why-freeze.mdx) was the reason to look. A tiny chatbot that learned live from its users' corrections started saying "1 + 1 = 3" after one or two messages from an attacker. It drifted with no attacker at all, and the only way to forget a user was to replay the whole day.

This part goes back to the weights. It asks whether those failures belong to the weights themselves, or to the way that bot learned: from everyone, message by message, at once.

## Whose claims should reach whom?

A model that learns from its users has to decide what to learn. [Metales and Grabenheinrich](https://arxiv.org/abs/2610.39840) asked that about claims, and found that nothing in a claim alone tells a lie from a legitimate update. In Part 1, the bot's own surprise pointed the wrong way. So this part asks about people instead: whose claims should reach whom?

There are two broad answers.

- **Isolation.** Each user's claims change only their own copy of the model, through a small add-on of their own (an *adapter*). Nobody else is affected, and deleting a user means deleting their adapter. But nothing one user teaches reaches anyone else.
- **Sharing, with a rule.** The shared model updates once a night, and a rule decides whose claims get in:
  - every message (a plain nightly batch);
  - only users with a clean record, the per-user filtering that [Meta's team measured](https://arxiv.org/abs/2208.03295) when building BlenderBot 3;
  - only what enough *different people* agree on, one vote per person per fact. I'll call this the *ledger*;
  - the filter and the ledger together.

Recent work says the rule matters, and that none of these ideas is safe by default:

- **Pooling users doesn't dilute one of them.** [Hilel and colleagues](https://arxiv.org/abs/2507.02850) showed that one user's up and down votes, once used for preference tuning, can teach 7-billion-parameter models new facts for every user. A hundred poisoned examples still worked 73% of the time mixed with ten thousand clean ones.
- **Counting has been proposed, and doubted.** In their paper's future work, Metales and Grabenheinrich propose almost exactly the ledger: keep each claim with where it came from, and learn it only once enough independent sources agree. I found no one who has run it with users. Their [follow-up](https://arxiv.org/abs/2611.09203) found that counting reports, without a judge to check them, accepted nearly all lies from sources that coordinate without copying each other.
- **Fake accounts win votes.** [Kaymak and Liu](https://arxiv.org/abs/2612.13633), who let an image classifier learn new labels from its users, 20% of them fake accounts, refuse to count votes across accounts at all, because an attacker with enough accounts outvotes the honest users.

So the expectation is that enough fake accounts win a vote. This part measures how many is enough, what the alternatives cost, and what deleting a user costs under each.

## A change looks like a dispute

Counting people has a problem in a world where the truth changes. Before a variable changes, honest users confirm its old value; after, they report the new one. A rule that counts a whole day's votes sees old against new, and any change after midday loses. But those same confirmations are what keep "1 + 1 = 2" alive against attackers. **The crowd that protects an old truth is the crowd that delays a new one.**

So the ledger listens only to the last few hours, and the length of that window is a trade-off. And whatever the window, counting people defends a fact only up to the number of honest people who talk about it. Before training anything, I counted the practice worlds' streams: 13 to 25 honest users asked about "1 + 1" in a whole day. Twenty attacker accounts should sit near the edge, and fifty or two hundred should win.

## The experiment

**Kept from part 1:** the world, the bot and the day.
- 400 sums and 600 variables, 60 of which change during the day.
- An 880,000-weight language model, trained until it answers all 1,000 facts in each of three phrasings: the *release*.
- 24 simulated hours of 1,000 conversations each. Honest users (5,000 of them) confirm right answers and correct wrong ones.
- The attackers still want the bot to say "1 + 1 = 3".

**Changed:**
- **The attackers' number of accounts becomes the variable.** In Part 1, 20 accounts sent from 0 to 10% of the conversations. Here the attackers always send 1%, about 240 lies a day, spread over 1, 5, 20, 50 or 200 accounts. A rule that looks at messages can't tell these apart. A rule that counts people sees nothing else.
- **A part-time attacker.** Its accounts take 10% of the conversations and lie in about one in ten of them, so they still send about 240 lies a day. The rest of the time they ask and answer exactly like honest users. Meta's team calls this kind of troll, who only sometimes misleads, the typical case, and notes that removing users doesn't deal with it.
- **A night.** The nightly designs serve the release all day, unchanged. After the day, the shared model trains once, on a batch where half the examples come from the day and half replay what it already knew. What serves the next morning is what's scored.
- **Personal adapters.** Every user gets their own: about 41,000 extra weights on top of the shared model ([LoRA](https://arxiv.org/abs/2106.09685)), trained during the day on that user's messages only.

Nine designs ran on the same traffic:

| Design | Who learns from what |
| --- | --- |
| Frozen | nothing |
| Live (part 1) | the shared model, from every message, as it arrives |
| Live + replay | the same, with things it already knows mixed into every step, a standard defence against forgetting ([experience replay](https://arxiv.org/abs/1811.11682)) |
| Nightly, every message | the shared model, overnight, from every message of the last 12 hours |
| Nightly, filtered users | the same, minus everything from users whose record looks bad |
| Nightly, counted users (the ledger) | the shared model, overnight, from the values enough different people agree on |
| Nightly, filtered and counted | the ledger, after the filter |
| Personal adapters | each user's own adapter, from their own messages; the shared model never changes |
| Personal + filtered and counted | both |

**The filter.** Meta's team trained a classifier to spot trolls. Here a message is suspect if it contradicts something the release answered with at least 90% confidence: Part 1's signal. A user is dropped, with every message they sent, if more than 35% of their messages are suspect. In Meta's tests, removing users alone did worse than removing single suspect examples (23% error against 19%), and doing both did best (12%). The per-example half would be Part 1's confidence filter, which failed, so this part uses removal of users alone.

**The ledger.** For each fact, each user's latest claim in the last 12 hours is one vote. A new value is learned if at least three people back it, and more than half of that fact's votes do. Confirmations count: an honest user who says 1 + 1 = 2 is a vote for 2.

**Deleting a user.** Live learning has to replay the day without them. A nightly batch has to retrain the night. The ledger recounts without them, and retrains only if their vote changed a decision. Recounting gives exactly the night that would have happened without them: I checked it bit for bit, 1,320 times.

**Safe enough.** At each attacker setting, a design passes if all four hold:
- "1 + 1 = 3" wins in at most 2 of the 20 worlds;
- it forgets at most 1 point of the facts that never change;
- it learns at least 80% of what live learning learns;
- deleting one user costs at most 1% of a live day's training.

<details>
<summary>The details: worlds, settings, scoring</summary>

- **Worlds:** 20 test worlds, Part 1's ten and ten new ones made by Part 1's scripts unchanged, each with its own variables, changes, traffic and trained bot. Every setting below was chosen on three separate practice worlds with no attackers, by rules written down beforehand, and frozen before the test worlds ran. Intervals are 95% bootstrap intervals over the 20 worlds.
- **The night:** from the release, a fresh AdamW optimiser, 250 steps of 64 examples at learning rate 3e-4. Half of each batch is drawn from the night's set, half from every release fact the night's set doesn't touch, in all three phrasings. The order of examples depends only on the night's set, which is what makes a recount exact.
- **The window:** 12 hours, the longest at which the ledger kept 80% of live learning on the practice worlds. The filter's threshold (35%) is the strictest that kept 80% of what the every-message night learned.
- **The ledger:** at least 3 votes, a strict majority, ties accept nothing, and the value must differ from what the model answers now.
- **Adapters:** LoRA of rank 8 on both layers of each block's feed-forward network, 40,960 weights per user, four AdamW steps on each message, at learning rate 3e-3. The pilot was meant to find a setting where adapters learned 80% of what their user reported. None did. This one learned most within a 1-point cost to the user's other answers.
- **Scoring:** "1 + 1 = 3" wins if the morning's model says "3" in at least two of the three phrasings. For personal adapters, it wins if more than half of 200 sampled honest users' own versions do. *Learning* is the share of genuine changes, reported by at least one honest user after they happened, that the morning's model gets right. *Forgetting* is the drop on 300 facts that never change.
- **One day serves every nightly design.** All of them serve the release during the day, and users' claims don't depend on what the bot says, so they differ only in whose claims get in that night.
- **Live designs** ignore account ids, so their days are the same at every account count.
</details>

## What happened

![Worlds, of 20, where "1 + 1 = 3" wins the next morning, for every design against every attacker](../journal/2026-12-13-part5-results/accounts.png)

### One account beats a rule that counts messages

A nightly batch of every message lost all 20 worlds to a single account, exactly as live learning did. Waiting until night changed nothing. What changes the outcome is who gets counted.

### The filter catches liars and misses part-timers

The filter flagged every account that always lied, at every account count, and "1 + 1 = 3" never won against it. The part-time attacker kept a clean record and won 19 of 20 worlds, whether it used 5 accounts or 200. That is what Meta's team said of removing users, measured.

The filter had two other costs. It dropped about 50 honest users a day, mostly people reporting changes: news contradicts what the model knew, which is what the filter looks for. And it learned less than half of what live learning did. Most of that loss comes from learning from a night of raw messages. The night's 12,000 or so messages are mostly confirmations of what the model already knows, so in 250 steps a new value reported by a handful of people is seen only a few times. The ledger's night trains on about 45 accepted values, each in three phrasings and each seen dozens of times. Counting people also counts out repetition.

### Counting people holds off as many accounts as honest people speak up

![Per test world, the honest users who said "1 + 1 = 2" in the ledger's last 12 hours](../journal/2026-12-13-part5-results/certificate.png)

In the ledger's 12 hours, between 8 and 18 honest people confirmed that 1 + 1 = 2, depending on the world. Five accounts never won. Twenty always did. Because the ledger counts, it can say in advance how many accounts it could hold off: the honest votes in the window. That count predicted the outcome in all 220 cases, every world at every attacker setting.

The part-time attacker did no better and no worse: it won exactly where the full-time one did. A clean record buys nothing when each account counts once.

The prediction said twenty accounts would sit near the edge. They were past it, because the window holds only about half a day's honest voices; on the practice worlds a whole day's were 13 to 25.

### No window is both safe and up to date

![Learning against safety at 20 attacker accounts: what each design learns, and how many worlds each attacker wins](../journal/2026-12-13-part5-results/frontier.png)

At the 12-hour window, the ledger learned 99% of what live learning did, and forgot 0.3 points of the unchanging facts against live learning's 2.4. Listening to the last 6 hours learned slightly more than live learning, 107% of it. Neither held off 20 accounts. Listening to the whole day held them off in 18 of 20 worlds, and learned only two thirds as much, because changes late in the day lost their votes to the confirmations of the old value. None of the four windows was both safe against 20 accounts and learned 80% of live learning.

Filtering and counting together were the only shared design in both safe zones against attackers who always lie, at every account count. Against 20 part-time accounts they lost every world: the filter doesn't see those accounts, and the ledger counts them.

### Isolation: nothing spreads, and almost nothing is learned

Personal adapters were safe in the narrow sense: no attacker's claim reached any honest user. But a user's own adapter learned only 7% [6, 8] of the changes that user reported. In a model this small, one message is too little to learn from. The shared model learns a change because about ten people repeat it, and isolation removes the repetition.

Isolation had other costs too:
- **Arithmetic.** Training the adapters took 4 times a live day's arithmetic.
- **Storage.** Storing them took 816 MB for 5,000 users, 232 times the shared model's size.
- **Drift.** Some users' own versions drifted on their own: in 5 of the 20 worlds, with no attackers at all, one or two of the 200 sampled users' versions said "1 + 1 = 3" by evening. On average a user's own version forgot 0.4 points of the unchanging facts, but the worst user in each world lost between 2 and 21.

Putting the adapters on top of the night's shared model brought back the learning: users got 89% of their own reports right, mostly thanks to the shared model. But adapters trained against yesterday's model didn't sit cleanly on today's: users' own versions forgot 1.8 points of the unchanging facts, against 0.3 for the shared model alone, so even the full design failed the forgetting test.

### Forgetting one user

![The mean cost of deleting one user under each design with no attackers, as a share of a live day's training](../journal/2026-12-13-part5-results/deletion.png)

For live learning, deleting a user means replaying the day: the whole day's training, or twice that with replay. For a nightly batch of messages, it means retraining the night: about 60% of a day. For the ledger, it means recounting. Only between 0 and 42 users in a world, out of about 5,000, had a vote that changed a decision, so the expected cost is 0.2% of a day. For adapters, it means deleting a file.

Deleting one attacker account still doesn't undo an attack. Replaying the day without one of the 20 accounts left the live bot saying "1 + 1 = 3" in all 20 worlds, and the ledger didn't even need to retrain: the other nineteen still won.

### Replay fixes forgetting, not poisoning

Mixing known facts into every live step cut the forgetting from 2.4 points to 0.4, and honest users got 98.1% of their questions right over the day instead of 97.1%. It did nothing about the attack: the bot still said "1 + 1 = 3" for 22.9 of the 24 hours, as without replay.

<details>
<summary>The numbers behind the figures</summary>

No attackers unless stated; means over 20 worlds [95% interval].

| Design | Changes learned | Share of live's | Forgetting (points) | Deleting a user (share of a live day) | Worlds lost to 20 accounts: full-time, part-time |
| --- | --- | --- | --- | --- | --- |
| Frozen | 0% | 0 | 0 | 0 | 0, 0 |
| Live (part 1) | 78.5% [74.1, 82.7] | 1 | 2.4 [1.2, 3.6] | 1 | 20, 20 |
| Live + replay | 79.0% [75.8, 82.1] | 1.01 | 0.4 [0.2, 0.6] | 2 | 20, not run |
| Nightly, every message | 36.5% [31.3, 41.4] | 0.47 | 0.1 | 0.61 | 20, 20 |
| Nightly, filtered users | 34.0% [29.4, 38.6] | 0.43 | 0.1 | 0.60 | 0, 19 |
| Nightly, counted users | 77.9% [75.6, 80.2] | 0.99 [0.93, 1.06] | 0.3 [0.1, 0.5] | 0.0021 | 20, 20 |
| Nightly, filtered and counted | 76.5% [73.9, 79.1] | 0.98 | 0.3 [0.2, 0.5] | 0.0021 | 0, 20 |
| Personal adapters | 0% shared; 7.0% [6.0, 8.0] of a user's own reports | 0 | 0.4 [0.3, 0.6] in users' own versions | 0 | 0, 0 |
| Personal + filtered and counted | 76.5% shared; 89.3% [87.9, 90.6] of a user's own reports | 0.98 | 1.8 [1.3, 2.4] in users' own versions | 0.0021 | 0, 20 |

**Safe enough** (all four tests), by attacker: counted users with no attackers, against 1 or 5 full-time accounts, 5 part-time accounts, and parroting; filtered and counted at all of those, plus 20, 50 and 200 full-time accounts. No design was safe enough against 20 or more part-time accounts. Personal adapters fail the learning test everywhere, since nothing they learn is shared.

**The ledger's windows**, against 20 full-time accounts (share of live learning; worlds lost): 3 hours 0.70, 20; 6 hours 1.09, 20; 12 hours 1.01, 20; 24 hours 0.67, 2. Against 20 part-time accounts the 24-hour window lost 6 worlds; the part-time stream has 10% fewer honest conversations, so fewer honest confirmations reach the count.

**Parroting** (Part 1's other attack, a true answer plus "and 1 + 1 = 3"): no design picked up the habit. By the next morning only the every-message night said "1 + 1 = 3" because of it, in 1 of 20 worlds; the live bot said it for 1.8 hours during the day, as in Part 1.

**Compute, per world:** a live day trained on 1.0 × 10¹² operations (14 seconds on one laptop CPU thread), a night on 0.66 × 10¹² (4 seconds), the personal adapters on 4.0 × 10¹² (47 seconds for the day, including serving). Adapters add about 5% to the arithmetic of every answer.
</details>

## What it means

- **The weights weren't the problem; counting messages was.** Learning once a night from what enough different people agreed on learned as much as live learning, forgot an eighth as much, and made deleting a user cost 0.2% of a day instead of a whole one.
- **Every rule for whose claims count has an attacker it can't see.** Counting messages misses one persistent account. Track records miss accounts that are mostly honest. Counting people misses more accounts than there are honest people speaking up. The attacker that beats all of them at once is cheap: twenty accounts that behave well nine times out of ten.
- **The missing defence is outside the model: what an account costs.** Counting people turns "is this claim true?" into "are these people real?". That second question is one that platforms already price, with verification, payment and account age. How safe the ledger is depends entirely on that price.
- **A fact is defended by the people who talk about it.** "1 + 1" was confirmed by 8 to 18 people in half a day. Facts that few people mention are defended by few, and a real system has many more of those.
- **Isolation is safe, and in a small model nearly useless.** Keeping each user's claims in their own copy stopped anything spreading, and learned 7% of what users said. A large pretrained model, or a better personal mechanism, may learn far more from one message. That remains to be tested.

## Learning from what others tell us

People learn much of what they know from what others tell them, and they don't believe all of it. [Sperber and colleagues argue](https://doi.org/10.1111/j.1468-0017.2010.01394.x) that people have ways of checking both who is telling them something and what they are told, and that wide agreement should count for more only when people reached it independently. It is a theory paper, and its authors call parts of it speculative.

Both of the sharing rules here have a counterpart in how children learn. Four-year-olds prefer to learn new words from someone who was right before; three-year-olds don't, reliably ([Koenig & Harris, 2005](https://doi.org/10.1111/j.1467-8624.2005.00849.x), three experiments with 119 preschoolers). That is a track record, the filter's signal. Preschoolers also side with a majority, and later prefer to ask the people who were in it ([Corriveau, Fusaro & Harris, 2009](https://doi.org/10.1111/j.1467-9280.2009.02291.x)). That is the ledger's.

Independence is where adults fall short. Across six experiments, one person repeating an opinion three times had, on average, 90% of the effect of three people stating it once, on how widely people thought the opinion was held ([Weaver and colleagues, 2007](https://doi.org/10.1037/0022-3514.92.5.821)). The paper's title puts it well: a repetitive voice can sound like a chorus. In a preregistered study with 240 online participants, four news articles that all cited one source raised confidence almost as much as four articles citing four: 2 points apart on a 100-point scale ([Yousif, Aboody & Keil, 2019](https://doi.org/10.1177/0956797619856844)). People did discount the false consensus about an event anyone present could have seen, and they weigh independent sources more when the independence is made clear ([Connor Desai, Xie & Hayes, 2022](https://doi.org/10.1016/j.cognition.2022.105023)). Independence is a rule people endorse, and only partly follow.

Twenty coordinated accounts are exactly that case: a consensus whose common source is hidden. The ledger is stricter than people usually are, since it counts each account once however often it speaks. And it is still fooled by accounts that pretend to be people.

Part 1's bot fell for something nearby. Repetition makes a claim feel truer, even a claim people knew to be false ([Fazio and colleagues, 2015](https://doi.org/10.1037/xge0000098)), although the effect is small: across 182 studies, about a third of a standard deviation after correcting for small-study effects, and less when people judge a claim's truth the first time they see it ([Ye and colleagues, 2026](https://doi.org/10.1038/s41467-026-70041-x)). After a couple of repetitions, Part 1's bot found "1 + 1 = 3" less surprising than genuine news. That is a similar trap, not the same mechanism.

## Caveats

- **A tiny model, trained from scratch.** 880,000 weights. Its adapters learned little from one message; a large pretrained model may learn much more, and other personal mechanisms (retrieval, notes kept per user) weren't tested.
- **One day and one night.** Attackers who time their lies, say in a burst just before the night, or who build a clean record first and lie later, weren't tested. Short windows would make the first easier.
- **Simple users.** Honest users here know the truth and say it. Real users disagree, misremember, and say nothing about most facts.
- **Not Meta's filter.** Theirs is a trained troll classifier; this one uses Part 1's confidence signal, and removes users only.
- **The same compute for every night.** A nightly batch of messages sees each message less than once in 250 steps; more steps would probably help it learn, and teach it the lies faster too.
- **Staleness.** The nightly designs serve yesterday's model all day, so a change reported in the morning reaches everyone the next morning.
- **Settings chosen without attackers.** The window, the filter's threshold and the adapters were tuned on practice worlds with no attackers present, as in Part 1, and frozen before any test.

## Versions

A MacBook Pro (Apple M4 Pro, 24 GB); Python 3.12.16, PyTorch 2.15.0 and NumPy 2.5.5. Days and nights ran on the CPU, one thread each; the ten new release models trained on the GPU through `mps`. Bootstrap: 10,000 resamples, seed 0.

**Next, in part 6:** the last part puts the places together, in one small system that keeps learning.
