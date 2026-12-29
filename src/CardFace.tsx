import { art } from "./assets.ts";
import { useEffect, useRef, useState } from "react";
import {
  Trees,
  Moon,
  Anchor,
  Sun,
  ArrowDownToLine,
  Castle,
  Check,
  Crown,
  Shield,
  Skull,
} from "lucide-react";
import { basic, cards, cardSet, type Card } from "./cards.ts";
import "@fontsource/lora/latin-500.css";
import "@fontsource/lora/latin-700.css";
import "./cards.css";

export function Rules({ card: c }: { card: Card }) {
  const value = c.types.includes("Treasure");
  const score = c.vp !== 0;
  const prose =
    (!score && !basic.includes(c.name)) || c.types.includes("Action")
      ? c.text
      : "";
  return (
    <span className="card-rules">
      {c.bonuses.map((b) => (
        <strong key={b} className="bonus">
          {b}
        </strong>
      ))}
      {prose &&
        prose.split("\n").map((line, i) => (
          <span className="rule-line" key={i}>
            {line
              .split(/(\+\d+ (?:Cards?|Actions?|Buys?|Coins?))/g)
              .map((part, k) =>
                k % 2 ? <strong key={k}>{part}</strong> : part,
              )}
          </span>
        ))}
      {value && (
        <strong className="treasure-value">
          {c.coins} {c.coins === 1 ? "Coin" : "Coins"}
        </strong>
      )}
      {score && (
        <strong className="vp-value">
          {c.vp < 0 ? <Skull /> : <Shield />}
          {c.vp} VP
        </strong>
      )}
    </span>
  );
}

type FaceProps = {
  name: string;
  discount?: number;
  count?: number;
  marked?: boolean;
};

// Keep faces visible when the vertical paintings are cropped to the art window.
const portraits = new Set([
  7, 8, 18, 19, 22, 25, 26, 29, 32, 34, 35, 36, 43, 44, 45, 46, 48, 50, 51, 55,
  56, 57, 58, 59, 60, 63,
]);
export function CardFace({ name, discount = 0, count, marked }: FaceProps) {
  const c = cards[name];
  const expansion = cardSet(name);
  const SetIcon =
    expansion === "Wildwood"
      ? Trees
      : expansion === "Moonlit Bazaar"
        ? Moon
        : expansion === "Tides of Fortune"
          ? Anchor
          : expansion === "Golden Age"
            ? Sun
            : expansion === "Veiled Court"
              ? Crown
              : Castle;
  const density =
    c.text.length +
    c.bonuses.length * 18 +
    (c.vp ? 16 : 0) +
    (c.types.includes("Treasure") ? 28 : 0);
  const size =
    density > 124
      ? "dense"
      : density > 91
        ? "long"
        : density > 59
          ? "medium"
          : "short";
  return (
    <span
      data-set={expansion}
      className={["face", size, ...c.types, c.text ? "" : "stats-only"].join(
        " ",
      )}
    >
      <span className="frame">
        <span className={"card-name" + (name.length >= 13 ? " long-name" : "")}>
          {name}
        </span>
        <span className="illustration">
          <img
            className={portraits.has(c.art) ? "portrait" : ""}
            src={art(c.art)}
            alt=""
          />
          {count !== undefined && (
            <span className="pile-count" aria-label={count + " remaining"}>
              {count}
            </span>
          )}
          {marked && <Check className="selected-card" />}
        </span>
        <span className="paper">
          <Rules card={c} />
        </span>
        <span className="card-foot">
          <span
            className="price"
            aria-label={"Cost " + Math.max(0, c.cost - discount)}
          >
            {Math.max(0, c.cost - discount)}
          </span>
          <span>{c.types.join(" · ")}</span>
          <SetIcon className="set-icon" aria-label={expansion} />
        </span>
      </span>
    </span>
  );
}

export function Tile({
  onClick,
  active = false,
  fromHand = false,
  discard = false,
  shortcut,
  peek,
  ...face
}: FaceProps & {
  onClick: (button: HTMLButtonElement) => void;
  active?: boolean;
  fromHand?: boolean;
  discard?: boolean;
  shortcut?: string;
  peek?: number;
}) {
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  function dismiss() {
    window.clearTimeout(timer.current);
    setPosition(null);
  }
  useEffect(() => {
    return () => window.clearTimeout(timer.current);
  }, []);
  function preview(el: HTMLButtonElement) {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const box = el.getBoundingClientRect();
    const width = Math.min(340, innerHeight * 0.57);
    const left =
      box.right + width + 28 < innerWidth
        ? box.right + 14
        : box.left - width - 14;
    if (left < 8) return;
    const top = Math.max(
      8,
      Math.min(
        box.top + (box.height - width * 1.5) / 2,
        innerHeight - width * 1.5 - 8,
      ),
    );
    timer.current = window.setTimeout(() => setPosition({ left, top }), 380);
  }
  return (
    <button
      aria-label={discard ? "Discard " + face.name : face.name}
      aria-description={
        fromHand ? "Buy using Treasures from your hand" : shortcut
      }
      onClick={(event) => {
        dismiss();
        onClick(event.currentTarget);
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") preview(e.currentTarget);
      }}
      onPointerLeave={dismiss}
      onBlur={dismiss}
      style={peek ? { width: peek } : undefined}
      className={[
        "tile",
        peek ? "overlapped" : "",
        active ? "active" : "",
        shortcut ? "shortcut" : "",
        fromHand ? "from-hand" : "",
        face.marked ? "marked" : "",
        face.count === 0 ? "empty" : "",
      ].join(" ")}
    >
      <CardFace {...face} />
      {discard && (
        <span className="discard-tag" aria-hidden="true">
          <ArrowDownToLine size={14} />
          {!peek && "Discard"}
        </span>
      )}
      {position && (
        <span aria-hidden="true" className="hover-card" style={position}>
          <CardFace {...face} />
        </span>
      )}
    </button>
  );
}
