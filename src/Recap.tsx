import { art } from "./assets.ts";
import { X, ChevronRight, ChevronLeft } from "lucide-react";
import { useState } from "react";
import { cards } from "./cards.ts";
import type { Recap } from "./turns.ts";

function CardRow({ names, label }: { names: string[]; label: string }) {
  const groups: { name: string; count: number }[] = [];
  for (const name of names) {
    const last = groups.at(-1);
    if (last?.name === name) last.count++;
    else groups.push({ name, count: 1 });
  }
  return (
    <div className="recap-row">
      <strong>{label}</strong>
      <div>
        {groups.length ? (
          groups.map(({ name, count }, i) => (
            <span className="recap-item" key={i}>
              <img src={art(cards[name].art)} alt="" />
              {name}
              {count > 1 && <b>×{count}</b>}
            </span>
          ))
        ) : (
          <small>None</small>
        )}
      </div>
    </div>
  );
}

export function RecapContent({ recap }: { recap: Recap }) {
  return (
    <>
      <CardRow label="Played" names={recap.played} />
      <CardRow label="Bought" names={recap.bought} />
    </>
  );
}

export function TurnPopup({
  history,
  players,
  close,
}: {
  history: Recap[];
  players: { name: string }[];
  close: () => void;
}) {
  const [index, show] = useState(0);
  const recap = history[index];
  return (
    <section className="recap-popup" role="status" aria-label="AI turn recap">
      <div className="between">
        <strong>
          {players[recap.seat].name} · Turn {recap.turn}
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
