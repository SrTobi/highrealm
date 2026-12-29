import {
  wildwoodCards,
  bazaarCards,
  tidesCards,
  goldenBasics,
  goldenCards,
  type Benefits,
} from "./expansions.ts";

export type Card = {
  next?: Benefits;
  tokens?: number;
  bank?: number;
  discount?: number;
  name: string;
  art: number;
  cost: number;
  types: string[];
  text: string;
  bonuses: string[];
  draw: number;
  actions: number;
  buys: number;
  coins: number;
  vp: number;
};
export const cards: Record<string, Card> = {};
function card(
  art: number,
  name: string,
  cost: number,
  types: string,
  text: string,
  coins = 0,
  vp = 0,
  draw = 0,
  actions = 0,
  buys = 0,
) {
  cards[name] = {
    art,
    name,
    cost,
    types: types.split(" "),
    text,
    bonuses: [],
    coins,
    vp,
    draw,
    actions,
    buys,
  };
}
function action(
  art: number,
  name: string,
  cost: number,
  draw = 0,
  actions = 0,
  coins = 0,
  buys = 0,
  rules = "",
  type = "",
  vp = 0,
) {
  card(
    art,
    name,
    cost,
    "Action" + (type ? " " + type : ""),
    rules,
    coins,
    vp,
    draw,
    actions,
    buys,
  );
  for (const [label, n] of [
    ["Card", draw],
    ["Action", actions],
    ["Buy", buys],
    ["Coin", coins],
  ] as const) {
    if (n) cards[name].bonuses.push("+" + n + " " + label + (n > 1 ? "s" : ""));
  }
}
card(0, "Copper", 0, "Treasure", "Provides 1 coin.", 1);
card(1, "Silver", 3, "Treasure", "Provides 2 coins.", 2);
card(2, "Gold", 6, "Treasure", "Provides 3 coins.", 3);
card(3, "Estate", 2, "Victory", "Scores 1 VP.", 0, 1);
card(4, "Duchy", 5, "Victory", "Scores 3 VP.", 0, 3);
card(5, "Province", 8, "Victory", "Scores 6 VP.", 0, 6);
card(6, "Curse", 0, "Curse", "Subtracts 1 VP.", 0, -1);
export const basic = Object.keys(cards);
action(
  32,
  "Artisan",
  6,
  0,
  0,
  0,
  0,
  "Gain a card costing up to 5 into your hand.\nPut a card from your hand on your deck.",
);
action(
  26,
  "Bandit",
  5,
  0,
  0,
  0,
  0,
  "Gain a Gold.\nRivals reveal their top two cards, trash one non-Copper Treasure if possible, and discard the rest.",
  "Attack",
);
action(
  8,
  "Bureaucrat",
  4,
  0,
  0,
  0,
  0,
  "Gain a Silver on your deck.\nRivals reveal a Victory card and put it on their deck, or show their hand if they have none.",
  "Attack",
);
action(
  9,
  "Cellar",
  2,
  0,
  1,
  0,
  0,
  "Discard as many cards as you like, then draw that many.",
);
action(11, "Chapel", 2, 0, 0, 0, 0, "Trash up to four cards from your hand.");
action(12, "Council Room", 5, 4, 0, 0, 1, "Each rival draws one card.");
action(14, "Festival", 5, 0, 2, 2, 1);
card(
  15,
  "Gardens",
  4,
  "Victory",
  "Scores 1 VP per full set of ten cards you own.",
);
action(
  33,
  "Harbinger",
  3,
  1,
  1,
  0,
  0,
  "You may put a card from your discard pile on your deck.",
);
action(16, "Laboratory", 5, 2, 1);
action(
  17,
  "Library",
  5,
  0,
  0,
  0,
  0,
  "Draw until you hold seven. You may set aside Actions as you draw them, then discard those at the end.",
);
action(18, "Market", 5, 1, 1, 1, 1);
action(
  34,
  "Merchant",
  3,
  1,
  1,
  0,
  0,
  "Your first Silver this turn gives +1 Coin.",
);
action(
  19,
  "Militia",
  4,
  0,
  0,
  2,
  0,
  "Each rival discards down to three cards.",
  "Attack",
);
action(
  20,
  "Mine",
  5,
  0,
  0,
  0,
  0,
  "You may trash a Treasure to take a Treasure costing up to 3 more into your hand.",
);
action(
  21,
  "Moat",
  2,
  2,
  0,
  0,
  0,
  "Reveal from your hand to block an incoming attack.",
  "Reaction",
);
action(
  22,
  "Moneylender",
  4,
  0,
  0,
  0,
  0,
  "You may trash a Copper from your hand for +3 Coins.",
);
action(
  35,
  "Poacher",
  4,
  1,
  1,
  1,
  0,
  "Discard one card per empty pile in the supply.",
);
action(
  23,
  "Remodel",
  4,
  0,
  0,
  0,
  0,
  "Trash a card, then gain one costing up to 2 more.",
);
action(
  36,
  "Sentry",
  5,
  1,
  1,
  0,
  0,
  "Look at your top two cards. Trash or discard any. Return the rest in any order.",
);
action(24, "Smithy", 4, 3);
action(
  27,
  "Throne Room",
  4,
  0,
  0,
  0,
  0,
  "You may play one Action from your hand twice for free.",
);
action(
  37,
  "Vassal",
  3,
  0,
  0,
  2,
  0,
  "Discard your top card. If it’s an Action, you may play it for free.",
);
action(28, "Village", 3, 1, 2);
action(29, "Witch", 5, 2, 0, 0, 0, "Give one Curse to each rival.", "Attack");
action(31, "Workshop", 3, 0, 0, 0, 0, "Gain one card costing 4 or less.");
export const base = Object.keys(cards).slice(7);
action(
  56,
  "Baron",
  4,
  0,
  0,
  0,
  1,
  "Discard an Estate for +4 Coins or gain an Estate.",
);
action(
  42,
  "Bridge",
  4,
  0,
  0,
  1,
  1,
  "Reduce all costs by 1 this turn, to a minimum of zero.",
);
action(
  43,
  "Conspirator",
  4,
  0,
  0,
  2,
  0,
  "If this is your third or later Action this turn, get +1 Card and +1 Action.",
);
action(
  57,
  "Courtier",
  5,
  0,
  0,
  0,
  0,
  "Reveal a card. For each type on it, choose a different reward.\n+1 Action, +1 Buy, +3 Coins or gain a Gold.",
);
action(
  38,
  "Courtyard",
  2,
  3,
  0,
  0,
  0,
  "Put one card from your hand on your deck.",
);
action(
  58,
  "Diplomat",
  4,
  2,
  0,
  0,
  0,
  "With 5 or fewer in hand now, get +2 Actions.\nWhen attacked with 5 or more, you may reveal this to draw 2, then discard 3.",
  "Reaction",
);
card(44, "Duke", 5, "Victory", "Scores 1 VP for each Duchy you own.");
card(
  48,
  "Harem",
  6,
  "Treasure Victory",
  "Provides 2 coins and scores 2 VP.",
  2,
  2,
);
action(
  41,
  "Ironworks",
  4,
  0,
  0,
  0,
  0,
  "Gain a card costing up to 4. Apply each matching bonus.\nAction → +1 Action\nTreasure → +1 Coin\nVictory → +1 Card",
);
action(
  59,
  "Lurker",
  2,
  0,
  1,
  0,
  0,
  "Trash an Action from the supply or take an Action from the trash.",
);
action(
  60,
  "Masquerade",
  3,
  2,
  0,
  0,
  0,
  "Players with cards pass one to the next player. Afterwards you may trash a card.",
);
action(
  40,
  "Mill",
  4,
  1,
  1,
  0,
  0,
  "You may discard two cards for +2 Coins.",
  "Victory",
  1,
);
action(
  61,
  "Mining Village",
  4,
  1,
  2,
  0,
  0,
  "You may trash this from play for +2 Coins.",
);
action(
  45,
  "Minion",
  5,
  0,
  1,
  0,
  0,
  "Choose +2 Coins or discard your hand and draw 4. If you redraw, rivals holding 5 or more do the same.",
  "Attack",
);
action(
  46,
  "Nobles",
  6,
  0,
  0,
  0,
  0,
  "Choose one\n+3 Cards or +2 Actions",
  "Victory",
  2,
);
action(
  51,
  "Patrol",
  5,
  3,
  0,
  0,
  0,
  "Reveal your top 4 cards. Take Victory cards and Curses into hand. Put the rest back in any order.",
);
action(
  55,
  "Pawn",
  2,
  0,
  0,
  0,
  0,
  "Choose two different bonuses\n+1 Card\n+1 Action\n+1 Buy\n+1 Coin",
);
action(
  62,
  "Replace",
  5,
  0,
  0,
  0,
  0,
  "Trash a card. Gain one costing up to 2 more.\nPut Actions and Treasures on your deck. For Victory, each rival gains a Curse.",
  "Attack",
);
action(
  52,
  "Secret Passage",
  4,
  2,
  1,
  0,
  0,
  "Insert a card from your hand anywhere in your deck.",
);
action(
  39,
  "Shanty Town",
  3,
  0,
  2,
  0,
  0,
  "Show your hand. Draw two if it contains no Actions.",
);
action(
  50,
  "Steward",
  3,
  0,
  0,
  0,
  0,
  "Choose one\n+2 Cards\n+2 Coins\nTrash two cards",
);
action(
  63,
  "Swindler",
  3,
  0,
  0,
  2,
  0,
  "Each rival trashes their top card. You choose an equally priced replacement for them.",
  "Attack",
);
action(
  49,
  "Torturer",
  5,
  3,
  0,
  0,
  0,
  "Each rival must either discard two or take a Curse into their hand.",
  "Attack",
);
action(
  53,
  "Trading Post",
  5,
  0,
  0,
  0,
  0,
  "Trash two cards. If both were trashed, take Silver into your hand.",
);
action(
  54,
  "Upgrade",
  5,
  1,
  1,
  0,
  0,
  "Trash one card and gain a card worth exactly 1 more.",
);
action(
  47,
  "Wishing Well",
  3,
  1,
  1,
  0,
  0,
  "Name a card. Reveal your top card and draw it if it matches.",
);
export const veiledCourt = Object.keys(cards).slice(33);
for (const c of [
  ...tidesCards,
  ...goldenBasics,
  ...goldenCards,
  ...wildwoodCards,
  ...bazaarCards,
])
  cards[c.name] = c;
export const tides = tidesCards.map((c) => c.name);
export const goldenAge = goldenCards.map((c) => c.name);
export const royalSupply = goldenBasics.map((c) => c.name);
export const sets: Record<string, string[]> = {
  Highrealm: base,
  "Veiled Court": veiledCourt,
  "Tides of Fortune": tides,
  "Golden Age": goldenAge,
  Wildwood: wildwoodCards.map((c) => c.name),
  "Moonlit Bazaar": bazaarCards.map((c) => c.name),
};
export const kingdom = Object.values(sets).flat();
export function cardSet(name: string) {
  if (royalSupply.includes(name)) return "Golden Age";
  return Object.keys(sets).find((s) => sets[s].includes(name)) ?? "Highrealm";
}
export function basicSupply(set: string[]) {
  return set.some((n) => goldenAge.includes(n))
    ? [
        "Copper",
        "Silver",
        "Gold",
        "Diamond",
        "Estate",
        "Duchy",
        "Province",
        "Sunspire",
        "Curse",
      ]
    : basic;
}
export const is = (c: string, t: string) => cards[c]?.types.includes(t);
export const sorted = (cs: string[]) =>
  [...cs].sort((a, b) => cards[a].cost - cards[b].cost || a.localeCompare(b));
export const presets: Record<string, string[]> = {
  "First Settlement":
    "Cellar,Market,Merchant,Militia,Mine,Moat,Remodel,Smithy,Village,Workshop".split(
      ",",
    ),
  "Wild Gardens":
    "Artisan,Bandit,Bureaucrat,Chapel,Festival,Gardens,Sentry,Throne Room,Witch,Workshop".split(
      ",",
    ),
  "Watchtower Hill":
    "Artisan,Bureaucrat,Council Room,Festival,Harbinger,Laboratory,Moneylender,Sentry,Vassal,Village".split(
      ",",
    ),
  "Festival Night":
    "Cellar,Council Room,Festival,Gardens,Library,Harbinger,Militia,Poacher,Smithy,Throne Room".split(
      ",",
    ),
  "Guild Quarter":
    "Artisan,Cellar,Market,Merchant,Mine,Moat,Moneylender,Poacher,Remodel,Witch".split(
      ",",
    ),
  "Mint District":
    "Bandit,Bureaucrat,Chapel,Harbinger,Laboratory,Merchant,Mine,Moneylender,Throne Room,Vassal".split(
      ",",
    ),
  "Nobles’ Ball":
    "Baron,Courtier,Duke,Harem,Ironworks,Masquerade,Mill,Nobles,Patrol,Replace".split(
      ",",
    ),
  "Hidden Passage":
    "Conspirator,Ironworks,Lurker,Pawn,Mining Village,Secret Passage,Steward,Swindler,Torturer,Trading Post".split(
      ",",
    ),
  "Court of Wishes":
    "Baron,Conspirator,Courtyard,Diplomat,Duke,Secret Passage,Shanty Town,Torturer,Upgrade,Wishing Well".split(
      ",",
    ),
  "River Crossing":
    "Bridge,Mill,Mining Village,Patrol,Shanty Town,Artisan,Council Room,Market,Militia,Workshop".split(
      ",",
    ),
  "Lantern Harbor":
    "Tide Bell,Mail Boat,Net Mender,Harbor Light,Flying Fish,Dockhand,Red Sail,Cliff Mills,Spice Cog,Fleet Admiral".split(
      ",",
    ),
  "The Coral Coast":
    "Channel Marker,Sea Caves,Star Pilot,Breakwater,Coral Garden,Hidden Cove,Storm Whale,Drydock,Sea Scepter,Pearl Palace".split(
      ",",
    ),
  "Against the Wind":
    "Star Compass,Silk Armada,Sunset Isle,Fish Auction,Pearl Hunter,Throne Room,Village,Remodel,Militia,Moat".split(
      ",",
    ),
  "City of Light":
    "Apiary,Coin Press,Sun Herald,Silk Bale,Glassblower,Paymaster,Guild House,Grand Fountain,Coronation,Laurels".split(
      ",",
    ),
  "The Grand Tour":
    "Chronicler,Citrus Grove,Silk Weaver,State Coach,Master Builder,Opera House,Strongbox,Victory Arch,Lion Carver,High Aqueduct".split(
      ",",
    ),
  "The Royal Mint":
    "Coin Press,Gem Cutter,Jade Cup,Gold Crucible,Bridge,Merchant,Mine,Market,Patrol,Sun Herald".split(
      ",",
    ),
  "The Silk Route":
    "Mail Boat,Hidden Cove,Cliff Mills,Silk Armada,Sea Caves,Silk Bale,Chronicler,Grand Fountain,Laurels,Gold Crucible".split(
      ",",
    ),
  "The Stag Trail":
    "Red Fox,Trail Scout,Moss Bridge,Herbalist,Royal Stag,Falcon,Ranger,Field Guide,Stone Circle,Wild Meadow".split(
      ",",
    ),
  "Roots and Wings":
    "Berry Basket,Base Camp,Timber Mill,Hollow Oak,Glasshouse,Tree Village,Warden,Kingfisher,Amber,Elder Tree".split(
      ",",
    ),
  "Lantern Street":
    "Coin Pouch,Fruit Seller,Spice Stall,Night Lamp,Money Changer,Silk Tent,Brass Scales,Night Market,Royal Vault,Moon Palace".split(
      ",",
    ),
  "The Sapphire Road":
    "Sand Caravan,Jeweler,Minstrels,Blue Urn,Silk Trader,Bathhouse,Patron,Astrolabe,Star Ruby,Crescent Bay".split(
      ",",
    ),
  "Amber and Silk":
    "Red Fox,Herbalist,Ranger,Field Guide,Amber,Silk Tent,Sand Caravan,Jeweler,Night Market,Moon Palace".split(
      ",",
    ),
  "Six Realms":
    "Throne Room,Mill,Courtier,Cliff Mills,Grand Fountain,Trail Scout,Stone Circle,Fruit Seller,Silk Tent,Crescent Bay".split(
      ",",
    ),
  "A Crown at Sea":
    "Fleet Admiral,Tide Bell,Star Compass,Sun Herald,Jade Cup,High Aqueduct,Throne Room,Steward,Mill,Workshop".split(
      ",",
    ),
};
export function shuffle<T>(list: T[], random = Math.random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
