import type { Card } from "./cards.ts";

export type Benefits = {
  draw?: number;
  actions?: number;
  buys?: number;
  coins?: number;
  discount?: number;
  tokens?: number;
  bank?: number;
};

export function describe(b: Benefits, count = 1) {
  const lines: string[] = [];
  for (const [label, n] of [
    ["Card", b.draw],
    ["Action", b.actions],
    ["Buy", b.buys],
    ["Coin", b.coins],
    ["VP token", b.tokens],
  ] as const) {
    if (n)
      lines.push("+" + n * count + " " + label + (n * count === 1 ? "" : "s"));
  }
  if (b.bank)
    lines.push(
      "Bank " + b.bank * count + " coin" + (b.bank * count === 1 ? "" : "s"),
    );
  if (b.discount) lines.push("−" + b.discount * count + " per card");
  return lines;
}

// Print recurring and immediate effects from the same values the engine applies.
function voyage(
  art: number,
  name: string,
  cost: number,
  now: Benefits,
  next: Benefits,
): Card {
  return {
    ...play(art, name, cost, now),
    types: ["Action", "Duration"],
    next,
    text: "Next turn: " + describe(next).join(", ") + ".",
  };
}
function play(
  art: number,
  name: string,
  cost: number,
  now: Benefits,
  text = "",
  vp = 0,
): Card {
  return {
    art,
    name,
    cost,
    types: vp ? ["Action", "Victory"] : ["Action"],
    text,
    bonuses: describe(now),
    vp,
    draw: 0,
    coins: 0,
    actions: 0,
    buys: 0,
    ...now,
  };
}
function wealth(
  art: number,
  name: string,
  cost: number,
  coins: number,
  vp = 0,
  text = "",
): Card {
  return {
    ...play(art, name, cost, {}, text, vp),
    coins,
    types: [
      ...(coins ? ["Treasure"] : []),
      ...(vp || !coins ? ["Victory"] : []),
    ],
  };
}

export const tidesCards: Card[] = [
  voyage(64, "Tide Bell", 2, { actions: 1 }, { draw: 1, buys: 1 }),
  voyage(65, "Mail Boat", 3, { draw: 1, actions: 1 }, { coins: 1 }),
  play(
    66,
    "Net Mender",
    3,
    { actions: 1 },
    "You may discard a card. If you do, draw 2 cards.",
  ),
  voyage(67, "Harbor Light", 3, { coins: 2 }, { actions: 2 }),
  play(
    68,
    "Flying Fish",
    2,
    { draw: 1, actions: 1 },
    "If a Duration is in play, +1 Coin.",
  ),
  voyage(69, "Red Sail", 4, { draw: 2 }, { actions: 1, coins: 1 }),
  play(
    70,
    "Dockhand",
    3,
    { actions: 2, coins: 1 },
    "If this is your first Action, +1 Buy.",
  ),
  voyage(71, "Sea Caves", 4, { buys: 1, coins: 1 }, { discount: 1, buys: 1 }),
  play(
    72,
    "Star Pilot",
    4,
    { draw: 1, actions: 1 },
    "You may put a Duration from your discard pile into your hand.",
  ),
  voyage(73, "Channel Marker", 2, { coins: 1, buys: 1 }, { coins: 1 }),
  voyage(74, "Breakwater", 5, { actions: 2, coins: 1 }, { draw: 1, coins: 1 }),
  play(
    75,
    "Pearl Hunter",
    4,
    { coins: 1 },
    "Reveal your top card and draw it. If it is a Treasure, +2 Coins.",
  ),
  voyage(76, "Spice Cog", 5, { buys: 1, coins: 2 }, { buys: 1, coins: 2 }),
  voyage(
    77,
    "Cliff Mills",
    4,
    { actions: 1, coins: 1 },
    { draw: 1, actions: 1 },
  ),
  play(
    78,
    "Hidden Cove",
    4,
    { actions: 1 },
    "Gain a card costing up to 3. If it is a Duration, gain it to your hand.",
  ),
  play(
    79,
    "Fleet Admiral",
    5,
    { actions: 2, draw: 1 },
    "+1 Coin per Duration in play, up to 3.",
  ),
  voyage(80, "Storm Whale", 5, { coins: 2 }, { draw: 3 }),
  wealth(81, "Coral Garden", 4, 0, 0, "1 VP per 2 Duration cards you own."),
  play(
    82,
    "Fish Auction",
    4,
    { buys: 1, coins: 2 },
    "You may discard a Victory card for +2 Coins.",
  ),
  voyage(
    83,
    "Star Compass",
    5,
    { draw: 1, actions: 1 },
    { actions: 1, discount: 1 },
  ),
  play(
    84,
    "Drydock",
    5,
    { actions: 1 },
    "Trash a card from hand. Gain a Duration costing up to 3 more.",
  ),
  voyage(85, "Silk Armada", 6, { draw: 1, buys: 1 }, { coins: 4, buys: 1 }),
  voyage(86, "Sunset Isle", 4, { draw: 1, actions: 1 }, { draw: 1, buys: 1 }),
  wealth(87, "Sea Scepter", 5, 2, 0, "Worth 1 VP per 3 Durations you own."),
  play(
    88,
    "Pearl Palace",
    6,
    { draw: 1, actions: 1, buys: 1 },
    "If a Duration is in play, +2 Coins.",
    1,
  ),
];

export const goldenBasics: Card[] = [
  wealth(89, "Diamond", 9, 5),
  wealth(90, "Sunspire", 12, 0, 10),
];
export const goldenCards: Card[] = [
  play(
    91,
    "Coin Press",
    3,
    { coins: 1 },
    "You may trash a Copper for +1 Coin and 1 VP token.",
  ),
  play(
    92,
    "Apiary",
    2,
    { actions: 1, buys: 1 },
    "If you have no VP tokens, take 1. Otherwise, +1 Coin.",
  ),
  play(
    93,
    "Chronicler",
    4,
    { draw: 1, actions: 1 },
    "If this is your third or later Action, take 1 VP token.",
  ),
  wealth(94, "Silk Bale", 4, 2, 0, "Take 1 VP token when you buy this."),
  play(
    95,
    "Glassblower",
    4,
    { coins: 2 },
    "You may discard a Treasure for 1 VP token and +1 Card.",
  ),
  play(
    96,
    "Guild House",
    5,
    { actions: 2, buys: 1, coins: 1 },
    "If you have 3 or more VP tokens, +1 Card.",
  ),
  play(
    97,
    "Citrus Grove",
    4,
    { actions: 1, coins: 1 },
    "If you have at least 2 VP tokens, +1 Buy.",
    1,
  ),
  play(
    98,
    "Sun Herald",
    3,
    { draw: 1, actions: 2 },
    "If you have no VP tokens, take 1.",
  ),
  wealth(99, "Jade Cup", 6, 2, 0, "Take 1 VP token when you play this."),
  play(
    100,
    "Paymaster",
    5,
    { coins: 1, buys: 1 },
    "+1 Coin per different Treasure in hand, up to 3.",
  ),
  play(
    101,
    "Silk Weaver",
    4,
    { draw: 2 },
    "If you hold a Victory card, +1 Action.",
  ),
  play(102, "Grand Fountain", 5, { draw: 1, actions: 1, tokens: 1 }),
  play(103, "State Coach", 5, { draw: 2, buys: 1, coins: 1 }),
  play(
    104,
    "Master Builder",
    5,
    { actions: 1 },
    "Gain a card costing up to 4. If it is a Victory card, take 2 VP tokens.",
  ),
  play(
    105,
    "Gem Cutter",
    5,
    { coins: 2 },
    "You may trash a Silver to gain a Gold and take 2 VP tokens.",
  ),
  play(
    106,
    "Opera House",
    6,
    { draw: 2, actions: 1 },
    "If you have 4 or more VP tokens, take 1 more.",
  ),
  play(
    107,
    "Lion Carver",
    4,
    { buys: 1 },
    "You may trash a Victory card for +3 Coins and 2 VP tokens.",
  ),
  wealth(108, "Strongbox", 8, 4, 1),
  play(
    109,
    "Coronation",
    7,
    { coins: 2, tokens: 2 },
    "If you hold a Province, take 1 more VP token.",
  ),
  play(
    110,
    "Gold Crucible",
    6,
    { buys: 1, coins: 3 },
    "If you hold a Gold or Diamond, take 1 VP token.",
  ),
  play(
    111,
    "High Aqueduct",
    6,
    { actions: 1, discount: 1, buys: 1 },
    "If you have 3 or more VP tokens, +1 Coin.",
  ),
  wealth(112, "Laurels", 5, 0, 0, "1 VP plus 1 VP per 3 VP tokens you have."),
  wealth(
    113,
    "Victory Arch",
    7,
    0,
    0,
    "2 VP plus 1 VP per different Treasure you own.",
  ),
];

export const wildwoodCards: Card[] = [
  play(
    114,
    "Red Fox",
    2,
    { draw: 1, actions: 1 },
    "If your hand has no repeats, +1 Coin.",
  ),
  play(
    115,
    "Trail Scout",
    3,
    { actions: 1 },
    "Reveal and draw your top card. If it is an Action, +2 Coins.",
  ),
  play(
    116,
    "Berry Basket",
    2,
    { buys: 1, coins: 1 },
    "If you hold 3 different cards, +1 Coin.",
  ),
  play(
    117,
    "Moss Bridge",
    3,
    { actions: 2 },
    "If this is not your first Action this turn, +1 Card.",
  ),
  play(
    118,
    "Herbalist",
    3,
    { draw: 1, actions: 1 },
    "You may trash one card from a matching pair in hand.",
  ),
  play(
    119,
    "Royal Stag",
    4,
    { draw: 1, actions: 1 },
    "If you hold 4 different cards, +2 Coins.",
  ),
  play(
    120,
    "Base Camp",
    3,
    { actions: 2, buys: 1 },
    "You may take an Action from discard if you have none of it in hand.",
  ),
  play(
    121,
    "Falcon",
    4,
    { draw: 2 },
    "If your hand has no repeats, +2 Actions.",
  ),
  play(
    122,
    "Timber Mill",
    4,
    { buys: 1, coins: 2 },
    "If you hold a matching pair, +1 Coin.",
  ),
  play(
    123,
    "Ranger",
    4,
    { actions: 1 },
    "Gain an Action you do not own costing up to 4, into your hand.",
  ),
  play(
    124,
    "Hollow Oak",
    4,
    { draw: 1, actions: 1 },
    "+1 Coin per different Victory card in hand, up to 3.",
  ),
  play(
    125,
    "Glasshouse",
    5,
    { draw: 2, actions: 1 },
    "If you hold 5 different cards, +1 Buy.",
  ),
  play(
    126,
    "Field Guide",
    4,
    { actions: 1 },
    "Draw 1 card per different Action played this turn, up to 3.",
  ),
  play(
    127,
    "Stone Circle",
    5,
    { actions: 1, buys: 1 },
    "+1 Coin per different Action played this turn, up to 4.",
  ),
  play(
    128,
    "Tree Village",
    5,
    { draw: 1, actions: 2 },
    "If you hold 2 different Actions, +1 Card.",
  ),
  play(
    129,
    "Warden",
    5,
    { coins: 2 },
    "Gain a card you do not own costing up to 5.",
  ),
  voyage(
    130,
    "Kingfisher",
    4,
    { draw: 1, actions: 1 },
    { draw: 1, actions: 1 },
  ),
  wealth(131, "Amber", 5, 2, 1),
  wealth(132, "Wild Meadow", 4, 0, 0, "1 VP per 3 different Actions you own."),
  wealth(133, "Elder Tree", 6, 0, 0, "1 VP per 3 different cards you own."),
];

export const bazaarCards: Card[] = [
  wealth(134, "Coin Pouch", 2, 1, 0, "Bank 1 coin when you buy this."),
  play(135, "Fruit Seller", 2, { actions: 1, buys: 1, bank: 1 }),
  play(
    136,
    "Spice Stall",
    3,
    { coins: 2 },
    "If your bank is empty, bank 1 coin.",
  ),
  play(
    137,
    "Night Lamp",
    3,
    { draw: 1, actions: 1 },
    "If you have banked coins, +1 Coin.",
  ),
  play(
    138,
    "Money Changer",
    3,
    { actions: 1 },
    "You may trash a Copper to bank 2 coins.",
  ),
  play(
    139,
    "Silk Tent",
    3,
    { actions: 2 },
    "If you have banked coins, +2 Cards.",
  ),
  voyage(140, "Sand Caravan", 4, { actions: 1, bank: 1 }, { draw: 1, bank: 1 }),
  play(
    141,
    "Brass Scales",
    4,
    { draw: 1, actions: 1 },
    "If you hold a Silver, bank 1 coin.",
  ),
  play(
    142,
    "Jeweler",
    4,
    { coins: 2 },
    "If you hold a Treasure costing 5 or more, bank 2 coins.",
  ),
  play(143, "Night Market", 5, { draw: 1, actions: 1, buys: 1, bank: 1 }),
  play(
    144,
    "Minstrels",
    4,
    { draw: 2 },
    "If you have banked coins, +1 Action. Otherwise bank 1 coin.",
  ),
  wealth(
    145,
    "Blue Urn",
    4,
    2,
    0,
    "If your bank is empty when you buy this, bank 1 coin.",
  ),
  play(146, "Royal Vault", 5, { buys: 1, bank: 3 }),
  play(
    147,
    "Silk Trader",
    5,
    { actions: 1, coins: 1 },
    "You may discard a Treasure to bank its coin value plus 1.",
  ),
  play(
    148,
    "Bathhouse",
    5,
    { draw: 2, actions: 1 },
    "If your bank is empty, bank 1 coin.",
  ),
  play(
    149,
    "Patron",
    5,
    { actions: 1, bank: 1 },
    "If you have 3 or more banked coins, +2 Cards.",
  ),
  voyage(150, "Astrolabe", 6, { draw: 2, actions: 1 }, { bank: 2 }),
  wealth(151, "Star Ruby", 7, 3, 0, "Bank 2 coins when you buy this."),
  wealth(
    152,
    "Moon Palace",
    6,
    0,
    0,
    "3 VP plus 1 VP per 2 unspent banked coins, up to 6 VP total.",
  ),
  play(153, "Crescent Bay", 5, { actions: 1, bank: 1 }, "", 2),
];
