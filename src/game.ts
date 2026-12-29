import {
  analyze,
  type MatchEvent,
  type EventKind,
  type ImpactReport,
} from "./impact.ts";
import { groupCards, type Recap, type TurnActivity } from "./turns.ts";
import { describe, type Benefits } from "./expansions.ts";
import { basicSupply, cards, is, shuffle, sorted } from "./cards.ts";

export type Player = {
  name: string;
  hand: string[];
  deck: string[];
  discard: string[];
  played: string[];
  // Still owned while an effect waits for a decision, but unavailable to draw.
  aside: string[];
  pending: string[];
  tokens: number;
  bank: number;
  turns: number;
};
export type Prompt = {
  seat: number;
  kind: string;
  title: string;
  options: string[];
  source: string;
  context: string;
};
type Steps<T = void> = Generator<Prompt, T, string>;

export function owned(p: Player) {
  return [...p.hand, ...p.discard, ...p.deck, ...p.played, ...p.aside];
}
function scoring(p: Player) {
  const list = owned(p);
  const duchies = list.filter((c) => c === "Duchy").length;
  const durations = list.filter((n) => cards[n].next).length;
  const variety = new Set(list.filter(treasure)).size;
  const variable: Record<string, number> = {
    "Coral Garden": Math.floor(durations / 2),
    "Sea Scepter": Math.floor(durations / 3),
    "Victory Arch": 2 + variety,
    Laurels: 1 + Math.floor(p.tokens / 3),
    Gardens: Math.floor(list.length / 10),
    Duke: duchies,
    "Wild Meadow": Math.floor(new Set(list.filter(action)).size / 3),
    "Elder Tree": Math.floor(new Set(list).size / 3),
    "Moon Palace": 3 + Math.min(3, Math.floor(p.bank / 2)),
  };
  return { list, value: (name: string) => variable[name] ?? cards[name].vp };
}
export function score(p: Player) {
  const { list, value } = scoring(p);
  return list.reduce((n, c) => n + value(c), p.tokens);
}
function snapshot(p: Player) {
  const { list, value } = scoring(p);
  const treasures = list.filter(treasure);
  return {
    vp: list.reduce((sum, c) => sum + value(c), p.tokens),
    tokens: p.tokens,
    deck: list.length,
    actions: list.filter(action).length,
    treasures: treasures.length,
    victories: list.filter(victory).length,
    curses: list.filter((n) => n === "Curse").length,
    treasureValue: treasureCoins(treasures, 0),
    bank: p.bank,
    drawn: 0,
    trashed: 0,
    gained: 0,
  };
}
export type RoundSnapshot = ReturnType<typeof snapshot>;
function finalPoints(p: Player) {
  const { list, value } = scoring(p);
  const points: Record<string, number> = {};
  for (const c of list) points[c] = (points[c] ?? 0) + value(c);
  return points;
}
export function remove(list: string[], c: string) {
  const i = list.indexOf(c);
  if (i < 0) throw Error("Missing " + c);
  list.splice(i, 1);
}
const action = (c: string) => is(c, "Action");
const treasure = (c: string) => is(c, "Treasure");
const victory = (c: string) => is(c, "Victory");

function treasureCoins(money: string[], silverBonus: number) {
  return (
    money.reduce((sum, c) => sum + cards[c].coins, 0) +
    (money.includes("Silver") ? silverBonus : 0)
  );
}

function preferPayment(plan: string[], previous?: string[]) {
  if (!previous) return true;
  if (plan.length !== previous.length) return plan.length < previous.length;
  const tokens = (names: string[]) =>
    names.filter((n) => n === "Jade Cup").length;
  return tokens(plan) > tokens(previous);
}

// Keep the best payment at each reachable total below the target.
// Group equal treasures so the first Silver always includes every Merchant.
export function payment(
  money: string[],
  needed: number,
  silverBonus: number,
): string[] {
  if (needed <= 0) return [];
  const counts = new Map<string, number>();
  for (const name of money) counts.set(name, (counts.get(name) ?? 0) + 1);
  const plans = new Map<number, string[]>([[0, []]]);
  let bestTotal = Infinity;
  let best: string[] | undefined;
  for (const [name, count] of counts) {
    for (const [subtotal, used] of [...plans]) {
      const bonus = name === "Silver" ? silverBonus : 0;
      for (let n = 1; n <= count; n++) {
        const total = subtotal + n * cards[name].coins + bonus;
        const plan = [...used, ...Array<string>(n).fill(name)];
        if (total >= needed) {
          if (
            total < bestTotal ||
            (total === bestTotal && preferPayment(plan, best))
          ) {
            bestTotal = total;
            best = plan;
          }
          break;
        }
        if (preferPayment(plan, plans.get(total))) plans.set(total, plan);
      }
    }
  }
  if (!best) throw new Error("Insufficient treasure for purchase");
  return best;
}

function emptyActivity(): TurnActivity {
  return {
    played: [],
    arrivals: [],
    tokens: 0,
    banked: 0,
    withdrawn: 0,
    bought: [],
    discarded: [],
    cleanup: [],
    income: {},
    paid: [],
  };
}

type LogEntry = {
  message: string;
  cards: string[];
  discardedBy?: number;
  incoming?: { seat: number; to: "discard" | "hand"; revision: number };
};

function cardList(names: string[]) {
  return groupCards(names)
    .map(([name, n]) => (n === 1 ? name : name + " ×" + n))
    .join(", ");
}

// All choices, including mid-attack reactions, suspend the same server-side turn.
export class Game {
  players: Player[];
  supply: Record<string, number> = {};
  trash: string[] = [];
  log: LogEntry[] = [];
  turn = 0;
  actions = 1;
  coins = 0;
  buys = 1;
  discount = 0;
  playedActions = 0;
  merchants = 0;
  prompt: Prompt | null = null;
  revision = 0;
  winners: number[] = [];
  recaps: Recap[] = [];
  private activity = emptyActivity();
  private events?: MatchEvent[];
  private reports?: ImpactReport[];
  private readonly firstSeat: number;
  private rounds?: RoundSnapshot[][];
  private roundStart = 0;
  // Sample everyone at the same instant, including any off-turn attacks
  // or reactions after a player's turn. Undo cannot cross cleanup.
  private recordRound() {
    if (!this.rounds || !this.events) return;
    const points = this.players.map(snapshot);
    for (let i = this.roundStart; i < this.events.length; i++) {
      const { seat, kind } = this.events[i];
      if (kind === "draw") points[seat].drawn++;
      if (kind === "trash") points[seat].trashed++;
      if (kind === "gain" || kind === "buy") points[seat].gained++;
    }
    this.roundStart = this.events.length;
    this.rounds.push(points);
  }
  private source = "";
  private track(
    kind: EventKind,
    name: string,
    amount = 1,
    target = "",
    seat = this.turn,
  ) {
    this.events?.push({ kind, name, amount, target, seat });
  }
  private grant(kind: "action" | "extraBuy" | "discount", amount = 1) {
    if (kind === "action") this.actions += amount;
    else if (kind === "extraBuy") this.buys += amount;
    else this.discount += amount;
    if (amount) this.track(kind, this.source, amount);
  }
  private intoHand(p: Player, name: string, source: string) {
    if (this.events && source)
      this.track(
        "draw",
        source,
        p.hand.filter((t) => t === name).length,
        name,
        this.players.indexOf(p),
      );
    p.hand.push(name);
  }
  private leaveHand(p: Player, name: string) {
    remove(p.hand, name);
    this.track("leave", name, 1, "", this.players.indexOf(p));
  }
  private trashed(p: Player, name: string, source = this.source) {
    this.trash.push(name);
    this.track("lost", name, 1, "", this.players.indexOf(p));
    if (p === this.current) this.track("trash", source, 1, name);
    else this.track("destroyed", source);
  }
  // Number of physical Duration cards already in play when the turn began.
  private carried = 0;
  private flow: Steps;
  private readonly random: () => number;
  private history: ReturnType<Game["checkpoint"]>[] = [];

  // An Action and its nested decisions form one move. At these two prompts
  // there are no suspended card effects to reconstruct when restoring state.
  private checkpoint(phase: "action" | "buy") {
    return {
      phase,
      eventCount: this.events?.length,
      state: structuredClone({
        players: this.players,
        supply: this.supply,
        trash: this.trash,
        log: this.log,
        actions: this.actions,
        coins: this.coins,
        buys: this.buys,
        discount: this.discount,
        playedActions: this.playedActions,
        merchants: this.merchants,
        activity: this.activity,
      }),
    };
  }
  private get canUndo() {
    return this.history.length > 0 && this.prompt?.seat === this.turn;
  }

  private take(p: Player, n: number) {
    if (p.deck.length < n)
      p.deck.push(...shuffle(p.discard.splice(0), this.random));
    const taken = p.deck.splice(0, n);
    // Drawing, inspecting, or revealing cards can never be undone, even
    // when an effect puts them right back in the same order.
    if (taken.length) this.history.length = 0;
    return taken;
  }
  private draw(
    p: Player,
    n: number,
    source = p === this.current ? this.source : "",
  ) {
    const taken = this.take(p, n);
    if (!source || !this.events) p.hand.push(...taken);
    else for (const t of taken) this.intoHand(p, t, source);
  }

  constructor(
    names: string[],
    set: string[],
    first = Math.floor(Math.random() * names.length),
    random = Math.random,
    recordMatch = true,
  ) {
    if (recordMatch) this.events = [];
    this.random = random;
    this.firstSeat = first;
    this.turn = first;
    this.players = names.map((name) => {
      const p = {
        name,
        deck: shuffle(
          [...Array(7).fill("Copper"), ...Array(3).fill("Estate")],
          random,
        ),
        hand: [],
        discard: [],
        played: [],
        aside: [],
        pending: [],
        tokens: 0,
        turns: 0,
        bank: 0,
      };
      this.draw(p, 5, "");
      return p;
    });
    for (const c of [...basicSupply(set), ...sorted(set)])
      this.supply[c] = victory(c) ? (names.length === 2 ? 8 : 12) : 10;
    Object.assign(this.supply, {
      Copper: 60 - 7 * names.length,
      Silver: 40,
      Gold: 30,
      Curse: 10 * (names.length - 1),
    });
    if (recordMatch) this.rounds = [this.players.map(snapshot)];
    this.flow = this.run();
    this.advance("");
  }
  get current() {
    return this.players[this.turn];
  }
  private get silverBonus() {
    return this.current.played.includes("Silver") ? 0 : this.merchants;
  }
  private earn(source: string, amount: number) {
    if (!amount) return;
    this.track(source === "Bank" ? "withdraw" : "coins", source, amount);
    this.coins += amount;
    const { income } = this.activity;
    income[source] = (income[source] ?? 0) + amount;
  }
  private award(source: string, n = 1) {
    this.track("token", source, n);
    this.current.tokens += n;
    this.activity.tokens += n;
    this.note(
      this.current.name +
        " earned " +
        n +
        " VP token" +
        (n === 1 ? "" : "s") +
        " (" +
        source +
        ").",
      source,
    );
  }
  private deposit(name: string, n: number) {
    this.track("deposit", name, n);
    this.current.bank += n;
    this.activity.banked += n;
    this.note(
      this.current.name +
        " banked " +
        n +
        (n === 1 ? " coin" : " coins") +
        " (" +
        name +
        ").",
      name,
    );
  }
  private applyBenefits(name: string, b: Benefits) {
    if (b.draw) this.draw(this.current, b.draw);
    if (b.actions) this.grant("action", b.actions);
    if (b.buys) this.grant("extraBuy", b.buys);
    this.earn(name, b.coins ?? 0);
    if (b.discount) this.grant("discount", b.discount);
    if (b.bank) this.deposit(name, b.bank);
    if (b.tokens) this.award(name, b.tokens);
  }
  private playTreasures(names: string[]) {
    if (!names.length) return;
    const p = this.current;
    if (names.includes("Silver")) this.earn("Merchant", this.silverBonus);
    for (const name of names) {
      remove(p.hand, name);
      this.track("play", name);
      this.earn(name, cards[name].coins);
      if (name === "Jade Cup") this.award(name);
      this.activity.played.push(name);
      p.played.push(name);
    }
    this.note(p.name + " played " + cardList(names) + ".", ...names);
  }
  private affordable(money: string[]) {
    if (!this.buys) return [];
    const budget =
      this.coins + this.current.bank + treasureCoins(money, this.silverBonus);
    return this.available.filter((c) => this.cost(c) <= budget);
  }
  private buy(name: string, money: string[]) {
    // Reserve only the treasures needed now. Surplus carries over to later buys.
    const price = this.cost(name);
    // Spend temporary income first. A bank withdrawal only covers a shortfall.
    const short = price - this.coins - treasureCoins(money, this.silverBonus);
    if (short > 0) {
      this.playTreasures(money.slice());
      this.current.bank -= short;
      this.activity.withdrawn += short;
      this.earn("Bank", short);
      this.note(
        this.current.name +
          " spent " +
          short +
          (short === 1 ? " banked coin." : " banked coins."),
      );
    } else
      this.playTreasures(payment(money, price - this.coins, this.silverBonus));
    this.coins -= price;
    this.buys--;
    this.track("buy", name, price);
    this.activity.paid.push(price);
    this.activity.bought.push(name);
    this.gain(this.current, name, "discard", price);
    if (name === "Silk Bale") this.award(name);
    if (name === "Coin Pouch" || (name === "Blue Urn" && !this.current.bank))
      this.deposit(name, 1);
    if (name === "Star Ruby") this.deposit(name, 2);
  }
  get empty() {
    return Object.values(this.supply).filter((n) => !n).length;
  }
  get available() {
    return Object.keys(this.supply).filter((c) => this.supply[c] > 0);
  }
  cost(c: string) {
    return Math.max(0, cards[c].cost - this.discount);
  }
  private record(entry: LogEntry) {
    this.log = [entry, ...this.log.slice(0, 119)];
  }
  private note(message: string, ...visible: string[]) {
    this.record({ message, cards: [...new Set(visible)] });
  }
  // Gains and cards leaving play also go to this pile, but are already logged separately.
  private discard(p: Player, source: string, ...names: string[]) {
    if (!names.length) return;
    if (p !== this.current && is(source, "Attack"))
      this.track("forced", source, names.length);
    p.discard.push(...names);
    this.record({
      message: p.name + " discarded " + cardList(names) + " (" + source + ").",
      cards: [...new Set(names)],
      discardedBy: this.players.indexOf(p),
    });
    if (p === this.current) {
      const list =
        source === "Cleanup" ? this.activity.cleanup : this.activity.discarded;
      list.push(...names);
    }
  }
  private advance(value: string) {
    const next = this.flow.next(value);
    this.prompt = next.done ? null : next.value;
    this.revision++;
  }
  move(seat: number, revision: number, value: string, byBot = false) {
    if (this.revision !== revision || !this.prompt || this.prompt.seat !== seat)
      return false;
    if (value === "Undo") {
      if (byBot || !this.canUndo) return false;
      const { phase, state, eventCount } = this.history.pop()!;
      if (this.events && eventCount !== undefined)
        this.events.length = eventCount;
      this.source = "";
      Object.assign(this, state);
      this.flow = this.run(phase);
      // Advance the revision, even when returning to an earlier prompt.
      this.advance("");
      return true;
    }
    if (!this.prompt.options.includes(value)) return false;
    const active = this.turn;
    const completedTurns = this.current.turns;
    const activity = this.activity;
    const phase = this.prompt.kind;
    if (byBot || seat !== active || value === "End turn")
      this.history.length = 0;
    else if (phase === "action" || phase === "buy")
      this.history.push(this.checkpoint(phase));
    this.advance(value);
    if (this.prompt?.seat !== active) this.history.length = 0;
    // Automatic passes can return control to the same seat on a new turn.
    if (this.players[active].turns !== completedTurns) {
      if (byBot && seat === active) {
        this.recaps.unshift({
          id: this.revision,
          seat: active,
          turn: completedTurns + 1,
          ...activity,
        });
        this.recaps.length = Math.min(12, this.recaps.length);
      }
    }
    return true;
  }
  view(index: number) {
    const p = this.players[index];
    return {
      turn: this.turn,
      firstSeat: this.firstSeat,
      recaps: this.recaps,
      revision: this.revision,
      canUndo: index === this.turn && this.canUndo,
      hand: p.hand,
      supply: this.supply,
      trash: this.trash,
      actions: this.actions,
      coins: this.coins,
      handCoins:
        (this.prompt?.kind === "buy" || this.prompt?.kind === "action") &&
        this.buys > 0 &&
        this.prompt.seat === index
          ? treasureCoins(p.hand.filter(treasure), this.silverBonus)
          : 0,
      buys: this.buys,
      discount: this.discount,
      log: this.log,
      prompt: this.prompt?.seat === index ? this.prompt : null,
      waiting: this.prompt?.seat,
      phase: this.prompt?.kind,
      winners: this.winners,
      reports: this.reports,
      rounds: this.winners.length ? this.rounds : undefined,
      players: this.players.map((q, i) => ({
        name: q.name,
        turns: q.turns,
        hand: q.hand.length,
        deck: q.deck.length,
        discard: q.discard.length,
        top: q.discard.at(-1),
        played: q.played,
        pending: q.pending,
        tokens: q.tokens,
        bank: q.bank,
        vp: this.winners.length || i === index ? score(q) : null,
        collection: this.winners.length ? sorted(owned(q)) : undefined,
      })),
    };
  }
  *ask(
    p: Player,
    kind: string,
    title: string,
    options: string[],
    source = "",
    context = "",
  ): Steps<string> {
    if (!options.length) return "";
    return yield {
      seat: this.players.indexOf(p),
      kind,
      title,
      options: [...new Set(options)],
      source,
      context,
    };
  }
  gain(
    p: Player,
    c: string,
    where: "deck" | "discard" | "hand" = "discard",
    paid?: number,
  ) {
    if (!this.supply[c]) return;
    if (paid === undefined) {
      this.track(
        "gain",
        p === this.current ? this.source : "",
        1,
        c,
        this.players.indexOf(p),
      );
      if (c === "Curse" && p !== this.current) this.track("curse", this.source);
    }
    this.supply[c]--;
    if (where === "deck") p.deck.unshift(c);
    else p[where].push(c);
    if (paid === undefined) {
      const entry: LogEntry = {
        message: p.name + " gained " + c + ".",
        cards: [c],
      };
      // Preserve the destination even when a later move covers the pile.
      if (p !== this.current && where !== "deck") {
        entry.incoming = {
          seat: this.players.indexOf(p),
          to: where,
          revision: this.revision + 1,
        };
      }
      this.record(entry);
    } else
      this.note(
        p.name +
          " bought " +
          c +
          " for " +
          paid +
          (paid === 1 ? " coin." : " coins."),
        c,
      );
  }
  *select(
    p: Player,
    source: string,
    kind: "trash" | "discard",
    count: number,
    optional = false,
  ): Steps<number> {
    let n = 0;
    while (n < count && p.hand.length) {
      const remaining = Math.min(count - n, p.hand.length);
      const title =
        kind === "trash"
          ? "Trash a card (" + (n + 1) + " of " + count + ")"
          : optional
            ? count === 1
              ? "Discard 1 card?"
              : "Discard any number"
            : "Discard " + remaining + (remaining === 1 ? " card" : " cards");
      const c = yield* this.ask(
        p,
        kind,
        title,
        [...p.hand, ...(optional ? ["Done"] : [])],
        source,
      );
      if (c === "Done") break;
      this.leaveHand(p, c);
      if (kind === "trash") {
        this.trashed(p, c, source);
        this.note(p.name + " trashed " + c + ".", c);
      } else this.discard(p, source, c);
      n++;
    }
    return n;
  }
  *run(phase: "start" | "action" | "buy" = "start"): Steps {
    let autoPasses = 0;
    while (true) {
      const p = this.current;
      if (phase === "start") {
        this.coins = this.discount = this.merchants = this.playedActions = 0;
        this.buys = this.actions = 1;
        this.note(p.name + " · Turn " + (p.turns + 1));
        this.carried = p.played.length;
        for (const name of p.pending.splice(0)) {
          const next = cards[name].next!;
          this.activity.arrivals.push(name);
          this.track("arrival", name);
          this.source = name;
          this.applyBenefits(name, next);
          this.source = "";
          this.note(
            p.name +
              " resolved " +
              name +
              " · " +
              describe(next).join(", ") +
              ".",
            name,
          );
        }
      }
      let bought = phase === "buy" && this.activity.bought.length > 0;
      while (phase !== "buy" && this.actions && p.hand.some(action)) {
        autoPasses = 0;
        const money = p.hand.filter(treasure);
        const c = yield* this.ask(p, "action", "Play an Action or buy a card", [
          ...p.hand.filter(action),
          ...money.map((name) => "Play " + name),
          ...this.affordable(money).map((name) => "Buy " + name),
          "Skip actions",
        ]);
        if (c === "Skip actions") break;
        // Distinguish buying a pile from playing the same card in hand.
        if (c.startsWith("Buy ")) {
          this.buy(c.slice(4), money);
          bought = true;
          break;
        }
        if (c.startsWith("Play ")) {
          this.playTreasures([c.slice(5)]);
          break;
        }
        this.actions--;
        remove(p.hand, c);
        p.played.push(c);
        yield* this.play(c);
      }
      phase = "start";
      while (this.buys) {
        const money = p.hand.filter(treasure);
        const affordable = this.affordable(money);
        // Include free purchases. If nobody can act for a full circuit,
        // yield control instead of spinning forever on a stalled table.
        const canScore = !bought && money.includes("Jade Cup");
        if (
          !affordable.length &&
          !canScore &&
          autoPasses < this.players.length
        ) {
          autoPasses++;
          break;
        }
        autoPasses = 0;
        const choice = yield* this.ask(p, "buy", "Buy from the supply", [
          ...affordable,
          ...(!bought && money.length
            ? [...money.map((c) => "Play " + c), "Play treasures"]
            : []),
          "End turn",
        ]);
        if (choice === "End turn") break;
        if (choice.startsWith("Play ")) {
          this.playTreasures(
            choice === "Play treasures" ? money : [choice.slice(5)],
          );
        } else {
          this.buy(choice, money);
          bought = true;
        }
      }
      this.history.length = 0;
      if (this.events)
        this.events.push({
          seat: this.turn,
          kind: "end",
          name: "",
          amount:
            this.coins +
            treasureCoins(p.hand.filter(treasure), this.silverBonus),
          target: "",
          balance: p.bank,
        });
      // A repeated play creates multiple returns but only one physical card.
      p.discard.push(
        ...p.played.splice(0, this.carried),
        ...p.played.filter((name) => !cards[name].next),
      );
      p.played = p.played.filter((name) => cards[name].next);
      this.discard(p, "Cleanup", ...p.hand.splice(0));
      this.draw(p, 5);
      p.turns++;
      // Credit the next seat’s start-of-turn income to its own receipt.
      this.activity = emptyActivity();
      const finished =
        !this.supply.Province || this.supply.Sunspire === 0 || this.empty >= 3;
      if (
        this.rounds &&
        (finished || this.players.every((q) => q.turns === p.turns))
      )
        this.recordRound();
      if (finished) {
        const points = this.players.map(score);
        const best = Math.max(...points);
        const tie = this.players
          .map((_, i) => i)
          .filter((i) => points[i] === best);
        const fewest = Math.min(...tie.map((i) => this.players[i].turns));
        this.winners = tie.filter((i) => this.players[i].turns === fewest);
        if (this.events) {
          const log = this.events;
          this.reports = this.players.map((player, i) =>
            analyze(
              log.filter((e) => e.seat === i),
              finalPoints(player),
            ),
          );
          this.events = undefined;
        }
        return;
      }
      this.turn = (this.turn + 1) % this.players.length;
    }
  }
  *react(q: Player, c: string): Steps<boolean> {
    let blocked = false;
    while (true) {
      const opts = [];
      if (!blocked && q.hand.includes("Moat")) opts.push("Reveal Moat");
      if (q.hand.length >= 5 && q.hand.includes("Diplomat"))
        opts.push("Reveal Diplomat");
      if (!opts.length) break;
      const response = yield* this.ask(
        q,
        "reaction",
        this.current.name + " played " + c,
        [...opts, "Pass"],
        c,
      );
      if (response === "Pass") break;
      this.note(
        q.name + " revealed " + response.slice(7) + ".",
        response.slice(7),
      );
      if (response === "Reveal Moat") {
        blocked = true;
        this.track("block", "Moat", 1, "", this.players.indexOf(q));
      } else {
        this.draw(q, 2, "Diplomat");
        yield* this.select(q, "Diplomat", "discard", 3);
      }
    }
    return blocked;
  }
  *reorder(p: Player, c: string): Steps {
    const list = [...p.aside];
    const ordered: string[] = [];
    while (list.length > 1) {
      const t = yield* this.ask(
        p,
        "order",
        "Choose the next card from the top",
        list,
        c,
      );
      remove(list, t);
      ordered.push(t);
    }
    p.deck.unshift(...ordered, ...list);
    p.aside.length = 0;
  }
  *play(
    c: string,
    replay = false,
    kind: "play" | "free" | "repeat" | "revealPlay" = "play",
  ): Steps<boolean> {
    const parent = this.source;
    this.track(kind, c, 1, parent);
    this.source = c;
    const result = yield* this.resolveCard(c, replay);
    this.source = parent;
    return result;
  }
  private *resolveCard(c: string, replay: boolean): Steps<boolean> {
    const p = this.current,
      d = cards[c],
      h = p.hand;
    this.activity.played.push(c);
    this.note(p.name + " played " + c + ".", c);
    this.playedActions++;
    const others = [
      ...this.players.slice(this.turn + 1),
      ...this.players.slice(0, this.turn),
    ];
    const targets: Player[] = [];
    if (is(c, "Attack")) {
      // Even the absence of a reaction can give away a hidden hand.
      this.history.length = 0;
      for (const q of others) if (!(yield* this.react(q, c))) targets.push(q);
    }
    this.applyBenefits(c, d);
    if (d.next) p.pending.push(c);
    const choose = (
      kind: string,
      title: string,
      opts: string[],
      context = "",
    ) => this.ask(p, kind, title, opts, c, context);
    const upto = (n: number) => this.available.filter((t) => this.cost(t) <= n);
    const bonus = (b: string) => {
      if (b === "+1 action") this.grant("action");
      if (b === "+1 buy") this.grant("extraBuy");
      if (b === "+3 coins") this.earn(c, 3);
      if (b === "+1 coin") this.earn(c, 1);
      if (b === "+1 card") this.draw(p, 1);
      if (b === "Gain Gold") this.gain(p, "Gold");
    };
    switch (c) {
      case "Red Fox":
      case "Falcon":
        if (new Set(h).size === h.length) {
          if (c === "Red Fox") this.earn(c, 1);
          else this.grant("action", 2);
        }
        break;
      case "Berry Basket":
        if (new Set(h).size >= 3) this.earn(c, 1);
        break;
      case "Royal Stag":
        if (new Set(h).size >= 4) this.earn(c, 2);
        break;
      case "Glasshouse":
        if (new Set(h).size >= 5) this.grant("extraBuy");
        break;
      case "Moss Bridge":
        if (this.playedActions > 1) this.draw(p, 1);
        break;
      case "Herbalist":
      case "Money Changer": {
        const opts = h.filter((n) =>
          c === "Herbalist"
            ? h.indexOf(n) !== h.lastIndexOf(n)
            : n === "Copper",
        );
        if (!opts.length) break;
        const t = yield* choose("trash", d.text, [...opts, "Done"]);
        if (t !== "Done") {
          this.leaveHand(p, t);
          this.trashed(p, t);
          this.note(p.name + " trashed " + t + ".", t);
          if (c === "Money Changer") this.deposit(c, 2);
        }
        break;
      }
      case "Timber Mill":
        if (new Set(h).size < h.length) this.earn(c, 1);
        break;
      case "Ranger":
      case "Warden": {
        const ranger = c === "Ranger";
        const have = new Set(owned(p));
        const opts = upto(ranger ? 4 : 5).filter(
          (n) => !have.has(n) && (!ranger || action(n)),
        );
        const t = yield* choose("gain", d.text, opts);
        if (t) this.gain(p, t, ranger ? "hand" : "discard");
        break;
      }
      case "Hollow Oak":
        this.earn(c, Math.min(3, new Set(h.filter(victory)).size));
        break;
      case "Field Guide":
      case "Stone Circle": {
        const n = new Set(this.activity.played.filter(action)).size;
        if (c === "Field Guide") this.draw(p, Math.min(3, n));
        else this.earn(c, Math.min(4, n));
        break;
      }
      case "Tree Village":
        if (new Set(h.filter(action)).size >= 2) this.draw(p, 1);
        break;
      case "Spice Stall":
      case "Bathhouse":
        if (!p.bank) this.deposit(c, 1);
        break;
      case "Night Lamp":
        if (p.bank) this.earn(c, 1);
        break;
      case "Silk Tent":
        if (p.bank) this.draw(p, 2);
        break;
      case "Brass Scales":
        if (h.includes("Silver")) this.deposit(c, 1);
        break;
      case "Jeweler":
        if (h.some((n) => treasure(n) && this.cost(n) >= 5)) this.deposit(c, 2);
        break;
      case "Minstrels":
        if (p.bank) this.grant("action");
        else this.deposit(c, 1);
        break;
      case "Patron":
        if (p.bank >= 3) this.draw(p, 2);
        break;
      case "Net Mender":
        if (yield* this.select(p, c, "discard", 1, true)) this.draw(p, 2);
        break;
      case "Flying Fish":
      case "Pearl Palace":
        if (p.played.some((n) => cards[n].next))
          this.earn(c, c === "Flying Fish" ? 1 : 2);
        break;
      case "Dockhand":
        if (this.playedActions === 1) this.grant("extraBuy");
        break;
      case "Base Camp":
      case "Star Pilot": {
        const options = p.discard.filter((n) =>
          c === "Star Pilot" ? cards[n].next : action(n) && !h.includes(n),
        );
        if (!options.length) break;
        const t = yield* choose(
          "recover",
          c === "Star Pilot"
            ? "Return a Duration to your hand?"
            : "Return an Action to your hand?",
          [...options, "Pass"],
        );
        if (t !== "Pass") {
          remove(p.discard, t);
          h.push(t);
          this.note(p.name + " recovered " + t + ".", t);
        }
        break;
      }
      case "Trail Scout":
      case "Pearl Hunter": {
        const t = this.take(p, 1)[0];
        if (t) {
          this.intoHand(p, t, c);
          this.note(p.name + " revealed " + t + ".", t);
          if (c === "Trail Scout" ? action(t) : treasure(t)) this.earn(c, 2);
        }
        break;
      }
      case "Hidden Cove": {
        const t = yield* choose(
          "gain",
          "Gain a card up to 3 · Durations go to hand",
          upto(3),
        );
        if (t) this.gain(p, t, cards[t].next ? "hand" : "discard");
        break;
      }
      case "Fleet Admiral":
        this.earn(c, Math.min(3, p.played.filter((n) => cards[n].next).length));
        break;
      case "Fish Auction":
      case "Silk Trader":
      case "Glassblower": {
        const fish = c === "Fish Auction";
        const opts = h.filter(fish ? victory : treasure);
        if (!opts.length) break;
        const t = yield* choose(
          "discard",
          fish
            ? "Discard a Victory card for +2 Coins?"
            : c === "Silk Trader"
              ? d.text
              : "Discard a Treasure for a VP token and a card?",
          [...opts, "Done"],
        );
        if (t !== "Done") {
          this.leaveHand(p, t);
          this.discard(p, c, t);
          if (fish) this.earn(c, 2);
          else if (c === "Silk Trader") this.deposit(c, cards[t].coins + 1);
          else {
            this.award(c);
            this.draw(p, 1);
          }
        }
        break;
      }
      case "Coin Press":
      case "Gem Cutter":
      case "Lion Carver": {
        const opts = h.filter((n) =>
          c === "Lion Carver"
            ? victory(n)
            : n === (c === "Coin Press" ? "Copper" : "Silver"),
        );
        if (!opts.length) break;
        const t = yield* choose("trash", d.text, [...opts, "Done"]);
        if (t !== "Done") {
          this.leaveHand(p, t);
          this.trashed(p, t);
          this.note(p.name + " trashed " + t + ".", t);
          if (c === "Gem Cutter") this.gain(p, "Gold");
          else this.earn(c, c === "Coin Press" ? 1 : 3);
          this.award(c, c === "Coin Press" ? 1 : 2);
        }
        break;
      }
      case "Apiary":
        if (p.tokens) this.earn(c, 1);
        else this.award(c);
        break;
      case "Chronicler":
        if (this.playedActions >= 3) this.award(c);
        break;
      case "Guild House":
        if (p.tokens >= 3) this.draw(p, 1);
        break;
      case "Citrus Grove":
        if (p.tokens >= 2) this.grant("extraBuy");
        break;
      case "Sun Herald":
        if (!p.tokens) this.award(c);
        break;
      case "Paymaster":
        this.earn(c, Math.min(3, new Set(h.filter(treasure)).size));
        break;
      case "Silk Weaver":
        if (h.some(victory)) this.grant("action");
        break;
      case "Opera House":
        if (p.tokens >= 4) this.award(c);
        break;
      case "Coronation":
        if (h.includes("Province")) this.award(c);
        break;
      case "Gold Crucible":
        if (h.includes("Gold") || h.includes("Diamond")) this.award(c);
        break;
      case "High Aqueduct":
        if (p.tokens >= 3) this.earn(c, 1);
        break;
      case "Cellar":
        this.draw(p, yield* this.select(p, c, "discard", h.length, true));
        break;
      case "Chapel":
        yield* this.select(p, c, "trash", 4, true);
        break;
      case "Moneylender":
        if (
          h.includes("Copper") &&
          (yield* choose("money", "Trade a Copper for 3 coins?", [
            "Trash Copper",
            "Pass",
          ])) === "Trash Copper"
        ) {
          this.leaveHand(p, "Copper");
          this.trashed(p, "Copper");
          this.earn(c, 3);
        }
        break;
      case "Council Room":
        for (const q of others) this.draw(q, 1);
        break;
      case "Merchant":
        this.merchants++;
        break;
      case "Militia":
        for (const q of targets)
          yield* this.select(q, c, "discard", q.hand.length - 3);
        break;
      case "Witch":
        for (const q of targets) this.gain(q, "Curse");
        break;
      case "Poacher":
        yield* this.select(p, c, "discard", this.empty);
        break;
      case "Bureaucrat":
        this.gain(p, "Silver", "deck");
        for (const q of targets) {
          const t = yield* this.ask(
            q,
            "top",
            "Put a Victory card on your deck",
            q.hand.filter(victory),
            c,
          );
          if (t) {
            this.leaveHand(q, t);
            q.deck.unshift(t);
            this.note(q.name + " revealed " + t + ".", t);
          } else
            this.note(
              q.name +
                " showed " +
                (q.hand.join(", ") || "an empty hand") +
                ".",
              ...q.hand,
            );
        }
        break;
      case "Bandit":
        this.gain(p, "Gold");
        for (const q of targets) {
          const list = this.take(q, 2);
          q.aside = list;
          this.note(
            q.name + " showed " + (list.join(", ") || "no cards") + ".",
            ...list,
          );
          const opts = list.filter((t) => treasure(t) && t !== "Copper");
          const t =
            opts.length > 1
              ? yield* this.ask(q, "trash", "Trash one Treasure", opts, c)
              : opts[0];
          if (t) {
            remove(list, t);
            this.trashed(q, t);
            this.note(q.name + " trashed " + t + ".", t);
          }
          this.discard(q, c, ...q.aside.splice(0));
        }
        break;
      case "Master Builder":
      case "Workshop":
      case "Ironworks":
      case "Artisan": {
        const t = yield* choose(
          "gain",
          "Gain a card costing up to " + (c === "Artisan" ? 5 : 4),
          upto(c === "Artisan" ? 5 : 4),
        );
        this.gain(p, t, c === "Artisan" ? "hand" : "discard");
        if (c === "Master Builder" && victory(t)) this.award(c, 2);
        if (c === "Ironworks" && t) {
          if (action(t)) this.grant("action");
          if (treasure(t)) this.earn(c, 1);
          if (victory(t)) this.draw(p, 1);
        }
        if (c !== "Artisan") break;
      }
      // Artisan finishes in the same way as Courtyard.
      case "Courtyard":
      case "Secret Passage": {
        const t = yield* choose(
          "top",
          c === "Secret Passage"
            ? "Return a card to your deck"
            : "Place a card on your deck",
          h,
        );
        if (t) {
          const pos =
            c === "Secret Passage"
              ? Number(
                  yield* choose(
                    "position",
                    "Choose depth (0 is the top)",
                    Array.from({ length: p.deck.length + 1 }, (_, i) =>
                      String(i),
                    ),
                    t,
                  ),
                )
              : 0;
          this.leaveHand(p, t);
          p.deck.splice(pos, 0, t);
        }
        break;
      }
      case "Drydock":
      case "Mine":
      case "Remodel":
      case "Upgrade":
      case "Replace": {
        const dock = c === "Drydock",
          mine = c === "Mine",
          upgrade = c === "Upgrade";
        if (mine && !h.some(treasure)) break;
        const t = yield* choose(
          "trade",
          "Choose a card to trash",
          mine ? [...h.filter(treasure), "Pass"] : h,
        );
        if (!t || t === "Pass") break;
        this.leaveHand(p, t);
        this.trashed(p, t);
        this.note(p.name + " trashed " + t + ".", t);
        const cap = this.cost(t) + (mine || dock ? 3 : upgrade ? 1 : 2);
        const opts = upto(cap).filter(
          (x) =>
            (!dock || cards[x].next) &&
            (!mine || treasure(x)) &&
            (!upgrade || this.cost(x) === cap),
        );
        const next = yield* choose(
          "gain",
          "Gain " +
            (mine ? "a Treasure" : dock ? "a Duration" : "a card") +
            " costing " +
            (upgrade ? "exactly " : "up to ") +
            cap,
          opts,
        );
        if (next) {
          this.gain(
            p,
            next,
            mine
              ? "hand"
              : c === "Replace" && (action(next) || treasure(next))
                ? "deck"
                : "discard",
          );
          if (c === "Replace" && victory(next))
            for (const q of targets) this.gain(q, "Curse");
        }
        break;
      }
      case "Harbinger": {
        if (p.discard.length) {
          const t = yield* choose(
            "recover",
            "Place a discarded card on your deck?",
            [...p.discard, "Pass"],
          );
          if (t !== "Pass") {
            remove(p.discard, t);
            p.deck.unshift(t);
          }
        }
        break;
      }
      case "Sentry": {
        const list = this.take(p, 2);
        p.aside = [...list];
        for (const t of list) {
          const v = yield* choose(
            "inspect",
            "Inspecting " + list.join(" and ") + ". What happens to " + t + "?",
            ["Keep", "Discard", "Trash"],
            t,
          );
          if (v === "Keep") continue;
          remove(p.aside, t);
          if (v === "Trash") {
            this.trashed(p, t);
            this.note(p.name + " trashed " + t + ".", t);
          } else this.discard(p, c, t);
        }
        yield* this.reorder(p, c);
        break;
      }
      case "Library": {
        while (h.length < 7) {
          const t = this.take(p, 1)[0];
          if (!t) break;
          p.aside.push(t);
          if (
            action(t) &&
            (yield* choose(
              "library",
              "Draw " + t + "?",
              ["Keep", "Set aside"],
              t,
            )) === "Set aside"
          )
            continue;
          this.intoHand(p, p.aside.pop()!, c);
        }
        this.discard(p, c, ...p.aside.splice(0));
        break;
      }
      case "Throne Room": {
        if (!h.some(action)) break;
        const t = yield* choose("double", "Play an Action twice?", [
          ...h.filter(action),
          "Pass",
        ]);
        if (t !== "Pass") {
          remove(h, t);
          p.played.push(t);
          const trashed = yield* this.play(t, false, "free");
          yield* this.play(t, trashed, "repeat");
        }
        break;
      }
      case "Vassal": {
        const t = this.take(p, 1)[0];
        if (!t) break;
        this.discard(p, c, t);
        if (
          action(t) &&
          (yield* choose(
            "vassal",
            "Play " + t + " now?",
            ["Play", "Pass"],
            t,
          )) === "Play"
        ) {
          p.discard.pop();
          p.played.push(t);
          yield* this.play(t, false, "revealPlay");
        }
        break;
      }
      case "Bridge":
        this.grant("discount");
        break;
      case "Diplomat":
        if (h.length <= 5) this.grant("action", 2);
        break;
      case "Conspirator":
        if (this.playedActions >= 3) {
          this.grant("action");
          this.draw(p, 1);
        }
        break;
      case "Shanty Town":
        this.history.length = 0;
        this.note(
          p.name + " revealed " + (h.join(", ") || "an empty hand") + ".",
          ...h,
        );
        if (!h.some(action)) this.draw(p, 2);
        break;
      case "Baron":
        if (
          h.includes("Estate") &&
          (yield* choose("baron", "Discard an Estate for 4 coins?", [
            "Discard Estate",
            "Gain Estate",
          ])) === "Discard Estate"
        ) {
          this.leaveHand(p, "Estate");
          this.discard(p, c, "Estate");
          this.earn(c, 4);
        } else this.gain(p, "Estate");
        break;
      case "Mining Village":
        if (
          !replay &&
          (yield* choose("village", "Trash this Mining Village for 2 coins?", [
            "Keep",
            "Trash",
          ])) === "Trash"
        ) {
          remove(p.played, c);
          this.trashed(p, c);
          this.earn(c, 2);
          return true;
        }
        break;
      case "Mill":
        if (
          h.length &&
          (yield* choose("mill", "Discard two cards for 2 coins?", [
            "Discard",
            "Pass",
          ])) === "Discard" &&
          (yield* this.select(p, c, "discard", 2)) === 2
        )
          this.earn(c, 2);
        break;
      case "Steward": {
        const b = yield* choose("steward", "Choose a benefit", [
          "Draw two",
          "+2 coins",
          "Trash two",
        ]);
        if (b === "Draw two") this.draw(p, 2);
        else if (b === "Trash two") yield* this.select(p, c, "trash", 2);
        else this.earn(c, 2);
        break;
      }
      case "Nobles":
        if (
          (yield* choose("nobles", "Choose a benefit", [
            "Draw three",
            "+2 actions",
          ])) === "Draw three"
        )
          this.draw(p, 3);
        else this.grant("action", 2);
        break;
      case "Pawn":
      case "Courtier": {
        let count = 2,
          opts = ["+1 card", "+1 action", "+1 coin", "+1 buy"];
        if (c === "Courtier") {
          const t = yield* choose("show", "Reveal a card for bonuses", h);
          if (!t) break;
          this.history.length = 0;
          this.note(p.name + " revealed " + t + ".", t);
          count = cards[t].types.length;
          opts = ["+1 action", "+1 buy", "+3 coins", "Gain Gold"];
        }
        const selected: string[] = [];
        while (count--) {
          const b = yield* choose(
            "bonus",
            "Choose " + (count + 1) + " more",
            opts,
          );
          selected.push(b);
          remove(opts, b);
        }
        selected.forEach(bonus);
        break;
      }
      case "Lurker": {
        const available = this.available.filter(action),
          trashed = this.trash.filter(action);
        const b = yield* choose("lurker", "Choose an Action source", [
          "Trash from supply",
          "Gain from trash",
        ]);
        if (b === "Trash from supply") {
          const t = yield* choose(
            "destroy",
            "Trash an Action pile card",
            available,
          );
          if (t) {
            this.supply[t]--;
            this.trash.push(t); // Supply loss, not deck thinning.
            this.note(p.name + " trashed " + t + ".", t);
          }
        } else {
          const t = yield* choose(
            "gain",
            "Take an Action from the trash",
            trashed,
          );
          if (t) {
            remove(this.trash, t);
            p.discard.push(t);
            this.track("gain", c, 1, t);
            this.note(p.name + " recovered " + t + ".", t);
          }
        }
        break;
      }
      case "Masquerade": {
        this.history.length = 0;
        const circle = [p, ...others].filter((q) => q.hand.length);
        const gifts: string[] = [];
        for (const q of circle)
          gifts.push(
            yield* this.ask(
              q,
              "pass",
              "Pass a card to the next player",
              q.hand,
              c,
            ),
          );
        circle.forEach((q, i) => {
          const next = circle[(i + 1) % circle.length];
          this.leaveHand(q, gifts[i]);
          this.track("lost", gifts[i], 1, "", this.players.indexOf(q));
          this.track(
            "gain",
            next === p ? c : "",
            1,
            gifts[i],
            this.players.indexOf(next),
          );
          next.hand.push(gifts[i]);
        });
        yield* this.select(p, c, "trash", 1, true);
        break;
      }
      case "Minion":
        if (
          (yield* choose("minion", "Choose a benefit", [
            "+2 coins",
            "Redraw hands",
          ])) === "+2 coins"
        )
          this.earn(c, 2);
        else
          for (const q of [p, ...targets])
            if (q === p || q.hand.length >= 5) {
              for (const name of q.hand)
                this.track("leave", name, 1, "", this.players.indexOf(q));
              this.discard(q, c, ...q.hand.splice(0));
              this.draw(q, 4);
            }
        break;
      case "Patrol": {
        const list = this.take(p, 4);
        this.note(
          p.name + " revealed " + (list.join(", ") || "nothing") + ".",
          ...list,
        );
        for (const t of list)
          if (victory(t) || t === "Curse") this.intoHand(p, t, c);
          else p.aside.push(t);
        yield* this.reorder(p, c);
        break;
      }
      case "Swindler":
        for (const q of targets) {
          const t = this.take(q, 1)[0];
          if (!t) continue;
          this.trashed(q, t);
          this.note(q.name + " trashed " + t + ".", t);
          this.gain(
            q,
            yield* choose(
              "swindle",
              "Replace " + t + " for " + q.name,
              this.available.filter((x) => this.cost(x) === this.cost(t)),
            ),
          );
        }
        break;
      case "Torturer":
        for (const q of targets) {
          if (
            (yield* this.ask(
              q,
              "torture",
              "Choose your penalty",
              ["Discard two", "Take Curse"],
              c,
            )) === "Discard two"
          )
            yield* this.select(q, c, "discard", 2);
          else this.gain(q, "Curse", "hand");
        }
        break;
      case "Trading Post":
        if ((yield* this.select(p, c, "trash", 2)) === 2)
          this.gain(p, "Silver", "hand");
        break;
      case "Wishing Well": {
        const guess = yield* choose(
          "guess",
          "Name your top card",
          Object.keys(this.supply),
        );
        const t = this.take(p, 1)[0];
        if (t) {
          this.note(
            p.name + " guessed " + guess + " and revealed " + t + ".",
            guess,
            t,
          );
          if (t === guess) this.intoHand(p, t, c);
          else p.deck.unshift(t);
        }
        break;
      }
    }
    return false;
  }
}
export type GameView = ReturnType<Game["view"]>;
