import { useLayoutEffect, useRef } from "react";
import { cards } from "./cards.ts";
import type { GameView } from "./game.ts";

type Target = "play" | "discard" | { hand: string };
type Shot = { face: HTMLElement; rect: DOMRect };
type Pending = {
  revision: number;
  turns: number;
  played: number;
  source?: Shot;
  target?: Target;
  hand: Shot[];
  stack?: Shot;
};

function capture(element: Element | null): Shot | undefined {
  const face = element?.querySelector<HTMLElement>(":scope > .face");
  if (!face) return;
  const copy = face.cloneNode(true) as HTMLElement;
  copy.querySelector(".pile-count")?.remove();
  return { face: copy, rect: face.getBoundingClientRect() };
}

function fly(
  shot: Shot,
  to: HTMLElement,
  layer: HTMLElement,
  delay: number,
  cleanup = false,
) {
  const { face, rect } = shot;
  const end = to.getBoundingClientRect();
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  const dx = end.x + end.width / 2 - x;
  const dy = end.y + end.height / 2 - y;
  const width = Math.min(rect.width, rect.height * 0.8);
  const duration = cleanup ? 360 : 530;
  const size = 150;
  const motion = (
    px: number,
    py: number,
    scale: number,
    rotation: number,
    tilt: number,
  ) =>
    `translate3d(${px}px,${py}px,0) perspective(760px) rotateZ(${rotation}deg) rotateY(${tilt}deg) scale(${scale})`;
  face.classList.add("flying-card");
  face.style.left = x - size / 2 + "px";
  face.style.top = y - size * 0.75 + "px";
  face.style.width = size + "px";
  layer.append(face);
  const lift = Math.min(75, Math.max(28, Math.hypot(dx, dy) * 0.19));
  const animation = face.animate(
    [
      {
        transform: motion(0, 0, width / size, 0, 0),
        opacity: cleanup ? 0.85 : 1,
        easing: "ease-out",
      },
      {
        transform: motion(
          dx * 0.34,
          dy * 0.34 - lift,
          cleanup ? (width / size) * 0.8 : Math.max(0.7, width / size) * 1.06,
          dx < 0 ? -8 : 8,
          -13,
        ),
        offset: 0.36,
        opacity: 1,
        easing: "cubic-bezier(.42,0,.4,1)",
      },
      { transform: motion(dx, dy, end.width / size, 0, 0), opacity: 1 },
    ],
    { duration, delay, fill: "backwards" },
  );
  face.style.opacity = "0";
  animation.finished.then(
    () => face.remove(),
    () => face.remove(),
  );
  to.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.09)", filter: "brightness(1.5)" },
      { transform: "scale(1)" },
    ],
    { duration: 270, delay: delay + duration - 60, easing: "ease-out" },
  );
}

function handTarget(board: HTMLElement, name: string) {
  const label = CSS.escape(name);
  return board.querySelector<HTMLElement>(
    '.hand [aria-label="' +
      label +
      '"] > .face, .hand [aria-label="Discard ' +
      label +
      '"] > .face',
  );
}

// Record coordinates before React reflows the hand. Start the effect only
// once the server has advanced the move, using the updated pile positions.
export function useCardMotion(g: GameView, seat: number) {
  const board = useRef<HTMLElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const pending = useRef<Pending | null>(null);
  const previous = useRef(g.revision);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = g.revision;
    const el = board.current,
      flights = layer.current;
    if (
      !el ||
      !flights ||
      from >= g.revision ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    // Animate the local effects of attacks without holding up anyone else.
    // Let the purchase land first if both flights share the discard pile.
    let delay =
      pending.current && g.players[seat].turns > pending.current.turns
        ? 380
        : 0;
    for (let i = g.log.length - 1; i >= 0; i--) {
      const { incoming, cards } = g.log[i];
      if (!incoming || incoming.seat !== seat || incoming.revision <= from)
        continue;
      const name = cards[0];
      const source = capture(
        el.querySelector('.supply [aria-label="' + CSS.escape(name) + '"]'),
      );
      const target =
        incoming.to === "hand"
          ? handTarget(el, name)
          : el.querySelector<HTMLElement>('[data-pile="discard"]');
      if (source && target) {
        fly(source, target, flights, delay);
        delay = Math.min(delay + 80, 640);
      }
    }
  }, [g.revision, seat]);

  function prepare(command: string, button?: HTMLButtonElement) {
    const el = board.current;
    if (command === "Undo") {
      pending.current = null;
      layer.current?.replaceChildren();
      return;
    }
    const q = g.prompt;
    if (!el || !q || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const fromHand = button?.closest(".hand");
    let target: Target | undefined;
    const purchasing =
      q.kind === "buy" || (q.kind === "action" && command.startsWith("Buy "));
    if (purchasing)
      target =
        command === "End turn" ? undefined : fromHand ? "play" : "discard";
    else if (q.kind === "action" || q.kind === "double") target = "play";
    else if (q.kind === "discard" || q.kind === "baron") target = "discard";
    else if (q.kind === "gain") {
      if (
        q.source === "Artisan" ||
        q.source === "Mine" ||
        (q.source === "Hidden Cove" && cards[command]?.next)
      )
        target = { hand: command };
      else if (q.source !== "Replace") target = "discard";
    }
    const hand = purchasing
      ? Array.from(el.querySelectorAll(".hand .tile"), capture).filter(
          (s) => !!s,
        )
      : [];
    const player = g.players[seat];
    const top = player.played.at(-1);
    pending.current = {
      revision: g.revision,
      turns: player.turns,
      played: player.played.length,
      hand,
      stack:
        top && player.pending.includes(top)
          ? undefined
          : capture(el.querySelector('[data-pile="play"]')),
      source: button && capture(button),
      target,
    };
  }
  useLayoutEffect(() => {
    const el = board.current,
      flights = layer.current,
      s = pending.current;
    if (!s || !el || !flights) return;
    pending.current = null;
    if (
      g.revision <= s.revision ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const play = el.querySelector<HTMLElement>('[data-pile="play"]')!;
    const discard = el.querySelector<HTMLElement>('[data-pile="discard"]')!;
    if (s.source && s.target) {
      const target =
        typeof s.target === "object"
          ? handTarget(el, s.target.hand)
          : s.target === "play"
            ? play
            : discard;
      if (target) fly(s.source, target, flights, 0);
    }
    if (g.players[seat].turns > s.turns) {
      const delay = s.source ? 330 : 0;
      const bounds = el.querySelector(".hand")!.getBoundingClientRect();
      const visible = s.hand.filter(
        ({ rect }) =>
          rect.left + rect.width / 2 > bounds.left &&
          rect.right - rect.width / 2 < bounds.right,
      );
      if (s.stack) fly(s.stack, discard, flights, delay, true);
      visible.forEach((card, i) =>
        fly(card, discard, flights, delay + 45 * (i + 1), true),
      );
      // A new decision may already be live after the bots finish. Never hide
      // clickable cards behind a delayed deal animation.
      if (g.prompt) return;
      const hand = el.querySelector(".hand")!;
      hand.querySelectorAll(".tile > .face").forEach((face, i) => {
        face.animate(
          [
            { opacity: 0, transform: "translateY(25px) rotate(-5deg)" },
            { opacity: 1, transform: "none" },
          ],
          {
            duration: 275,
            delay: delay + 100 + i * 36,
            fill: "backwards",
            easing: "ease-out",
          },
        );
      });
    } else if (s.target === "discard" && s.hand.length) {
      // An additional buy can automatically put some Treasures into play.
      const names = g.players[seat].played.slice(s.played);
      for (const [index, name] of names.entries()) {
        const i = s.hand.findIndex(
          (item) => item.face.querySelector(".card-name")?.textContent === name,
        );
        if (i !== -1)
          fly(s.hand.splice(i, 1)[0], play, flights, index * 45, true);
      }
    }
  }, [g.revision, seat]);
  return { board, layer, prepare };
}
