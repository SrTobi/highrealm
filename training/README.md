# Training the Highrealm bots

Run `npm run train` with Node 24 after installing the project dependencies. The command plays complete, two-player games offline. It replaces `src/trained.ts` and `training/results.json` only after all matches finish. Run `npm test` and rebuild to use new weights. No training runs in the browser or during normal server startup.

## What evolves

The bot starts with the existing card priorities and checks legal moves with the same game engine as a human. Each personality adds a preference for its specialty. The trainer tunes the strength of that preference, the value of different card effects and combinations, the penalty for extra copies and Actions that consume an Action, the minimum acceptable Action purchase, the value of variable VP, endgame timing and randomness. The ranges in `src/strategy.ts` keep the personalities recognizable. Individual card rules and basic priorities remain hand-written. For example, Courtier estimates the probability of finding a card with multiple types in the other four slots of a five-card hand. A learned weight scales the bonus for that possibility. When actually playing the card, the bot can use the cards it sees and the remaining Gold supply.

Ordinary purchases give a bonus to the first Silver and Gold. Cheap utility Actions compete with those income sources, and the bot discounts them when spending a Buy. Free gains and opening experiments skip that adjustment.

While building a deck, a bot will sometimes try a card it does not own. This is possible during a personality’s opening period of one to ten turns, with fewer than eight coins and no major scoring or upgrade opportunity. The trainer tunes this chance separately for each personality, between 13% and 28%. In those decisions the bot puts extra weight on its specialty, with a twelve-point cutoff. It falls back to the normal ranking when there is no suitable new card.

For an ordinary purchase, the bot drops nonpositive options and those more than ten priority points below the best. It samples the remaining options using softmax. A higher temperature spreads the probability more evenly. Action order varies within a two-point window. The bot keeps the rules for reacting, discarding and resolving mandatory effects.

## Reproducing a run

The seed and population settings live in `scripts/train.ts`. Deck shuffles and each seat's choices have separate random streams. Half the Kingdoms draw from a single set and half draw from the combined pool. Each personality runs in a separate worker during tournaments. The main thread generates deals and breeds candidates in a fixed order so scheduling does not affect the results. The trainer never reuses a Kingdom across generations, selection or final evaluation. Each comparison uses the same opening deal twice, swapping seats so that each bot goes first once. Candidates in a generation play the same Kingdoms and opening deals. Games sharing those conditions are correlated.

1. Each of seven populations begins with the starting weights, a balanced alternative and twelve randomly sampled variants. Each generation faces a common schedule against the previous generation's leaders and the deterministic reference bot. In generation one the leaders use the starting weights.
2. A win earns one point and a draw earns half. Ties are broken by total VP margin, capped at 20 points per game in either direction. The best four survive. Children inherit each weight from one of two selected parents and have a 40% chance of mutation per weight.
3. For each personality, the six generation winners and the two starting candidates compete on new deals. The strongest candidate on this selection set advances to calibration.
4. Each finalist tries four lengths for the opening period (1, 3, 6 and 10 turns) on the same 384 Kingdoms against the deterministic reference bot. The highest-scoring variant becomes the shipped policy.
5. Only then do the champions face a deterministic bot using the same updated card evaluations and their own untrained personalities on unseen deals. The results file lists wins, draws, losses and the sum of capped VP margins. These games measure two-player performance against those opponents. They cannot establish strength against humans or in larger rooms.

## Evaluation after the Kingdom card audit

Seed 824918 produced 91,168 games for evolution, selection and opening calibration. The final evaluation used 10,752 games on 384 fresh Kingdoms, with 768 games for each personality against each benchmark. Percentages count draws as half a win. The deterministic benchmark uses the revised card logic with no personality. The untrained benchmark uses the same personality with the starting weights and all ten opening turns.

| Personality | Against deterministic bot | Against untrained personality | Opening turns |
|---|---:|---:|---:|
| Merchant | 63.4% | 61.3% | 1 |
| Architect | 60.7% | 61.7% | 1 |
| Conqueror | 63.9% | 65.9% | 1 |
| Collector | 59.2% | 65.6% | 3 |
| Navigator | 61.2% | 63.3% | 1 |
| Purist | 61.3% | 67.3% | 1 |
| Strategist | 61.5% | 64.3% | 3 |
| Overall | 61.6% | 64.2% | |

The opening period controls the extra chance to try a first copy. Weighted purchases and Action choices continue throughout the match.

## Comparison with the previous release

In a separate check, each trained personality faced its counterpart at `bb5ac33` with that revision’s own decision logic and weights. The first attempt scored 45.2% and bought too many utility Actions. After adjusting purchase priorities and repeating training, the final bots scored **51.1%** on a fresh schedule (2,689 wins, 116 draws and 2,571 losses). Treat this as roughly even. The Architect and Strategist each scored below 50% in that comparison.

The final schedule used seed 953087 for 384 Kingdoms, alternating single-set and mixed deals. Each personality played both seats on every deal, for 5,376 games. Both versions used the same game engine and starting shuffle for each pair. The two seats had independent streams for choices, as in `compete`. This comparison is separate from the trainer’s built-in benchmarks.
