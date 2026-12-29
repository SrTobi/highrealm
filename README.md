# Highrealm

Highrealm is a deck-building game for 2–4 players. Play with friends or take on up to three computer opponents. The Node 24 server runs the rules and sends a separate view to each browser over Socket.IO. The React client works on desktop and phone browsers.

## Run locally

```sh
nix develop
npm ci
npm run dev
```

Open [the table](http://localhost:4317). With Node 24 and npm already installed, you can skip the Nix shell. The flake pins nixpkgs and provides Node on Linux and macOS.

- Select your portrait to edit your name and avatar.
- **Play vs AI** starts a match against one to three computer players. For a first game, choose the First Settlement kingdom.
- **Create Room** opens a private lobby. Send the invite link or share the five-character code with friends on the same server. The host can add bots to empty seats, change the Kingdom, and start the game.
- **Join Room** takes a code. Opening an invite fills it in for you.
- **Card Library** lets you search all 149 cards by name or type. Choose **Customize** during setup to select ten Kingdom piles. Try **Lantern Harbor** for Tides of Fortune, **City of Light** for Golden Age or **The Silk Route** for both. Try **The Stag Trail** for Wildwood, **Lantern Street** for Moonlit Bazaar or **Amber and Silk** for both. **Random mix** lets you toggle which sets to draw from. The dice button reshuffles your selected sets.

Tap a highlighted card in your hand to play it. Tap a highlighted supply pile to buy it immediately. Solid gold borders mean you can pay without playing Treasures. Dashed gold borders mean buying will automatically play Treasures from your hand. The game prefers exact payment, then the fewest cards. Ties favor playing more Jade Cups for VP tokens. Surplus coins and unspent Treasures can fund additional buys. You can also play individual Treasures before your first purchase. Purchased cards move to Discard. Played cards stay in play until cleanup. The In play and Discard piles beside your hand always show your own cards, even during another player’s turn. Select either pile to read its top card. Card animations follow your device’s reduced-motion preference. To read a card without using it, hover over it or select the magnifier and tap the card. Swipe across the Kingdom on a phone to see more cards. When space is tight, matching cards in your hand overlap. Tap any exposed edge to select one copy. Large hands wrap onto another row.

Your hand groups matching cards together, with Actions first, then Treasures (highest coin value first), Victory cards and Curses. During Actions, both playable Actions and affordable piles are highlighted. Tap a supply pile to finish Actions and buy in one move, even if you hold the same card. You can still tap a Treasure to play it or choose **Skip actions**. If the purchase leaves your turn open, **Undo** restores your Actions and payment together.

**Undo** reverses your last action (including its choices), Treasure play, skipped action phase or purchase. Purchases return automatically spent Treasures to your hand. You can step back repeatedly until a draw, reveal, attack or another player’s decision gives you new information. Your turn ends automatically after your last buy or when no available card is affordable. Free cards still count as options. Before your first purchase, you can still play Jade Cup for a VP token even if no pile is affordable. Tap **End turn** to finish early. Cleanup draws your next hand, so a purchase that ends your turn is final.

Card effects appear above your hand. A pink banner shows how many cards you still need to discard or marks the choice as optional. Tap a card labeled **Discard** to send it to the discard pile. For other effects, tap highlighted cards to trash, reveal, pass or gain them. Each tap takes effect immediately. **Done** ends an optional sequence early.

Each match deals the bots different personalities, favoring styles that fit the Kingdom. The Merchant builds buying power, the Architect chains Actions, and the Conqueror favors attacks. The Collector looks for points, the Navigator sets up Durations, the Purist thins its deck, and the Strategist adapts to what the deck needs. Open **Players** to see how each opponent plays. Their personalities stay fixed through reconnects. Weighted choices let the same bot try different purchases in the same Kingdom.

Bots play immediately until a person needs to make a choice. You can still react to attacks and choose your own discards. Cards you gain from an opponent, such as a Curse, fly to your hand or discard pile without delaying your turn. When several bots play in a row, the latest recap opens with the earlier ones available through the arrows.

The AI recap shows how many coins each played card contributed, how much the bot spent and what was left. Repeated cards show their combined income. Discounted purchases show the original price crossed out beside the price paid. Use the arrows to review earlier AI turns. Close it with × or make your next move. **Log** keeps the last twelve AI turns for the current game. Small illustrations mark public card plays, purchases, gains and reveals in the game log. The log names discarded cards and the effect that caused each discard. Open **Players** to see each player’s four most recent discard entries. AI recaps separate discards during play from unplayed cards discarded at cleanup. Cards still held in hand stay private. At the end of the game, expand a player’s score to see their illustrated collection and copy counts.

## Match results

- **Scores** ranks players by VP and breaks ties by turns. Expand a name for the score breakdown and collection. Use the player selector to see individual awards. The best combination is the most frequent pair in which one card drew or enabled the other. The best turn ranks points from retained cards and tokens, then spending. Awards with no qualifying result are omitted.
- **Card Impact** ranks playable cards. Tap one to see recorded effects, estimated VP credit by scoring destination, and efficiency. Change the ranking to compare VP per copy, cost efficiency, or specific effects. Efficiency divides estimated credit by the printed cost of all acquired copies. This includes gains. Zero-cost cards have no cost ratio.
- **Progress** charts score, deck composition, wealth, buying power and activity. Compare a metric across players or choose one player to overlay related metrics. Tap or drag across the chart to inspect round values, purchases and score changes. Toggle legend entries to hide lines. Highlights jump to the largest VP gain, peak buying power and first Province purchase.
- **Statistics** compares all seats. Generated coins count bank deposits once. Buying power includes money in hand, unspent savings and money spent. Unspent coins count income left in play and unused Treasures at cleanup, excluding savings.

A round starts with the opening player and ends after everyone has played once. Progress starts with the initial deal and includes the final board even if the last round ended early. A missing turn has no spending or play data. Scores and deck counts reflect off-turn effects, including attacks. The **Coins in deck** metric sums the printed values of all owned Treasures. Deck counts include every owned zone and count dual-type cards in each applicable category.

The report estimates contributions to positive points. It does not predict how likely a card made someone to win. Scoring cards use their final VP value. Starting cards, penalties and gains without a source do not create credit. Tokens credit the awarding effect. The game pools acquisition history across identical copies, reducing it proportionally when copies leave the deck. It tracks extra Actions, extra Buys and deposits in the order received.

For purchases, the model splits credit by how often each income contribution or discount crosses the price threshold in different orderings, including earlier spending. This is a Shapley value for that purchasing decision. Above 24 contributions it samples 512 deterministic orderings. An extra Buy takes 30% when used. Each play with helpers passes 30% of its credit back to draws, extra Actions and earlier acquisitions. Those percentages are design choices. Attacks, blocks and trashing have their own measured counts. Percentages in Card Impact refer only to traced VP.

The engine keeps the event history private until the game ends. Undo removes the corresponding events. Players receive the summary and round history only after the match ends. Offline training and the AI audit skip recording.

## Phones and hosting

For a phone on the same Wi-Fi, open the host computer’s LAN address on port 4317. An invite copied from localhost uses a detected private address when available. Check the address if you use multiple network adapters. The host firewall must allow the connection.

For friends outside your network, run the production server on a host they can reach. Use one running instance and route both the page and `/socket.io/` to it through an HTTPS proxy with WebSocket support.

```sh
npm ci
npm run build
npm start
```

The default bind address is `0.0.0.0`. Set `HOST` and `PORT` to override it. Use `HOST=127.0.0.1` for local-only play. Rooms are intended for small trusted groups. Anyone with the room code can join before play starts. There are no accounts.

Games live in server memory. Restarting the process clears them. A reload or temporary network loss in the same tab can reclaim the seat using a session token. When everyone disconnects, play pauses and the room expires after two hours. Leaving a live game deliberately hands your seat to a bot. A host may also replace a disconnected player with a bot. Removing or replacing a player uses a stable seat ID so a delayed click cannot remove someone else. If an older client asks you to reload before removing a seat, refresh the tab to get the updated controls.

## GitHub Pages

The [Pages workflow](.github/workflows/pages.yml) runs automatically on every push to `main` and also supports manual deployments. It installs the locked dependencies, runs the tests, builds the client and publishes only `dist-pages/`. The app uses relative URLs, so it can run at either the domain root or a project path such as `https://OWNER.github.io/REPO/`.

**Before publishing**, check that you have permission to share the game and its name. [GitHub Pages sites can be publicly accessible even for private repositories](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

1. Include the workflow on the repository’s default branch.
2. In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
3. Choose a hosting option below. The default needs no configuration.
4. Push to `main` to deploy. To deploy manually, open **Actions → Deploy to GitHub Pages → Run workflow** and select the branch. The completed deployment links to the site.

### Solo play on Pages

Leave `VITE_GAME_SERVER_URL` unset. The browser runs the game and bots locally. The card library and guide are available. Refreshing or closing the tab ends the game. For a local preview, run `npm run build:pages` then `npx vite preview --mode pages`. To test the static build under a project path, run `CHROMIUM=/path/to/chromium npm run test:pages`.

### Multiplayer from Pages

GitHub Pages serves static files. To enable rooms, host the Node server separately with the production commands above. Proxy `/socket.io/` over HTTPS with WebSocket support.

- On the Node host, set `CLIENT_ORIGIN=https://OWNER.github.io` using the Pages origin without the repository path. For a custom domain, use its origin. Restart the server after changing the value.
- In **Settings → Secrets and variables → Actions → Variables**, add the repository variable `VITE_GAME_SERVER_URL` with the server origin, e.g. `https://game.example.org`. This address is public in the bundle. Keep credentials out of it.
- Run the workflow again. In this configuration all games, including AI matches, use the server. Keep server and client versions in sync.

## Rules and assets

The 149 cards include 140 Kingdom piles and nine basic supply piles. Each game uses ten Kingdom piles.

- **Wildwood** adds 20 Kingdom cards. Variety means different card names. Red Fox checks for duplicates after drawing, while Herbalist lets you trash a duplicate. Field Guide and Stone Circle count distinct Action names played this turn, including themselves. A doubled Action counts as one name. Wild Meadow and Elder Tree score the variety of your whole deck.
- **Moonlit Bazaar** adds 20 Kingdom cards. Effects that bank coins put them in a public balance that carries over between turns. Tap a pile to spend coins in play, then Treasures, then only the banked coins needed. Other income expires at cleanup. Buying Coin Pouch, Blue Urn or Star Ruby resolves its banking effect after payment. Gaining one another way skips the purchase bonus. Moon Palace scores the unspent balance.
- **Tides of Fortune** adds 25 Kingdom cards. A Duration stays in play through your next turn. Its delayed benefits resolve before your next Action, and the card leaves play at that turn’s cleanup. Playing one twice gives both sets of benefits twice and keeps one physical card in play. Throne Room itself leaves play normally.
- **Golden Age** adds 23 Kingdom cards. Including any one of them also adds Diamond (cost 9, worth 5 coins) and Sunspire (cost 12, worth 10 VP) to the basic supply. Emptying Sunspire ends the game at cleanup, as does emptying Province or three piles. Public VP tokens count toward your final score without adding cards to your deck.

The card descriptions are written for this interface. The illustrations in `public/art` were generated for this project. The app bundles fonts via Fontsource and uses Lucide icons. The production build includes third-party notices in `THIRD-PARTY-NOTICES.md`.

## Development

- `src/cards.ts` defines the core sets, supply and presets. `src/expansions.ts` defines Tides of Fortune, Golden Age, Wildwood and Moonlit Bazaar, including the bonuses shared by the rules and card faces.
- `src/game.ts` resolves turns using generators that pause on a player choice. Commands must match the current seat, revision and allowed options.
- `src/bot.ts` and `src/valuation.ts` rank legal moves using deck composition, action availability, money, supply and game progress. Bots plan around returning Durations, play enablers before cards that depend on them, and weigh treasure upgrades against immediate points as piles run low. They account for VP tokens and variable scoring without looking at the order of the deck.
- `src/opponents.ts` assigns personalities and uses the priorities in `src/trained.ts` for solo and online play. To evolve new weights offline, run `npm run train`. See the [training guide](training/README.md), [evaluation results](training/results.json) and [original 100-card audit](training/card-audit.md). Run `npm run audit:ai` to measure purchases and plays across all six sets. The [expansion audit](training/expansion-audit.md) covers the 40 new cards.
- `server.ts` handles rooms, connections and bot scheduling.
- `src/CardFace.tsx` and `src/cards.css` render the cards and their rules.
- `src/main.tsx` and `src/style.css` implement the rest of the user interface.

Run `npm test` for engine tests, simulated matches and Socket.IO room tests. The room tests start a temporary server on the loopback interface. Run `npm run build` for static type checking and the production client bundle. With the server running, use `CHROMIUM=/path/to/chromium npm run test:browser` to test two separate browser contexts. Set `TABLE_URL` to test another server. After building, run `CHROMIUM=/path/to/chromium npm run test:results` to check a finished four-player game at desktop and phone widths.
