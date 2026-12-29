import { cards, is } from "./cards.ts";

export type EventKind =
  | "play"
  | "free"
  | "repeat"
  | "revealPlay"
  | "arrival"
  | "draw"
  | "leave"
  | "gain"
  | "lost"
  | "buy"
  | "coins"
  | "deposit"
  | "withdraw"
  | "discount"
  | "token"
  | "action"
  | "extraBuy"
  | "trash"
  | "curse"
  | "forced"
  | "destroyed"
  | "block"
  | "end";
export type MatchEvent = {
  seat: number;
  kind: EventKind;
  name: string;
  amount: number;
  target: string;
  balance?: number;
};

function cardStats(name: string) {
  return {
    name,
    copies: 0,
    bought: 0,
    paid: 0,
    played: 0,
    drawn: 0,
    drawsPlayed: 0,
    coins: 0,
    indirect: 0,
    banked: 0,
    saved: 0,
    actions: 0,
    actionsUsed: 0,
    buys: 0,
    buysUsed: 0,
    gains: 0,
    trashed: 0,
    junk: 0,
    curses: 0,
    forced: 0,
    destroyed: 0,
    blocks: 0,
    tokens: 0,
    direct: 0,
    provinces: 0,
    credit: 0,
    via: {} as Record<string, number>,
    efficiency: 0,
  };
}
export type CardStats = ReturnType<typeof cardStats>;
type Weights = Record<string, number>;
type Contribution = { amount: number; weights: Weights };
const add = (to: Weights, from: Weights, factor = 1) => {
  for (const [key, n] of Object.entries(from))
    to[key] = (to[key] ?? 0) + n * factor;
};
function normalized(weights: Weights) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const out: Weights = {};
  if (total > 0) add(out, weights, 1 / total);
  return out;
}

// Probability that a particular play crosses the price threshold in a
// random ordering of the contributions. Identical amounts are symmetric.
// For ordinary hands count subsets by size and total, not permutations.
export function pivotal(amounts: number[], price: number) {
  const n = amounts.length;
  const shares = amounts.map(() => 0);
  if (!n || price <= 0 || amounts.reduce((a, b) => a + b, 0) < price)
    return shares;
  if (n > 24) {
    // Bound end-game work on very large engines. Never consume game RNG.
    let seed = 7193;
    const order = amounts.map((_, i) => i);
    for (let trial = 0; trial < 512; trial++) {
      for (let i = n - 1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = Math.floor((seed / 4294967296) * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      let total = 0;
      for (const i of order) {
        total += amounts[i];
        if (total >= price) {
          shares[i] += 1 / 512;
          break;
        }
      }
    }
    return shares;
  }
  const cache = new Map<number, number>();
  return amounts.map((value, i) => {
    const cached = cache.get(value);
    if (cached !== undefined) return cached;
    const ways = Array.from({ length: n }, () => new Float64Array(price));
    ways[0][0] = 1;
    let used = 0;
    for (const [j, x] of amounts.entries()) {
      if (i === j) continue;
      for (let k = used++; k >= 0; k--)
        for (let s = 0; s + x < price; s++) ways[k + 1][s + x] += ways[k][s];
    }
    let share = 0,
      combinations = 1;
    for (let k = 0; k < n; k++) {
      for (let s = Math.max(0, price - value); s < price; s++)
        share += ways[k][s] / (n * combinations);
      combinations *= (n - 1 - k) / (k + 1);
    }
    cache.set(value, share);
    return share;
  });
}

// A source keeps 70% when it had enablers. Pass the rest to the recorded
// draw, extra Action and acquisition paths, each of which can itself be a chain.
function assisted(self: Weights, helpers: Weights[]) {
  const active = helpers.filter((w) => Object.keys(w).length);
  if (!active.length) return self;
  const result: Weights = {};
  const base = Object.keys(self).length ? 0.7 : 0;
  add(result, self, base);
  for (const w of active) add(result, w, (1 - base) / active.length);
  return result;
}
type Origin = { name: string; weights: Weights };
type Turn = {
  number: number;
  power: number;
  spent: number;
  points: number;
  bought: string[];
  actionsPlayed: number;
  treasuresPlayed: number;
  discounts: number;
  unspent: number;
};
function turn(number: number) {
  return {
    number,
    power: 0,
    spent: 0,
    points: 0,
    bought: [],
    actionsPlayed: 0,
    treasuresPlayed: 0,
    discounts: 0,
    unspent: 0,
  } satisfies Turn;
}
export function analyze(events: MatchEvent[], finalPoints: Weights) {
  const rows = new Map<string, CardStats>();
  const row = (name: string) => {
    if (!rows.has(name)) rows.set(name, cardStats(name));
    return rows.get(name)!;
  };
  // Copies share one name in the rules engine. Pool acquisition paths over
  // owned copies, shrinking the pool proportionally on trash or transfer.
  const holdings = new Map<
    string,
    { count: number; paths: Weights; turns: Weights }
  >();
  function acquire(name: string, paths: Weights, number: number) {
    const pool = holdings.get(name) ?? { count: 0, paths: {}, turns: {} };
    pool.count++;
    add(pool.paths, paths);
    if (number) add(pool.turns, { [number]: 1 });
    holdings.set(name, pool);
    row(name).copies++;
  }
  for (let i = 0; i < 10; i++) acquire(i < 7 ? "Copper" : "Estate", {}, 0);
  const pairs = new Map<string, number>();
  const history: Turn[] = [];
  let current: Turn = turn(1);
  let spendable: Contribution[] = [];
  const savings: Contribution[] = [];
  const actions: (Origin | undefined)[] = [undefined];
  const buys: Origin[] = [];
  const discounts: Origin[] = [];
  const draws = new Map<string, (Origin | undefined)[]>();
  const plays = new Map<string, Weights>();
  const pending = new Map<string, Weights[]>();
  const totals = { power: 0, spent: 0, wasted: 0, withdrawn: 0, attributed: 0 };
  const path = (name: string): Weights => plays.get(name) ?? { [name]: 1 };
  const origin = (name: string): Origin => ({ name, weights: path(name) });
  function link(from: string, to: string) {
    if (from === to) return;
    const key = from + "|" + to;
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  function credit(w: Weights, n: number, destination: string) {
    for (const [source, share] of Object.entries(w)) {
      if (!share) continue;
      add(row(source).via, { [destination]: share * n });
      row(source).credit += share * n;
      totals.attributed += share * n;
    }
  }
  for (const { kind, name, amount, target, balance } of events) {
    if (kind === "end") {
      current.power = current.spent + amount + (balance ?? 0);
      current.unspent = amount;
      totals.power += current.power;
      totals.spent += current.spent;
      totals.wasted += amount;
      history.push(current);
      current = turn(current.number + 1);
      actions.length = buys.length = discounts.length = 0;
      actions.push(undefined);
      plays.clear();
      draws.clear();
      spendable = [];
      continue;
    }
    if (kind === "leave") {
      draws.get(name)?.shift();
      continue;
    }
    if (kind === "withdraw") {
      totals.withdrawn += amount;
      let need = amount;
      while (need > 0 && savings.length) {
        const deposit = savings[0];
        const used = Math.min(need, deposit.amount);
        spendable.push({ amount: used, weights: deposit.weights });
        deposit.amount -= used;
        need -= used;
        if (!deposit.amount) savings.shift();
      }
      continue;
    }
    if (kind === "lost") {
      const pool = holdings.get(name);
      if (pool?.count) {
        const ratio = (pool.count - 1) / pool.count;
        for (const map of [pool.paths, pool.turns])
          for (const key of Object.keys(map)) map[key] *= ratio;
        pool.count--;
      }
      continue;
    }
    if (kind === "gain") {
      if (name) row(name).gains++;
      acquire(target, name ? path(name) : {}, name ? current.number : 0);
      continue;
    }
    const s = row(name);
    switch (kind) {
      case "draw": {
        s.drawn++;
        const queue = draws.get(target) ?? [];
        // Earlier copies in the hand are removed first by the engine.
        while (queue.length < amount) queue.push(undefined);
        queue.push(origin(name));
        draws.set(target, queue);
        break;
      }
      case "arrival": {
        plays.set(name, pending.get(name)?.shift() ?? { [name]: 1 });
        break;
      }
      case "play":
      case "free":
      case "repeat":
      case "revealPlay": {
        s.played++;
        if (is(name, "Action")) current.actionsPlayed++;
        if (is(name, "Treasure")) current.treasuresPlayed++;
        const helpers: Weights[] = [];
        const draw =
          kind === "play" || kind === "free"
            ? draws.get(name)?.shift()
            : undefined;
        if (draw) {
          row(draw.name).drawsPlayed++;
          helpers.push(draw.weights);
          link(draw.name, name);
        }
        const enabler = target
          ? origin(target)
          : is(name, "Action")
            ? actions.shift()
            : undefined;
        if (enabler) {
          if (!target) row(enabler.name).actionsUsed++;
          helpers.push(enabler.weights);
          if (enabler.name !== draw?.name) link(enabler.name, name);
        }
        const pool = holdings.get(name);
        if (pool?.count && Object.values(pool.paths).some((n) => n > 0)) {
          const sources: Weights = {};
          add(sources, pool.paths, 1 / pool.count);
          helpers.push(sources);
        }
        const weights = normalized(assisted({ [name]: 1 }, helpers));
        plays.set(name, weights);
        if (cards[name].next) {
          const arrivals = pending.get(name) ?? [];
          arrivals.push(weights);
          pending.set(name, arrivals);
        }
        break;
      }
      case "coins":
        s.coins += amount;
        spendable.push({ amount, weights: path(name) });
        for (const [helper, share] of Object.entries(path(name)))
          if (helper !== name) row(helper).indirect += amount * share;
        break;
      case "deposit":
        s.banked += amount;
        savings.push({ amount, weights: path(name) });
        break;
      case "action":
        s.actions += amount;
        for (let i = 0; i < amount; i++) actions.push(origin(name));
        break;
      case "extraBuy":
        s.buys += amount;
        for (let i = 0; i < amount; i++) buys.push(origin(name));
        break;
      case "discount":
        for (let i = 0; i < amount; i++) discounts.push(origin(name));
        break;
      case "buy": {
        const pool = [...spendable];
        const saved = cards[name].cost - amount;
        current.discounts += saved;
        for (const d of discounts.slice(0, saved)) {
          row(d.name).saved++;
          pool.push({ amount: 1, weights: d.weights });
        }
        const shares = pivotal(
          pool.map((p) => p.amount),
          cards[name].cost ? current.spent + cards[name].cost : 0,
        );
        const funds: Weights = {};
        pool.forEach((v, i) => {
          if (shares[i]) add(funds, v.weights, shares[i]);
        });
        const extra = current.bought.length ? buys.shift() : undefined;
        if (extra) row(extra.name).buysUsed++;
        const sources = extra ? assisted(funds, [extra.weights]) : funds;
        if (name === "Province")
          for (const key of Object.keys(sources)) row(key).provinces++;
        acquire(name, sources, current.number);
        s.bought++;
        s.paid += amount;
        current.spent += amount;
        current.bought.push(name);
        break;
      }
      case "token":
        s.tokens += amount;
        current.points += amount;
        credit(path(name), amount, "VP tokens");
        break;
      case "trash":
        s.trashed++;
        if (["Curse", "Estate", "Copper"].includes(target)) s.junk++;
        break;
      case "curse":
        s.curses++;
        break;
      case "forced":
        s.forced += amount;
        break;
      case "destroyed":
        s.destroyed++;
        break;
      case "block":
        s.blocks++;
        break;
    }
  }
  for (const [name, points] of Object.entries(finalPoints)) {
    row(name).direct = points;
    const pool = holdings.get(name);
    if (points <= 0 || !pool?.count) continue;
    credit(pool.paths, points / pool.count, name);
    for (const [number, count] of Object.entries(pool.turns)) {
      const t = history[Number(number) - 1];
      if (t) t.points += (points * count) / pool.count;
    }
  }
  const stats = [...rows.values()];
  for (const s of stats) {
    const cost = s.copies * cards[s.name].cost;
    s.efficiency = cost ? s.credit / cost : 0;
  }
  const best = [...history].sort(
    (a, b) => b.points - a.points || b.spent - a.spent || b.power - a.power,
  )[0];
  const combo = [...pairs.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    stats,
    totals,
    // These are actual turn results. The award's estimated points use
    // end-game card values, so they don't belong on the score timeline.
    turns: history.map(({ number, points, ...turn }) => turn),
    best,
    combo: combo ? { names: combo[0].split("|"), count: combo[1] } : undefined,
  };
}
export type ImpactReport = ReturnType<typeof analyze>;
