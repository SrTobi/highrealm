import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import {
  Swords,
  Undo2,
  ArrowDownToLine,
  SearchCheck,
  Castle,
  DoorOpen,
  BookOpen,
  Volume2,
  Pencil,
  Crown,
  X,
  ChevronRight,
  ChevronLeft,
  Coins,
  Dices,
  LogOut,
  ShoppingBag,
  Zap,
  Check,
  Copy,
  Bot,
  Trash2,
  Search,
  VolumeX,
  ScrollText,
  Trees,
  Moon,
  Anchor,
  Sun,
  Layers,
  Shield,
  Users,
} from "lucide-react";
import {
  basic,
  basicSupply,
  royalSupply,
  cardSet,
  sets,
  cards,
  kingdom,
  presets,
  shuffle,
  sorted,
} from "./cards.ts";
import { personalities } from "./strategy.ts";
import { describe } from "./expansions.ts";
import type { GameView } from "./game.ts";
import "@fontsource/cinzel/latin-600.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";

import "./style.css";
import { CardFace, Tile } from "./CardFace.tsx";
import { boardChoices, groupCards, handForDisplay } from "./turns.ts";
import {
  TurnPopup,
  RecapContent,
  CardThumb,
  CardCollection,
} from "./Recap.tsx";
import "./turns.css";
import { handGap, handRows, useHandSize } from "./hand.ts";
import { useCardMotion } from "./motion.ts";

import { LocalTable, type Room, type Entry } from "./local.ts";
import { art } from "./assets.ts";

const backend = import.meta.env.VITE_GAME_SERVER_URL || undefined;
const local =
  import.meta.env.MODE === "pages" && !backend ? new LocalTable() : null;
const socket = local ? null : io(backend, { autoConnect: false });
const seatKey = backend ? "table:" + location.pathname + ":" + backend : "seat";
const send = (command: string, value?: unknown, revision?: number) => {
  if (local) local.command(command, value, revision);
  else if (socket?.connected) socket.emit("command", command, value, revision);
};
type Page =
  | "home"
  | "profile"
  | "guide"
  | "library"
  | "solo"
  | "create"
  | "join"
  | "leave"
  | "edit"
  | "log"
  | "players"
  | "trash";

const faces = [7, 25, 44, 43, 33, 58, 19, 29, 57, 35, 36, 60];
function Avatar({ id }: { id: number }) {
  return (
    <img
      className="avatar"
      alt=""
      src={id === -1 ? art("mode0") : art(id < 0 ? (id === -2 ? 36 : 43) : id)}
    />
  );
}
let sound: AudioContext | undefined;
function clickSound() {
  if (localStorage.silent === "true" || !window.AudioContext) return;
  sound ??= new AudioContext();
  const a = sound,
    o = a.createOscillator(),
    v = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(660, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(320, a.currentTime + 0.065);
  v.gain.setValueAtTime(0.035, a.currentTime);
  v.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.12);
  o.connect(v).connect(a.destination);
  o.start();
  o.stop(a.currentTime + 0.13);
}
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("button")) clickSound();
});
function Crest() {
  return (
    <svg className="crest" viewBox="0 0 240 56" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="gold" x2="0" y2="1">
          <stop stopColor="#fff3ac" />
          <stop offset=".52" stopColor="#edbf69" />
          <stop offset="1" stopColor="#bc792f" />
        </linearGradient>
        <g id="vine" fill="url(#gold)">
          <path d="M0 33L77 31 89 33 77 35Z M40 32Q65 26 74 31Q59 30 55 31Z M73 30Q57 26 59 20Q69 21 73 30M80 31Q78 21 68 16Q81 18 80 31M81 36Q70 46 58 42Q65 37 81 36M87 36Q85 43 75 47Z" />
          <path
            d="M84 33Q66 18 56 24T39 28M85 34Q70 34 61 38T43 36"
            stroke="#eac173"
            strokeWidth="1.2"
          />
          <path d="M22 33l5-3 5 3-5 3Z" />
        </g>
      </defs>
      <use href="#vine" />
      <use href="#vine" transform="translate(240) scale(-1 1)" />
      <g fill="url(#gold)">
        <path d="M92 16L106 28L105 14L114 25L120 5L126 25L135 14L134 28L148 16L140 40Q120 36 100 40Z" />
        <path d="M100 42Q120 38 140 42V46Q120 42 100 46ZM100 48Q120 44 140 48L139 51Q120 48 101 51Z" />
        {[91, 105, 120, 135, 149].map((x, i) => (
          <circle key={x} cx={x} cy={[15, 12, 4, 12, 15][i]} r="2.35" />
        ))}
      </g>
      <path
        fill="#573e29"
        d="M120 21l3 7-3 6-3-6zM105 30l4 4-2 2zM135 30l-4 4 2 2z"
      />
    </svg>
  );
}
function Home({ open }: { open: (p: Page) => void }) {
  return (
    <main className="home">
      <div className="brand">
        <Crest />
        <h1>Highrealm</h1>
        <div className="tagline">
          <i />
          Build your deck. Forge your kingdom.
          <i />
        </div>
      </div>
      <div className="modes">
        {(
          [
            ["solo", "Play vs AI", "Challenge the computer", Swords],
            local
              ? ["library", "Card Library", "Explore the cards", Layers]
              : ["create", "Create Room", "Host a game for friends", Castle],
            local
              ? ["guide", "How to Play", "Learn the rules", BookOpen]
              : ["join", "Join Room", "Enter a room code", DoorOpen],
          ] satisfies [Page, string, string, typeof Swords][]
        ).map(([id, title, sub, Icon], i) => (
          <button className="mode" key={id} onClick={() => open(id)}>
            <img src={art("mode" + i)} alt="" />
            <span className="engraving" />
            <span className="labels">
              <span className="emblem">
                <i />
                <Icon strokeWidth={1.65} />
                <i />
              </span>
              <strong>{title}</strong>
              <small>{sub}</small>
            </span>
            <ChevronRight className="mobile-arrow" />
          </button>
        ))}
      </div>
      {local ? (
        <p className="solo-note">Solo play · Games end when you reload</p>
      ) : (
        <button className="library-link" onClick={() => open("library")}>
          <Layers size={21} />
          Card Library
        </button>
      )}
    </main>
  );
}
function Modal({
  title,
  close,
  children,
  wide = false,
  card = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  card?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const e = ref.current!;
    e.showModal();
    return () => e.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={card ? "inspection" : wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <div className="modal-title">
          <h2>{card ? cardSet(title) : title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Catalog({
  inspect,
  selection,
  toggle,
}: {
  inspect: (name: string) => void;
  selection?: string[];
  toggle?: (name: string) => void;
}) {
  const [query, filter] = useState(""),
    [pack, setPack] = useState("All cards");
  const list = sets[pack] ?? kingdom;
  const supply = selection
    ? []
    : [...basic, ...royalSupply].filter(
        (n) => pack === "All cards" || cardSet(n) === pack,
      );
  const results = [...supply, ...sorted(list)].filter((n) =>
    [n, ...cards[n].types]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="search">
        <Search size={18} />
        <input
          aria-label="Search cards"
          placeholder="Search by name or type"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <select
          aria-label="Card set"
          value={pack}
          onChange={(e) => setPack(e.target.value)}
        >
          {["All cards", ...Object.keys(sets)].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="catalog">
        {results.map((n) => (
          <Tile
            key={n}
            name={n}
            marked={selection?.includes(n)}
            onClick={() => (toggle ? toggle(n) : inspect(n))}
          />
        ))}
      </div>
      {!results.length && <p>No cards match your search.</p>}
    </>
  );
}
function presetGroup(list: string[]) {
  const packs = new Set(list.map(cardSet));
  if (
    [...packs].filter((s) => s !== "Highrealm" && s !== "Veiled Court").length >
    1
  )
    return "Mixed expansions";
  return [...Object.keys(sets)].reverse().find((s) => packs.has(s));
}
function Setup({
  page,
  room,
  close,
  enter,
  inspect,
}: {
  page: Page;
  room?: Room;
  close: () => void;
  enter: (data: Entry) => void;
  inspect: (n: string) => void;
}) {
  const [pick, setPick] = useState(room?.set ?? presets["First Settlement"]);
  const [bots, setBots] = useState(1);
  const [custom, setCustom] = useState(false);
  const [label, setLabel] = useState(
    Object.keys(presets).find(
      (k) => sorted(presets[k]).join() === sorted(pick).join(),
    ) ?? "Custom",
  );
  const solo = page === "solo";
  const [mix, setMix] = useState(Object.keys(sets));
  function randomize(packs: string[]) {
    setPick(shuffle(packs.flatMap((s) => sets[s])).slice(0, 10));
  }
  function change(v: string) {
    setLabel(v);
    if (v === "Custom") {
      setCustom(true);
      return;
    }
    if (presets[v]) setPick(presets[v]);
    else randomize(v === "Random mix" ? mix : [v.slice(7)]);
  }
  if (custom)
    return (
      <Modal
        title={"Choose cards · " + pick.length + "/10"}
        close={() => setCustom(false)}
        wide
      >
        <Catalog
          inspect={inspect}
          selection={pick}
          toggle={(n) =>
            setPick(
              pick.includes(n)
                ? pick.filter((x) => x !== n)
                : pick.length < 10
                  ? [...pick, n]
                  : pick,
            )
          }
        />
        <div className="sticky row">
          <button className="btn" onClick={() => setPick([])}>
            Clear
          </button>
          <button
            className="btn primary"
            disabled={pick.length !== 10}
            onClick={() => setCustom(false)}
          >
            Use Kingdom
          </button>
        </div>
      </Modal>
    );
  return (
    <Modal
      title={solo ? "Play vs AI" : room ? "Change Kingdom" : "Create Room"}
      close={close}
      wide
    >
      {solo && (
        <div className="between field">
          <strong>AI opponents</strong>
          <div className="row">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                className={"btn " + (n === bots ? "chosen" : "")}
                onClick={() => setBots(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="between field">
        <strong>Kingdom</strong>
        <div className="row">
          <select
            aria-label="Kingdom"
            value={label}
            onChange={(e) => change(e.target.value)}
          >
            {[...Object.keys(sets), "Mixed expansions"].map((s) => (
              <optgroup label={s} key={s}>
                {Object.keys(presets)
                  .filter((k) => presetGroup(presets[k]) === s)
                  .map((k) => (
                    <option key={k}>{k}</option>
                  ))}
              </optgroup>
            ))}
            {[
              ...Object.keys(sets).map((s) => "Random " + s),
              "Random mix",
              "Custom",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <button
            className="btn"
            aria-label="Random Kingdom"
            onClick={() =>
              change(label.startsWith("Random") ? label : "Random mix")
            }
          >
            <Dices size={19} />
          </button>
        </div>
      </div>
      {label === "Random mix" && (
        <div role="group" aria-label="Sets to shuffle" className="set-picker">
          {Object.keys(sets).map((s) => {
            const selected = mix.includes(s);
            return (
              <button
                key={s}
                data-set={s}
                aria-pressed={selected}
                disabled={selected && mix.length === 1}
                onClick={() => {
                  const packs = selected
                    ? mix.filter((n) => n !== s)
                    : [...mix, s];
                  setMix(packs);
                  randomize(packs);
                }}
              >
                {selected && <Check size={14} />}
                {s}
              </button>
            );
          })}
        </div>
      )}
      <div className="set-notes">
        {pick.some((n) => cardSet(n) === "Wildwood") && (
          <span>
            <Trees size={15} /> Different card names unlock bonuses
          </span>
        )}
        {pick.some((n) => cardSet(n) === "Moonlit Bazaar") && (
          <span>
            <Moon size={15} /> Banked coins last between turns
          </span>
        )}
        {pick.some((n) => cards[n].next) && (
          <span>
            <Anchor size={15} /> Durations resolve next turn
          </span>
        )}
        {pick.some((n) => cardSet(n) === "Golden Age") && (
          <span>
            <Sun size={15} /> Adds Diamond, Sunspire and VP tokens
          </span>
        )}
      </div>
      <div className="shelf">
        {sorted(pick).map((n) => (
          <Tile name={n} key={n} onClick={() => inspect(n)} />
        ))}
      </div>
      <div className="row bottom">
        <button className="btn" onClick={() => change("Custom")}>
          <Pencil size={16} />
          Customize
        </button>
        <button
          className="btn primary"
          disabled={pick.length !== 10}
          onClick={() => {
            if (room) {
              send("set", pick);
              close();
            } else enter({ create: true, bots: solo ? bots : 0, set: pick });
          }}
        >
          {solo ? "Start Game" : room ? "Save" : "Create Room"}
          <ChevronRight size={18} />
        </button>
      </div>
    </Modal>
  );
}
function PlayerBenefits({ player }: { player: GameView["players"][number] }) {
  return (
    <>
      {!!player.tokens && (
        <span className="token-total">
          <Sun size={14} />
          {player.tokens} VP token{player.tokens === 1 ? "" : "s"}
        </span>
      )}
      {!!player.bank && (
        <span className="token-total savings">
          <Moon size={14} />
          {player.bank} banked
        </span>
      )}
      <Pending names={player.pending} />
    </>
  );
}
function Pending({
  names,
  inspect,
}: {
  names: string[];
  inspect?: (n: string) => void;
}) {
  if (!names?.length) return null;
  return (
    <div className="voyages" aria-label="Next turn">
      <strong>
        <Anchor size={15} />
        Next turn
      </strong>
      {groupCards(names).map(([name, n]) => {
        const content = (
          <>
            <CardThumb name={name} />
            <span>
              {name}
              {n > 1 && " ×" + n}
              <small>{describe(cards[name].next!, n).join(" · ")}</small>
            </span>
          </>
        );
        return inspect ? (
          <button key={name} onClick={() => inspect(name)}>
            {content}
          </button>
        ) : (
          <span key={name}>{content}</span>
        );
      })}
    </div>
  );
}
function Players({ room: r }: { room: Room }) {
  return (
    <div className="players">
      {r.players.map((s, i) => {
        const discards = r.game?.log
          .filter((entry) => entry.discardedBy === i)
          .slice(0, 4);
        return (
          <div key={s.id ?? i}>
            <div className="row seat">
              <Avatar id={s.avatar} />
              <strong>
                {s.name}
                {r.me === i ? " (you)" : ""}
              </strong>
              {s.host && <Crown size={16} />}
              <small>{s.bot ? "AI" : s.online ? "Online" : "Offline"}</small>
              {r.players[r.me].host &&
                r.me !== i &&
                (!r.game || (!s.bot && !s.online)) && (
                  <button
                    className="btn"
                    onClick={() => send("remove", s.id ?? i)}
                  >
                    {r.game ? "Replace with AI" : "Remove"}
                  </button>
                )}
            </div>
            {s.personality && (
              <p className="personality">
                <b>{s.personality}</b> {personalities[s.personality]}
              </p>
            )}
            {!!r.game && <PlayerBenefits player={r.game.players[i]} />}
            {discards && discards.length > 0 && (
              <section className="recent-discards">
                <strong>Recent discards</strong>
                <Log entries={discards} label={s.name + "’s recent discards"} />
              </section>
            )}
          </div>
        );
      })}
    </div>
  );
}
function Lobby({
  room: r,
  open,
  inspect,
}: {
  room: Room;
  open: (p: Page) => void;
  inspect: (n: string) => void;
}) {
  const host = r.players[r.me].host;
  const [copied, mark] = useState(false);
  const link =
    (r.lan && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
      ? location.origin.replace(location.hostname, r.lan)
      : location.origin) +
    location.pathname +
    "?room=" +
    r.code;
  return (
    <main className="lobby panel">
      <h2>Game Lobby</h2>
      <div className="invite between">
        <div>
          <small>Room code</small>
          <strong>{r.code}</strong>
        </div>
        <button
          className="btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              mark(true);
              setTimeout(() => mark(false), 2000);
            } catch {
              window.prompt("Copy invite link", link);
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Invite link"}
        </button>
      </div>
      <Players room={r} />
      {host && r.players.length < 4 && (
        <button className="btn full" onClick={() => send("bot")}>
          <Bot />
          Add AI
        </button>
      )}
      <div className="between field">
        <strong>Kingdom</strong>
        {host && (
          <button className="btn" onClick={() => open("edit")}>
            Change
          </button>
        )}
      </div>
      <div className="shelf">
        {r.set.map((n) => (
          <Tile key={n} name={n} onClick={() => inspect(n)} />
        ))}
      </div>
      {host ? (
        <button
          className="btn primary full bottom"
          disabled={
            r.players.length < 2 || r.players.some((s) => !s.bot && !s.online)
          }
          onClick={() => send("start")}
        >
          Start Game
        </button>
      ) : (
        <p>Waiting for the host to start…</p>
      )}
    </main>
  );
}
function logEntry(entry: GameView["log"][number] | string) {
  // Older multiplayer servers send plain text.
  return typeof entry === "string" ? { message: entry, cards: [] } : entry;
}
function Log({
  entries,
  label = "Game log entries",
}: {
  entries: GameView["log"];
  label?: string;
}) {
  return (
    <div className="log" tabIndex={0} role="region" aria-label={label}>
      {entries.map((entry, i) => {
        const { message, cards } = logEntry(entry);
        return (
          <div key={i} className={message.includes(" · Turn ") ? "gold" : ""}>
            {cards.length > 0 && (
              <span className="log-art">
                {cards.slice(0, 3).map((name) => (
                  <CardThumb key={name} name={name} />
                ))}
              </span>
            )}
            <span>{message}</span>
          </div>
        );
      })}
    </div>
  );
}
function Board({
  room: r,
  open,
  detail,
  inspect,
}: {
  room: Room;
  open: (p: Page) => void;
  detail: string;
  inspect: (n: string) => void;
}) {
  const g = r.game!,
    q = g.prompt,
    me = g.players[r.me],
    player = r.players[g.waiting ?? g.turn];
  const [dismissed, dismiss] = useState(0);
  const [inspectMode, setInspectMode] = useState(false);
  const handSize = useHandSize();
  const rows = handRows(
    handForDisplay(g.hand),
    handSize.width,
    handSize.preferred,
  );
  const last = g.recaps[0];
  const choices = boardChoices(q, g.hand, Object.keys(g.supply));
  const popup = last && last.id > dismissed;
  const bank = g.players[g.turn].bank ?? 0;
  const budget = g.coins + g.handCoins + bank;
  const canSpendCoins = [...choices.supply.keys()].some(
    (name) => cards[name].cost > g.discount,
  );
  const motion = useCardMotion(g, r.me);
  const [confirm, askConfirm] = useState(false);
  const canBuy = q?.kind === "action" || q?.kind === "buy";
  const special = q && !canBuy;
  const discarding = q?.kind === "discard" || q?.kind === "baron";
  const [zone, setZone] = useState("");
  const shelf = useRef<HTMLDivElement>(null);
  const discardSource = discarding ? q.source : undefined;
  useEffect(() => {
    if (!discardSource || inspectMode) return;
    const hand = motion.board.current?.querySelector(".hand");
    const target = hand?.querySelector(".tile:not(.active)")
      ? hand.querySelector(".tile.active")
      : hand;
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [discardSource, inspectMode, motion.board]);

  function scrollCards(direction: number) {
    const row = shelf.current;
    if (!row) return;
    const step =
      row.children[1].getBoundingClientRect().left -
      row.children[0].getBoundingClientRect().left;
    row.scrollBy({
      left: step * direction * 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const move = (v: string, button?: HTMLButtonElement) => {
    motion.prepare(v, button);
    send("move", v, g.revision);
    askConfirm(false);
    dismiss(last?.id ?? 0);
    setInspectMode(false);
    inspect("");
  };
  function look(n: string, which: string) {
    setZone(which);
    setInspectMode(false);
    inspect(n);
  }
  function selectCard(
    name: string,
    zone: "hand" | "supply",
    button: HTMLButtonElement,
  ) {
    const command = (zone === "hand" ? choices.inHand : choices.supply).get(
      name,
    );
    if (!inspectMode && command) move(command, button);
    else look(name, zone);
  }
  const tiles = (list: string[]) =>
    list.map((n) => (
      <Tile
        key={n}
        name={n}
        discount={g.discount}
        count={g.supply[n]}
        active={!inspectMode && choices.supply.has(n)}
        fromHand={
          !inspectMode &&
          canBuy &&
          choices.supply.has(n) &&
          g.handCoins > 0 &&
          cards[n].cost - g.discount > g.coins
        }
        onClick={(button) => selectCard(n, "supply", button)}
      />
    ));
  const decision = special && (
    <div
      className={discarding ? "decision discard-prompt" : "decision"}
      role="group"
      aria-label={q.source}
    >
      {discarding ? (
        <div className="discard-message">
          <ArrowDownToLine aria-hidden="true" size={25} />
          <div>
            <strong role="status" aria-atomic="true">
              {q.kind === "baron" ? "Discard an Estate?" : q.title}
            </strong>
            <button onClick={() => look(q.source, "source")}>{q.source}</button>
            {" · "}
            {q.kind === "baron"
              ? "+4 coins"
              : q.options.includes("Done")
                ? "Optional"
                : "Required"}
          </div>
        </div>
      ) : (
        <div className="instruction">
          <button onClick={() => look(q.source, "source")}>{q.source}</button>
          <span>{q.title}</span>
          {q.context && cards[q.context] && (
            <button
              className="context-preview"
              onClick={() => look(q.context, "context")}
            >
              <img src={art(cards[q.context].art)} alt="" />
              {q.context}
            </button>
          )}
        </div>
      )}
      {choices.inline.length > 0 && (
        <div className="choices">
          {choices.inline.map((t) => (
            <button key={t} className="btn" onClick={() => move(t)}>
              {cards[t] && <img src={art(cards[t].art)} alt="" />}
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const results = !!g.winners.length;
  return (
    <main className="table" data-choice={q?.kind}>
      <section className="board panel" ref={motion.board}>
        <div className="flight-layer" aria-hidden="true" ref={motion.layer} />
        <div className="between turnline">
          <button className="row" onClick={() => open("players")}>
            <Users size={18} />
            {g.players.length} players
          </button>
          <strong>
            {r.me === g.turn ? "Your turn" : r.players[g.turn].name + "’s turn"}{" "}
            · {g.players[g.turn].turns + Number(!results)}
          </strong>
          <button className="row" onClick={() => open("log")}>
            <ScrollText size={17} />
            Log
          </button>
        </div>
        <div className="supply">
          <div className="kingdom">
            <div className="divider">
              <button
                className="scroll-cards"
                aria-label="Previous Kingdom cards"
                onClick={() => scrollCards(-1)}
              >
                <ChevronLeft size={17} />
              </button>
              Kingdom
              <button
                className="scroll-cards"
                aria-label="Next Kingdom cards"
                onClick={() => scrollCards(1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
            <div ref={shelf} className="shelf">
              {tiles(r.set)}
            </div>
          </div>
          <div className="bank">
            <div className="divider">Basic supply</div>
            <div
              className={g.supply.Sunspire != null ? "basics royal" : "basics"}
            >
              {tiles(basicSupply(r.set))}
            </div>
          </div>
        </div>
        <div className="toolbar">
          <div className="row resources">
            <span title="Actions">
              <Zap />
              {g.actions}{" "}
              <small>{g.actions === 1 ? "Action" : "Actions"}</small>
            </span>
            <span title="Buys">
              <ShoppingBag />
              {g.buys} <small>{g.buys === 1 ? "Buy" : "Buys"}</small>
            </span>
            <span title={canBuy ? "Total buying power" : "Coins"}>
              <Coins />
              {budget} <small>{budget === 1 ? "Coin" : "Coins"}</small>
            </span>
          </div>
          <div className="row controls">
            {q && g.turn === r.me && !confirm && (
              <button
                className="btn undo"
                aria-label="Undo"
                title={
                  g.canUndo
                    ? "Undo your last play or purchase"
                    : "No reversible move"
                }
                disabled={!g.canUndo}
                onClick={() => move("Undo")}
              >
                <Undo2 aria-hidden="true" />
                <span>Undo</span>
              </button>
            )}
            <button
              className="btn inspect-mode"
              aria-label="Inspect cards"
              aria-pressed={inspectMode}
              title="Inspect cards"
              onClick={() => setInspectMode(!inspectMode)}
            >
              <SearchCheck size={17} />
            </button>
            {results ? (
              <strong>Game over</strong>
            ) : !q ? (
              <button className="waiting" onClick={() => open("players")}>
                {player.online || player.bot
                  ? player.name + " is playing…"
                  : player.name + " is offline"}
              </button>
            ) : discarding ? (
              <strong className="discard-hint">
                {inspectMode ? "Discard pending" : "Tap to discard"}
              </strong>
            ) : special ? (
              <strong className="choose-zone">
                {choices.inHand.size
                  ? "Select in hand"
                  : choices.supply.size
                    ? "Select a pile"
                    : "Choose below"}
              </strong>
            ) : q.kind === "action" ? (
              <button className="btn" onClick={() => move("Skip actions")}>
                Skip actions
              </button>
            ) : confirm ? (
              <>
                <button className="btn" onClick={() => askConfirm(false)}>
                  Cancel
                </button>
                <button className="btn" onClick={() => move("End turn")}>
                  End anyway
                </button>
              </>
            ) : (
              <button
                className="btn"
                onClick={() =>
                  canSpendCoins ? askConfirm(true) : move("End turn")
                }
              >
                End turn
              </button>
            )}
          </div>
        </div>
        {inspectMode ? (
          <div className="hint">
            Tap any card to read it. Tap the magnifier again to cancel.
          </div>
        ) : (
          decision || (
            <div className="hint" aria-live="polite">
              {results ? (
                "Final scores"
              ) : confirm ? (
                "You still have buying power. End this turn?"
              ) : canBuy ? (
                choices.supply.size === 0 ? (
                  q.kind === "action" ? (
                    "Tap an Action in your hand to play it"
                  ) : q.options.includes("Play Jade Cup") ? (
                    "Play Jade Cup for a VP token or end your turn"
                  ) : (
                    "No affordable cards · End your turn"
                  )
                ) : (
                  <span className="buy-key">
                    {q.kind === "action" ? (
                      <strong>Play an Action or tap a pile to buy</strong>
                    ) : (
                      "Tap to buy"
                    )}
                    <span>{g.coins} in play</span>
                    {bank > 0 && (
                      <span className="savings" title="Used after Treasures">
                        <Moon size={13} />+{bank} banked
                      </span>
                    )}
                    {g.handCoins > 0 && (
                      <span className="hand-key">+{g.handCoins} from hand</span>
                    )}
                  </span>
                )
              ) : (
                logEntry(g.log[0])?.message
              )}
            </div>
          )
        )}
        <div className="between hand-title">
          <strong>Your hand · {g.hand.length}</strong>
          <span>
            {!!me.bank && !canBuy && (
              <span className="token-total savings">
                <Moon size={13} />
                {me.bank} banked{" "}
              </span>
            )}
            Deck {me.deck} &nbsp; <b>{me.vp} VP</b>
            {!!me.tokens && (
              <span className="token-total" title="VP tokens included in score">
                <Sun size={14} />
                {me.tokens} tokens
              </span>
            )}
          </span>
        </div>
        <Pending
          names={me.pending}
          inspect={(name) => look(name, "duration")}
        />
        <div className="hand-strip">
          <div className="hand" ref={handSize.ref}>
            <span className="hand-size" aria-hidden="true" />
            {rows.map(({ face, cards }, row) => (
              <div
                key={row}
                className="hand-row"
                style={
                  {
                    "--face-width": face + "px",
                    "--hand-gap": handGap + "px",
                  } as React.CSSProperties
                }
              >
                {cards.map(({ name: n, width }, i) => (
                  <Tile
                    key={n + i}
                    name={n}
                    peek={width < face ? width : undefined}
                    discount={g.discount}
                    active={
                      !inspectMode &&
                      (q?.kind === "action"
                        ? choices.inHand.get(n) === n
                        : choices.inHand.has(n))
                    }
                    shortcut={
                      !inspectMode &&
                      q?.kind === "action" &&
                      choices.inHand.get(n) === "Play " + n
                        ? "End Actions and play " + n
                        : undefined
                    }
                    discard={
                      discarding && !inspectMode && choices.inHand.has(n)
                    }
                    onClick={(button) => selectCard(n, "hand", button)}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="card-piles">
            {(["play", "discard"] as const).map((zone) => {
              const name = zone === "play" ? me.played.at(-1) : me.top;
              const count = zone === "play" ? me.played.length : me.discard;
              const label = zone === "play" ? "In play" : "Discard";
              return (
                <button
                  className="pile"
                  key={zone}
                  disabled={!name}
                  onClick={() => name && look(name, zone)}
                  aria-label={label + " · " + count + (name ? ", " + name : "")}
                >
                  <span className="pile-face" data-pile={zone}>
                    {name ? <CardFace name={name} /> : <Layers />}
                  </span>
                  <span>
                    {label} <b>{count}</b>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="played">
          In play &nbsp; {me.played.join(" · ") || "—"}
        </div>
      </section>
      <aside className="panel">
        <div className="between">
          <h3>Players</h3>
          <button
            className="icon"
            aria-label="Trash"
            onClick={() => open("trash")}
          >
            <Trash2 size={18} />
          </button>
        </div>
        {r.players.map((s, i) => (
          <button
            onClick={() => open("players")}
            className={"row opponent " + (g.turn === i ? "current" : "")}
            key={i}
          >
            <Avatar id={s.avatar} />
            <span>
              <strong>
                {s.name}
                {i === r.me ? " (you)" : ""}
              </strong>
              <small>
                {s.bot
                  ? (s.personality ?? "AI") + " · "
                  : s.online
                    ? ""
                    : "Offline · "}
                {g.players[i].hand} in hand
                {!!g.players[i].bank && (
                  <span className="token-total savings">
                    <Moon size={13} />
                    {g.players[i].bank}
                  </span>
                )}
                {!!g.players[i].tokens && (
                  <span className="token-total">
                    <Sun size={13} />
                    {g.players[i].tokens}
                  </span>
                )}
              </small>
            </span>
          </button>
        ))}
        <h3>Game Log</h3>
        <Log entries={g.log} />
      </aside>
      {popup && !results && !special && (
        <TurnPopup
          key={last.id}
          history={g.recaps}
          players={r.players}
          close={() => dismiss(last.id)}
        />
      )}
      {detail && (
        <Modal card title={detail} close={() => inspect("")}>
          <div className="info">
            <CardFace
              name={detail}
              discount={g.discount}
              count={zone === "supply" ? g.supply[detail] : undefined}
            />
          </div>
        </Modal>
      )}
      {results && (
        <Modal
          title={
            g.winners.length > 1
              ? "Shared victory"
              : g.winners[0] === r.me
                ? "Victory!"
                : r.players[g.winners[0]].name + " wins"
          }
          close={() => open("leave")}
        >
          {last && last.id === g.revision && (
            <section className="final-recap">
              <h3>{r.players[last.seat].name} · Final turn</h3>
              <RecapContent recap={last} />
            </section>
          )}
          {g.players.map((s, i) => (
            <details key={i}>
              <summary>
                {r.players[i].name} · {s.vp} VP · {s.turns}{" "}
                {s.turns === 1 ? "turn" : "turns"}
              </summary>
              {!!s.bank && (
                <small className="token-total savings">
                  <Moon size={13} />
                  {s.bank} banked
                </small>
              )}
              {!!s.tokens && (
                <small className="token-total">
                  <Sun size={14} />
                  {s.tokens} VP from tokens included
                </small>
              )}
              {s.collection && <CardCollection names={s.collection} />}
            </details>
          ))}
          <div className="row bottom">
            <button className="btn" onClick={() => send("leave")}>
              Main menu
            </button>
            {r.players[r.me].host ? (
              <button className="btn primary" onClick={() => send("lobby")}>
                {local ? "Play again" : "Return to lobby"}
              </button>
            ) : (
              <small>Waiting for the host</small>
            )}
          </div>
        </Modal>
      )}
    </main>
  );
}
function App() {
  const [name, setName] = useState<string>(localStorage.player || "Adventurer"),
    [avatar, setAvatar] = useState(Number(localStorage.avatar ?? 7));
  const [code, setCode] = useState(
    new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "",
  );
  const [page, setPage] = useState<Page>(code && !local ? "join" : "home");
  const [room, setRoom] = useState<Room>(),
    [error, problem] = useState(""),
    [detail, inspect] = useState("");
  const [muted, mute] = useState(localStorage.silent === "true"),
    [offline, setOffline] = useState(false);
  const open = (p: Page) => {
    setPage(p);
    problem("");
    inspect("");
  };
  const close = () => open("home");
  function enter(data: Entry) {
    if (local) return local.start(name, avatar, data);
    if (!socket?.connected) return problem("Waiting for the server…");
    socket.emit("enter", { name, avatar, ...data });
  }
  useEffect(() => {
    let current = "";

    function reset() {
      if (socket) sessionStorage.removeItem(seatKey);
      setRoom(undefined);
      current = "";

      close();
    }
    function receive(r: Room) {
      const key = r.code + ":" + !!r.game + ":" + !!r.game?.winners.length;
      if (current !== key) {
        close();
        current = key;
      }
      setRoom(r);
    }
    if (!socket) {
      if (!local) return;
      local.update = (r) => (r ? receive(r) : reset());
      return () => {
        local.update = undefined;
        local.command("leave");
      };
    }
    socket.on("connect", () => {
      setOffline(false);
      const invite = new URLSearchParams(location.search)
        .get("room")
        ?.toUpperCase();
      if (sessionStorage[seatKey]) {
        const previous = JSON.parse(sessionStorage[seatKey]);
        if (!invite || previous.code === invite) socket.emit("enter", previous);
      }
    });
    socket.on("disconnect", (reason) => {
      setOffline(true);
      if (reason === "io server disconnect") socket.connect();
    });
    socket.on("connect_error", () => setOffline(true));
    socket.on("session", (data) => {
      sessionStorage[seatKey] = JSON.stringify(data);
      history.replaceState(null, "", location.pathname);
    });
    socket.on("room", receive);
    socket.on("problem", problem);
    socket.on("left", reset);
    socket.on("expired", () => {
      reset();
      problem("This seat is no longer available.");
    });
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  return (
    <>
      <header>
        {room ? (
          <button className="row leave" onClick={() => open("leave")}>
            <LogOut size={18} />
            <span>{local ? "Solo game" : "Room " + room.code}</span>
          </button>
        ) : (
          <button className="profile row" onClick={() => open("profile")}>
            <Avatar id={avatar} />
            <span>{name}</span>
            <Pencil size={14} />
          </button>
        )}
        <nav className="row">
          {room && (
            <button
              className="icon"
              aria-label="Card Library"
              onClick={() => open("library")}
            >
              <Layers />
            </button>
          )}
          <button
            className="row help"
            aria-label="How to Play"
            onClick={() => open("guide")}
          >
            <BookOpen size={21} />
            <span>How to Play</span>
          </button>
          <div className="bar" />
          <button
            className="icon"
            aria-label={muted ? "Enable sound" : "Mute sound"}
            onClick={() => {
              localStorage.silent = String(!muted);
              mute(!muted);
            }}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
        </nav>
      </header>
      {room?.game ? (
        <Board
          key={room.code}
          room={room}
          open={open}
          detail={page === "home" ? detail : ""}
          inspect={inspect}
        />
      ) : room ? (
        <Lobby room={room} open={open} inspect={inspect} />
      ) : (
        <Home open={open} />
      )}
      {page === "profile" && (
        <Modal title="Player profile" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const n = String(f.get("player")).trim();
              if (n) {
                setName(n);
                localStorage.player = n;
                setAvatar(Number(f.get("face")));
                localStorage.avatar = f.get("face");
                close();
              }
            }}
          >
            <label>
              Display name
              <input
                className="full"
                name="player"
                defaultValue={name}
                maxLength={18}
                required
              />
            </label>
            <div className="faces">
              {faces.map((id) => (
                <label key={id}>
                  <input
                    type="radio"
                    name="face"
                    value={id}
                    defaultChecked={id === avatar}
                    aria-label={"Portrait " + id}
                  />
                  <Avatar id={id} />
                </label>
              ))}
            </div>
            <button className="btn primary full">Save profile</button>
          </form>
        </Modal>
      )}
      {page === "guide" && (
        <Modal title="How to Play" close={close}>
          <div className="guide">
            <h3>
              <Crown />
              Build your deck
            </h3>
            <p>
              Start with seven Coppers and three Estates. Each turn you get a
              hand of five. Grow your deck with cards from the supply. Victory
              points (VP) decide the winner.
            </p>
            <h3>
              <Zap />1 · Actions
            </h3>
            <p>
              Your hand groups Actions, Treasures, Victory cards and Curses in
              that order. You start with one action. Tap a highlighted Action in
              your hand to play it. Some cards let you draw, play more Actions
              or affect other players. A pink banner tells you when to discard.
              Tap a card marked <b>Discard</b> to send it to the discard pile.
              For optional discards, tap <b>Done</b> when you’re finished. Use
              the magnifier to inspect a card safely.
            </p>
            <h3>
              <Coins />2 · Buy
            </h3>
            <p>
              You can buy while Actions are still available. Tap a highlighted
              pile to finish Actions and buy in one move, or tap a Treasure to
              start buying manually. Your last buy ends your turn.
            </p>
            <p>
              Solid gold borders mean you can pay without playing Treasures.
              Dashed gold borders mean buying will automatically play Treasures
              from your hand. The game pays as close to the cost as possible and
              keeps any surplus for additional buys. You start with one buy. The
              gold circle shows the price and the dark badge shows how many are
              left. New cards usually go to your discard pile.
            </p>
            <h3>
              <Layers />3 · Clean up
            </h3>
            <p>
              Use <b>Undo</b> to take back a play or purchase, including any
              Treasures spent automatically. Drawing, revealing cards or
              involving another player clears your undo history.
            </p>
            <p>
              Your turn ends automatically after your last buy or when you can’t
              afford any available cards, unless you can still play Jade Cup for
              a VP token. Tap <b>End turn</b> to finish early. Cleanup discards
              your hand and played cards and draws five more. You can’t undo a
              purchase that ends your turn.
            </p>
            <h3>
              <Shield />
              Winning
            </h3>
            <p>
              The game ends after a turn when Provinces, Sunspires (if present),
              or any three piles run out. Most VP wins. Ties favor fewer turns,
              then a shared victory.
            </p>
            <h3>
              <Trees />
              Wildwood
            </h3>
            <p>
              Different cards have different names. A hand of Copper, Silver and
              Estate has three different cards. A second Copper adds a repeat.
              Field Guide and Stone Circle count their own name and each other
              Action name played this turn once.
            </p>
            <h3>
              <Moon />
              Moonlit Bazaar
            </h3>
            <p>
              Cards that say “bank” put coins aside for you. They stay between
              turns. Tap a pile to spend coins in play first, then Treasures in
              hand, then just enough from your bank. Other unused income expires
              as usual. Moon Palace scores your remaining balance.
            </p>
            <h3>
              <Anchor />
              Tides of Fortune
            </h3>
            <p>
              Duration cards stay in play. Their next-turn effects happen
              automatically before your first Action, then the cards leave play
              at cleanup. Tap a card in the Next turn row to read it. A doubled
              Duration gives both benefits twice.
            </p>
            <h3>
              <Sun />
              Golden Age
            </h3>
            <p>
              Any Golden Age Kingdom card adds two basic piles. A Diamond costs
              9 and pays 5 coins. A Sunspire costs 12 and scores 10 VP. Each
              permanent VP token adds one point to your total without taking up
              space in your deck.
            </p>
          </div>
        </Modal>
      )}
      {page === "library" && (
        <Modal title="Card Library" close={close} wide>
          <Catalog inspect={inspect} />
        </Modal>
      )}
      {["create", "solo", "edit"].includes(page) && (
        <Setup
          page={page}
          room={room}
          close={close}
          enter={enter}
          inspect={inspect}
        />
      )}
      {page === "join" && (
        <Modal title="Join Room" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              enter({ code });
            }}
          >
            <label>
              Room code
              <input
                autoFocus
                className="code full"
                autoComplete="off"
                placeholder="ABCDE"
                maxLength={5}
                value={code}
                onChange={(e) => {
                  problem("");
                  setCode(
                    e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                  );
                }}
              />
            </label>
            <p>Joining as {name}</p>
            {error && <p role="alert">{error}</p>}
            <button disabled={code.length !== 5} className="btn primary full">
              Join Room
            </button>
          </form>
        </Modal>
      )}
      {page === "leave" && (
        <Modal title="Leave room?" close={close}>
          <p>
            {local
              ? "Leaving ends this solo game."
              : room?.game && !room.game.winners.length
                ? "An AI will take your seat if other players remain."
                : "You’ll return to the main menu."}
          </p>
          <button className="btn full" onClick={() => send("leave")}>
            Leave room
          </button>
        </Modal>
      )}
      {page === "log" && room?.game && (
        <Modal title="Game Log" close={close}>
          <button className="btn" onClick={() => open("trash")}>
            Trash · {room.game.trash.length}
          </button>
          {room.game.recaps.length > 0 && (
            <section className="history">
              <h3>AI turns</h3>
              {room.game.recaps.map((t) => (
                <details key={t.id}>
                  <summary>
                    {room.players[t.seat].name} · Turn {t.turn}
                  </summary>
                  <RecapContent recap={t} />
                </details>
              ))}
            </section>
          )}
          <Log entries={room.game.log} />
        </Modal>
      )}
      {page === "trash" && room?.game && (
        <Modal title="Trash" close={close}>
          <p>{room.game.trash.join(", ") || "No cards trashed yet."}</p>
        </Modal>
      )}
      {page === "players" && room && (
        <Modal title="Players" close={close}>
          <Players room={room} />
        </Modal>
      )}
      {detail && (!room?.game || page !== "home") && (
        <Modal card title={detail} close={() => inspect("")}>
          <div className="info">
            <CardFace name={detail} />
          </div>
        </Modal>
      )}
      {(offline || (error && page !== "join")) && (
        <button className="toast" onClick={() => problem("")}>
          {offline ? "Reconnecting…" : error}
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
