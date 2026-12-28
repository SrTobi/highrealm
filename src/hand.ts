import { useLayoutEffect, useRef, useState } from "react";

export const handGap = 10;

// Use the actual space beside the piles, including when the sidebar disappears.
export function useHandSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, preferred: 0 });
  useLayoutEffect(() => {
    const hand = ref.current!;
    const measure = hand.querySelector<HTMLElement>(".hand-size")!;
    function update() {
      const width = hand.clientWidth;
      const preferred = measure.offsetWidth;
      setSize((old) =>
        old.width === width && old.preferred === preferred
          ? old
          : { width, preferred },
      );
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(hand);
    observer.observe(measure);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

// The hand is already sorted. Reserve a complete face for each distinct name
// on a row and divide the remaining space equally among its extra copies.
export function handRows(names: string[], width: number, preferred: number) {
  const rows: { face: number; cards: { name: string; width: number }[] }[] = [];
  if (!width || !preferred) return rows;
  const edge = Math.max(24, Math.min(36, Math.floor(width / 10)));
  // Keep a five-card opening hand (two names and three extra copies) on one row.
  const minimum = Math.min(
    preferred,
    Math.max(70, Math.min(88, Math.floor((width - handGap - 3 * edge) / 2))),
  );
  let start = 0;
  while (start < names.length) {
    let end = start;
    let distinct = 0;
    let required = 0;
    while (end < names.length) {
      // Keep a set of identical cards together unless it cannot fit on a row by itself.
      let limit = end + 1;
      while (limit < names.length && names[limit] === names[end]) limit++;
      const first = minimum + (distinct ? handGap : 0);
      const count = limit - end;
      const capacity = 1 + Math.floor((width - required - first) / edge);
      if (count > capacity && distinct) break;
      const take = Math.min(count, Math.max(1, capacity));
      required += first + (take - 1) * edge;
      distinct++;
      end += take;
      if (take < count) break;
    }
    const copies = end - start - distinct;
    const available = width - (distinct - 1) * handGap;
    const face = Math.min(
      preferred,
      Math.floor((available - copies * edge) / distinct),
    );
    const stride = copies
      ? Math.floor((available - distinct * face) / copies)
      : Infinity;
    // Leave a clear overlap even when the row is just a few pixels short.
    const peek =
      stride >= face + handGap
        ? face
        : Math.min(stride, Math.floor(face * 0.7));
    const row = names.slice(start, end);
    rows.push({
      face,
      cards: row.map((name, i) => ({
        name,
        width: name === row[i + 1] ? peek : face,
      })),
    });
    start = end;
  }
  return rows;
}
