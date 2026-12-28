# Training the Highrealm bots

Run `npm run train` with Node 24 after installing the project dependencies. The command plays complete, two-player games offline. It replaces `src/trained.ts` and `training/results.json` only after all matches finish. Run `npm test` and rebuild to use new weights. No training runs in the browser or during normal server startup.

## What evolves

The bot starts with the existing card priorities and checks legal moves with the same game engine as a human. Each personality adds a preference for its specialty. The trainer tunes the strength of that preference, the value of different card effects, the penalty for extra copies and Actions that consume an Action, the minimum acceptable Action purchase, the value of variable VP, endgame timing and randomness. The ranges in `src/strategy.ts` keep the personalities recognizable. Individual card rules and basic priorities remain hand-written.

For a purchase, the bot drops nonpositive options and those more than ten priority points below the best. It samples the remaining options using softmax. A higher temperature spreads the probability more evenly. Action order varies within a two-point window. The bot keeps the rules for reacting, discarding and resolving mandatory effects.

## Reproducing a run

The seed and population settings live in `scripts/train.ts`. Deck shuffles and each seat's choices have separate random streams. Half the Kingdoms draw from a single set and half draw from the combined pool. The trainer never reuses a Kingdom across generations, selection or final evaluation. Each comparison uses the same opening deal twice, swapping seats so that each bot goes first once.

1. Each of seven populations begins with the starting weights, a balanced alternative and twelve randomly sampled variants. Each generation faces a common schedule against the previous generation's leaders and the deterministic reference bot. In generation one the leaders use the starting weights.
2. A win earns one point and a draw earns half. Ties are broken by total VP margin, capped at 20 points per game in either direction. The best four survive. Children inherit each weight from one of two selected parents and have a 40% chance of mutation per weight.
3. For each personality, the six generation winners and the two starting candidates compete on new deals. The strongest candidate on this selection set becomes the shipped policy.
4. Only then do the champions face the previous deterministic bot and their own untrained personalities on unseen deals. The results file lists wins, draws, losses and the sum of capped VP margins. These games measure two-player performance against those opponents. They cannot establish strength against humans or in larger rooms.
