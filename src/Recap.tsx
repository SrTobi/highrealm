import type { Personality } from "./strategy.ts";
import { art } from "./assets.ts";
import { X, ChevronRight, ChevronLeft, Coins } from "lucide-react";
import { useState } from "react";
import { describe } from "./expansions.ts";
import { cards } from "./cards.ts";
import { coinTotals, groupCards, type Recap } from "./turns.ts";

export function CardThumb({ name }: { name: string }) {
  return (
    <img
      className="card-thumb"
      src={art(cards[name].art)}
      alt=""
      loading="lazy"
    />
  );
}

export function CardCollection({ names }: { names: string[] }) {
  return (
    <ul className="collection">
      {groupCards(names).map(([name, count]) => (
        <li key={name}>
          <CardThumb name={name} />
          <span>{name}</span>
          <b>×{count}</b>
        </li>
      ))}
    </ul>
  );
}

const reasons: Record<string, string> = {
  Merchant: "First Silver",
  Baron: "Discarded Estate",
  Moneylender: "Trashed Copper",
  "Mining Village": "Trashed for coins",
  Mill: "Discarded two cards",
  Ironworks: "Gained a Treasure",
};

function DiscardRow({ label, names }: { label: string; names: string[] }) {
  if (!names?.length) return null;
  return (
    <div className="recap-row">
      <strong>{label}</strong>
      {groupCards(names).map(([name, count]) => (
        <div className="recap-item" key={name}>
          <CardThumb name={name} />
          <span>
            {name}
            {count > 1 && <b> ×{count}</b>}
          </span>
        </div>
      ))}
    </div>
  );
}

export function RecapContent({ recap }: { recap: Recap }) {
  const arrivals = new Map(groupCards(recap.arrivals ?? []));
  const totals = recap.income && coinTotals(recap);
  return (
    <div className="turn-receipt">
      {totals && (
        <dl className="coin-totals" aria-label="Coins">
          {(["earned", "spent", "left"] as const).map((label) => (
            <div key={label}>
              <dt>
                {label === "earned" && recap.withdrawn ? "available" : label}
              </dt>
              <dd>
                <Coins size={14} aria-hidden="true" />
                {totals[label]}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!!(recap.banked || recap.withdrawn) && (
        <div className="recap-row">
          <strong>Bank</strong>
          {!!recap.banked && <span>Deposited {recap.banked}</span>}
          {!!recap.withdrawn && (
            <span>Used {recap.withdrawn} for purchases</span>
          )}
        </div>
      )}
      {!!recap.tokens && (
        <strong className="token-total">+{recap.tokens} VP from tokens</strong>
      )}
      {arrivals.size > 0 && (
        <div className="recap-row">
          <strong>From last turn</strong>
          {[...arrivals].map(([name, n]) => (
            <div key={name} className="recap-item">
              <CardThumb name={name} />
              <span>
                {name}
                {n > 1 && " ×" + n}
                <small>{describe(cards[name].next!, n).join(" · ")}</small>
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="recap-row">
        <strong>Played</strong>
        {groupCards(recap.played).map(([name, count]) => {
          const income =
            (recap.income?.[name] ?? 0) -
            (arrivals.get(name) ?? 0) * (cards[name].next?.coins ?? 0);
          const reason =
            name === "Bridge" || cards[name].discount
              ? "−" + count + " per card"
              : cards[name].next
                ? "Returns next turn"
                : income > 0 && reasons[name];
          return (
            <div className="recap-item" key={name}>
              <CardThumb name={name} />
              <span>
                {name}
                {count > 1 && <b> ×{count}</b>}
                {reason && <small>{reason}</small>}
              </span>
              {income > 0 && <b className="earned">+{income}</b>}
            </div>
          );
        })}
        {!recap.played.length && <small>None</small>}
      </div>
      <div className="recap-row">
        <strong>
          Bought {totals?.saved ? <span>Saved {totals.saved}</span> : null}
        </strong>
        {recap.bought.map((name, i) => {
          const base = cards[name].cost;
          const price = recap.paid?.[i];
          return (
            <div className="recap-item" key={i}>
              <CardThumb name={name} />
              <span>{name}</span>
              {price != null && (
                <b className="paid">
                  {base > price && <del>{base}</del>}
                  <Coins size={14} aria-label="Coins paid" />
                  {price}
                </b>
              )}
            </div>
          );
        })}
        {!recap.bought.length && <small>None</small>}
      </div>
      <DiscardRow label="Discarded" names={recap.discarded} />
      <DiscardRow label="Discarded at cleanup" names={recap.cleanup} />
    </div>
  );
}

export function TurnPopup({
  history,
  players,
  close,
}: {
  history: Recap[];
  players: { name: string; personality?: Personality }[];
  close: () => void;
}) {
  const [index, show] = useState(0);
  const recap = history[index];
  const player = players[recap.seat];
  return (
    <section className="recap-popup" role="status" aria-label="AI turn recap">
      <div className="between">
        <strong>
          {player.name} · Turn {recap.turn}
          {player.personality && (
            <small className="recap-style">{player.personality}</small>
          )}
        </strong>
        <div className="row">
          {history.length > 1 && (
            <>
              <button
                className="icon"
                aria-label="Older AI turn"
                disabled={index === history.length - 1}
                onClick={() => show(index + 1)}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                className="icon"
                aria-label="Newer AI turn"
                disabled={!index}
                onClick={() => show(index - 1)}
              >
                <ChevronRight size={17} />
              </button>
            </>
          )}
          <button
            className="icon"
            aria-label="Dismiss AI recap"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
      </div>
      <RecapContent recap={recap} />
    </section>
  );
}
