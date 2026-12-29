# Kingdom card audit

This historical snapshot covers the first four sets. The current `npm run --silent audit:ai` command includes [Wildwood and Moonlit Bazaar](expansion-audit.md) and uses a larger schedule. This snapshot compares the trained bots at `bb5ac33` with the retrained bots using the same Kingdoms, seat counts and starting seeds. The game engine is unchanged.

Each of 200 shuffled blocks deals all 100 Kingdom piles across ten games. That gives every card 200 appearances in 2,000 games with two to four bots. The script checks move legality, game completion and card conservation. See the [training guide](README.md) for separate tests of playing strength.

Each ratio shows purchases divided by affordable offers at the final buying decision, after Treasures are played. Additional Buys count separately. Offers change with deck choices and game length. Plays come from turn recaps and can include cards gained without buying. Pure Victory cards have zero plays. Frequency measures use, and cannot by itself establish the strength of a card.

## Courtier in Nobles’ Ball

In a separate 1,000 games on this preset, Courtier was bought 15 times in 34,058 offers (0.04%) before the change and 1,035 times in 33,726 offers (3.07%) after it. Plays rose from 38 to 2,484. The bot estimates how often a multi-type reveal will be available from counts in its own deck. At play time it checks its actual hand, remaining Actions, discounts and Gold supply.

## Highrealm

| Card | Before buys / offers | After buys / offers | Plays after | What the bot considers |
|---|---:|---:|---:|---|
| Artisan | 11 / 5832 | 46 / 5731 | 136 | Checks targets costing up to five and favors gaining an Action it can still play. |
| Bandit | 390 / 8130 | 404 / 8010 | 1310 | Values the free Gold while its pile lasts, plus the attack. |
| Bureaucrat | 27 / 10416 | 161 / 10289 | 575 | Checks Silver supply before valuing the top-deck gain. |
| Cellar | 13 / 12461 | 38 / 12621 | 229 | Counts Curses and unplayable Victory cards for filtering. |
| Chapel | 387 / 12171 | 129 / 12246 | 569 | Counts removable cards, favors an early copy and avoids redundant plays. |
| Council Room | 265 / 7601 | 67 / 7919 | 229 | Rewards spare Actions for drawing four and accounts for additional rivals drawing. |
| Festival | 124 / 7935 | 291 / 7910 | 808 | Raises value when more Actions are needed. Supplies coins and a Buy without drawing. |
| Gardens | 217 / 10209 | 641 / 10127 | 0 | Counts full tens including the purchase and the extra VP on existing copies at a threshold. |
| Harbinger | 21 / 11806 | 94 / 11447 | 267 | Estimates useful recovery targets and checks the actual discard pile at play time. |
| Laboratory | 1005 / 7422 | 598 / 7721 | 1870 | Values repeatable draw with an Action and a small duplicate penalty. |
| Library | 7 / 7871 | 103 / 7885 | 299 | Checks how many cards it can draw to refill the hand to seven. |
| Market | 709 / 7717 | 373 / 7885 | 988 | Values the combined draw, Action, Buy and coin. |
| Merchant | 19 / 11612 | 55 / 11755 | 245 | Estimates Silver co-occurrence and checks the hand for Silver before playing. |
| Militia | 476 / 11071 | 450 / 10743 | 1991 | Values coins and hand disruption. Keeps opponent choices separate. |
| Mine | 8 / 7889 | 80 / 7698 | 200 | Checks treasure upgrade paths including Diamond. Skips a play without a stronger target. |
| Moat | 20 / 13031 | 49 / 12807 | 252 | Prices defense when Attack piles exist and reveals against an attack. |
| Moneylender | 187 / 10190 | 65 / 9970 | 229 | Estimates Copper availability. Preserves minimum buying power. |
| Poacher | 12 / 10344 | 217 / 9998 | 844 | Discounts forced discards as piles empty. |
| Remodel | 18 / 10107 | 90 / 9761 | 241 | Values removable cards and Province trades, protecting scarce income. |
| Sentry | 757 / 7815 | 530 / 7833 | 1843 | Values the number of weak cards and inspects revealed cards individually. |
| Smithy | 427 / 10002 | 113 / 9861 | 477 | Values drawing three, with penalties for competing Actions. |
| Throne Room | 0 / 9781 | 73 / 9730 | 147 | Estimates the chance of drawing another Action that it can double. |
| Vassal | 9 / 11746 | 14 / 11596 | 132 | Uses Action density for the likely free play. Evaluates the actual card when revealed. |
| Village | 614 / 11852 | 193 / 11970 | 809 | Values extra Actions more when the deck has a shortage. |
| Witch | 605 / 8066 | 1087 / 8323 | 3968 | Checks remaining Curses and the attack opportunity. |
| Workshop | 21 / 11997 | 27 / 11848 | 157 | Checks available four-cost Action targets. |

## Veiled Court

| Card | Before buys / offers | After buys / offers | Plays after | What the bot considers |
|---|---:|---:|---:|---|
| Baron | 7 / 10033 | 33 / 10077 | 115 | Estimates Estate co-occurrence and prefers the discard for four coins. |
| Bridge | 13 / 9968 | 20 / 10081 | 82 | Values extra Buys, discounts and sources of additional Actions. |
| Conspirator | 9 / 10298 | 52 / 10046 | 117 | Checks chain potential and postpones play for the third-Action bonus. |
| Courtier | 4 / 8228 | 73 / 7987 | 194 | Estimates multi-type reveals, values Gold availability and preserves follow-up Actions. |
| Courtyard | 16 / 12312 | 19 / 12037 | 153 | Values the draw after accounting for the card returned to the deck. |
| Diplomat | 14 / 9769 | 165 / 9890 | 555 | Checks attack supply and sequences for the small-hand Action bonus. |
| Duke | 115 / 8088 | 91 / 7892 | 0 | Counts Duchies and accounts for Duke when valuing another Duchy. |
| Harem | 230 / 6115 | 268 / 6079 | 464 | Values income and late points. Counts both types for Courtier. |
| Ironworks | 2 / 10384 | 94 / 10225 | 339 | Checks eligible gain types and stacks matching rewards on multi-type gains. |
| Lurker | 11 / 12575 | 51 / 12324 | 250 | Checks trash contents and availability of valuable Actions to recover later. |
| Masquerade | 24 / 11699 | 287 / 11306 | 1375 | Values passing and thinning when weak cards remain. |
| Mill | 628 / 9778 | 1396 / 9184 | 5777 | Checks discard fodder and raises value near scoring. |
| Mining Village | 433 / 9909 | 313 / 10054 | 1025 | Values extra Actions and allows cashing in for a late purchase. |
| Minion | 85 / 7975 | 867 / 7664 | 2413 | Accounts for repeat copies and protects playable Actions before redrawing. |
| Nobles | 254 / 6050 | 758 / 6085 | 1831 | Values flexible draw or Actions and late points. |
| Patrol | 255 / 7503 | 109 / 7570 | 329 | Accounts for Victory density alongside the initial draw. |
| Pawn | 17 / 12606 | 21 / 12567 | 218 | Treats the optional Action as a way to continue, with two distinct rewards. |
| Replace | 73 / 8091 | 562 / 7196 | 1532 | Checks trash candidates, Victory gains, Curses and Province trades. |
| Secret Passage | 18 / 10284 | 665 / 10341 | 2537 | Values drawing and burying a weak card deep in the deck. |
| Shanty Town | 12 / 11594 | 127 / 11330 | 502 | Estimates the no-other-Action bonus and plays around the remaining hand. |
| Steward | 100 / 11221 | 130 / 11013 | 725 | Values trashing two, drawing or reaching a coin threshold. |
| Swindler | 19 / 11440 | 275 / 10924 | 1537 | Accounts for coins and the chance to give a Curse. Ranks replacements adversely. |
| Torturer | 756 / 8485 | 766 / 8303 | 2684 | Values draw plus the discard or Curse attack. |
| Trading Post | 11 / 7896 | 62 / 8069 | 108 | Checks for two expendable cards and available Silver. |
| Upgrade | 52 / 7883 | 236 / 8011 | 476 | Checks exact-cost gain targets and usable trade paths. |
| Wishing Well | 25 / 11572 | 157 / 11452 | 723 | Uses card concentration for purchases and remaining counts when guessing. |

## Tides of Fortune

| Card | Before buys / offers | After buys / offers | Plays after | What the bot considers |
|---|---:|---:|---:|---|
| Tide Bell | 961 / 12770 | 1105 / 12456 | 3733 | Values the Action and deferred draw and Buy. |
| Mail Boat | 1102 / 10777 | 1138 / 10695 | 4017 | Values immediate cycling and a coin next turn. |
| Net Mender | 605 / 11791 | 69 / 11647 | 265 | Counts low-value discard targets for the draw. |
| Harbor Light | 644 / 11777 | 618 / 11775 | 1995 | Values coins now and next-turn Actions according to deck needs. |
| Flying Fish | 330 / 12393 | 80 / 12206 | 352 | Checks owned Durations and prioritizes enabling one before play. |
| Red Sail | 1106 / 9840 | 807 / 9942 | 2655 | Values drawing now and an Action and coin next turn. |
| Dockhand | 703 / 11686 | 204 / 11297 | 802 | Recognizes the first-play Buy and the need for extra Actions. |
| Sea Caves | 426 / 10103 | 479 / 9814 | 1457 | Prices both Buys and the next-turn discount. |
| Star Pilot | 410 / 10182 | 159 / 10030 | 489 | Estimates Duration density and checks recoverable cards at play time. |
| Channel Marker | 405 / 12273 | 585 / 12060 | 1862 | Includes the current Buy and income on both turns. |
| Breakwater | 877 / 7746 | 830 / 7609 | 2091 | Values extra Actions and delayed draw and income. |
| Pearl Hunter | 162 / 10127 | 25 / 10099 | 101 | Uses treasure density for the reveal reward, never deck order. |
| Spice Cog | 417 / 7824 | 395 / 7778 | 969 | Values coins and Buys across both turns. |
| Cliff Mills | 996 / 9463 | 1026 / 9368 | 3299 | Combines immediate resources with future draw and Action. |
| Hidden Cove | 150 / 10130 | 28 / 9775 | 114 | Checks for affordable Durations that can go straight to hand. |
| Fleet Admiral | 291 / 7890 | 232 / 7767 | 673 | Values Duration density and prioritizes sailing first. |
| Storm Whale | 706 / 7642 | 612 / 7844 | 1717 | Weighs immediate coins and the deferred draw of three. |
| Coral Garden | 329 / 10622 | 290 / 10214 | 0 | Prices incremental VP from owned Durations. |
| Fish Auction | 210 / 9687 | 34 / 9752 | 140 | Estimates available Victory cards and discards the least useful eligible one. |
| Star Compass | 968 / 7776 | 857 / 7750 | 2189 | Values the next-turn Action and discount alongside cycling. |
| Drydock | 210 / 8070 | 135 / 7832 | 237 | Checks affordable Duration upgrades for expendable cards. |
| Silk Armada | 350 / 6035 | 210 / 5984 | 439 | Values deferred purchasing power and both Buys. |
| Sunset Isle | 1253 / 8753 | 1113 / 9082 | 3753 | Prices current cycling and future draw and Buy. |
| Sea Scepter | 206 / 7904 | 106 / 7702 | 215 | Uses Duration count for the scoring component. |
| Pearl Palace | 431 / 5988 | 613 / 5754 | 1645 | Values the mixed Victory and Action card more with Durations. |

## Golden Age

| Card | Before buys / offers | After buys / offers | Plays after | What the bot considers |
|---|---:|---:|---:|---|
| Coin Press | 558 / 11639 | 198 / 11444 | 1058 | Checks Copper count and protects buying power when trashing. |
| Apiary | 34 / 13039 | 54 / 12893 | 528 | Recognizes the initial token and later income. |
| Chronicler | 62 / 10564 | 582 / 10223 | 1767 | Accounts for chain potential and delays play for the third-Action reward. |
| Silk Bale | 1729 / 6120 | 1673 / 6416 | 5995 | Distinguishes bought copies from free gains for the token. |
| Glassblower | 62 / 10260 | 330 / 10246 | 1446 | Values disposable Copper for a token and draw. |
| Guild House | 696 / 8109 | 503 / 7786 | 1469 | Checks the three-token draw threshold and need for extra Actions. |
| Citrus Grove | 864 / 10126 | 786 / 9968 | 2804 | Checks the two-token Buy threshold and endgame points. |
| Sun Herald | 1152 / 11485 | 748 / 11780 | 3092 | Values the first token and extra Actions. |
| Jade Cup | 938 / 6035 | 846 / 5955 | 2182 | Credits recurring tokens when playing Treasures. |
| Paymaster | 301 / 8191 | 27 / 7848 | 59 | Caps the treasure variety bonus at three and checks actual hand types. |
| Silk Weaver | 19 / 10070 | 255 / 10037 | 1059 | Estimates Victory co-occurrence and recognizes when play keeps an Action. |
| Grand Fountain | 1736 / 5349 | 1506 / 6470 | 5479 | Values repeatable tokens and continuing the chain. |
| State Coach | 43 / 7973 | 181 / 7766 | 582 | Values the combination of draw, coin and extra Buy. |
| Master Builder | 535 / 7993 | 613 / 7984 | 2039 | Checks available Victory targets and gives them a token bonus when gaining. |
| Gem Cutter | 521 / 7731 | 212 / 7705 | 653 | Estimates Silver availability and checks Gold supply before trading. |
| Opera House | 1502 / 5003 | 747 / 5790 | 2006 | Checks the four-token threshold for additional points. |
| Lion Carver | 84 / 10178 | 288 / 10071 | 621 | Estimates Estate availability and avoids trashing valuable Victory cards. |
| Strongbox | 207 / 3298 | 224 / 3138 | 659 | Values an early income upgrade and favors direct points later. |
| Coronation | 595 / 4202 | 475 / 4100 | 1027 | Checks Province ownership for the additional token. |
| Gold Crucible | 704 / 6099 | 246 / 5839 | 506 | Checks for Gold or Diamond to trigger its token. |
| High Aqueduct | 396 / 6028 | 185 / 5888 | 451 | Checks the three-token income threshold and the discount. |
| Laurels | 626 / 7862 | 461 / 7955 | 0 | Uses incremental points from the player's actual token balance. |
| Victory Arch | 1799 / 4001 | 1811 / 3672 | 0 | Uses incremental points based on distinct Treasure types. |
