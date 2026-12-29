import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { ChevronLeft, ChevronRight, ChevronsRight } from "lucide-react";
import type { RoundSnapshot } from "./game.ts";
import type { ImpactReport } from "./impact.ts";
import { CardThumb } from "./Recap.tsx";
import { groupCards } from "./turns.ts";
import "./progress.css";

type Measure = {
  label: string;
  get: (
    state: RoundSnapshot,
    turn: ImpactReport["turns"][number] | undefined,
    previous?: RoundSnapshot,
  ) => number | undefined;
};
type Group = { title: string; unit: string; hint: string; measures: Measure[] };
const groups: Group[] = [
  {
    title: "Score",
    unit: "VP",
    hint: "Scores use each card’s value at the end of that round, including penalties.",
    measures: [
      { label: "Victory points", get: (s) => s.vp },
      { label: "VP from cards", get: (s) => s.vp - s.tokens },
      { label: "VP tokens", get: (s) => s.tokens },
      {
        label: "Change in VP",
        get: (s, _, prev) => (prev ? s.vp - prev.vp : undefined),
      },
    ],
  },
  {
    title: "Deck",
    unit: "cards",
    hint: "Counts all cards owned, including hand, discard and cards in play. A card with two types counts in both.",
    measures: [
      { label: "Deck size", get: (s) => s.deck },
      { label: "Actions in deck", get: (s) => s.actions },
      { label: "Treasures in deck", get: (s) => s.treasures },
      { label: "Victory cards", get: (s) => s.victories },
      { label: "Curses", get: (s) => s.curses },
    ],
  },
  {
    title: "Wealth",
    unit: "coins",
    hint: "Deck value is the sum of the printed coins on your Treasures. Banked coins carry over between turns.",
    measures: [
      { label: "Coins in deck", get: (s) => s.treasureValue },
      { label: "Banked coins", get: (s) => s.bank },
    ],
  },
  {
    title: "Buying",
    unit: "coins",
    hint: "Buying power includes coins spent, unspent income, Treasures left in hand and the closing bank balance. Discounts are tracked separately.",
    measures: [
      { label: "Buying power", get: (_, t) => t?.power },
      { label: "Coins spent", get: (_, t) => t?.spent },
      { label: "Unspent coins", get: (_, t) => t?.unspent },
      { label: "Discounts used", get: (_, t) => t?.discounts },
    ],
  },
  {
    title: "Activity",
    unit: "cards",
    hint: "Repeated plays count each time. Draws exclude the opening hand and cleanup. Gains include purchases, gifts and penalties.",
    measures: [
      { label: "Actions played", get: (_, t) => t?.actionsPlayed },
      { label: "Treasures played", get: (_, t) => t?.treasuresPlayed },
      {
        label: "Drawn by effects",
        get: (s, _, prev) => (prev ? s.drawn : undefined),
      },
      {
        label: "Cards gained",
        get: (s, _, prev) => (prev ? s.gained : undefined),
      },
      {
        label: "Cards trashed",
        get: (s, _, prev) => (prev ? s.trashed : undefined),
      },
    ],
  },
];
const colors = ["#ffcf78", "#68dfce", "#b59dff", "#ff8c9e", "#83bfff"];
const strokes = ["", "8 4", "2 4", "12 4 2 4", "5 3"];
type Series = { label: string; values: (number | undefined)[]; index: number };
type ChartProps = {
  lines: Series[];
  unit: string;
  round: number;
  last: number;
  select: (n: number) => void;
};

function Chart({ lines, unit, round, last, select }: ChartProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    const svg = ref.current!;
    const observer = new ResizeObserver(() => setWidth(svg.clientWidth));
    observer.observe(svg);
    setWidth(svg.clientWidth);
    return () => observer.disconnect();
  }, []);
  const left = 34,
    right = Math.max(left + 1, width - 16),
    top = 17,
    height = width < 480 ? 164 : 202;
  const values = lines.flatMap((line) =>
    line.values.filter((n) => n !== undefined),
  );
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values);
  const raw = Math.max(1, (max - min) / 5);
  const scale = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10]
    .map((v) => v * scale)
    .find((v) => Number.isInteger(v) && v >= raw)!;
  const low = Math.floor(min / step) * step,
    high = Math.max(low + step, Math.ceil(max / step) * step);
  const x = (n: number) => left + (n / last) * (right - left);
  const y = (n: number) => top + (height * (high - n)) / (high - low);
  // Use regular round intervals and keep room for the exact final label.
  const tickStep = Math.ceil(
    last / Math.max(1, Math.floor((right - left) / 48)),
  );
  const ticks = [0];
  for (let n = tickStep; n < last && x(last) - x(n) > 28; n += tickStep)
    ticks.push(n);
  ticks.push(last);
  const inspect = (e: PointerEvent<SVGSVGElement>) => {
    const distance =
      e.clientX - e.currentTarget.getBoundingClientRect().left - left;
    select(
      Math.min(
        last,
        Math.max(0, Math.round((distance / (right - left)) * last)),
      ),
    );
  };
  return (
    <svg
      ref={ref}
      className="progress-plot"
      role="img"
      aria-label={unit + " by round. " + lines.map((l) => l.label).join(", ")}
      height={height + top + 32}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        inspect(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse" || e.buttons) inspect(e);
      }}
    >
      {Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => {
        const value = low + i * step;
        return (
          <g key={value}>
            <line
              x1={left}
              x2={right}
              y1={y(value)}
              y2={y(value)}
              stroke={value === 0 ? "#879bb4" : "#30435a"}
            />
            <text x={left - 8} y={y(value) + 4} textAnchor="end">
              {value}
            </text>
          </g>
        );
      })}
      {ticks.map((n) => {
        return (
          <text key={n} x={x(n)} y={height + top + 21} textAnchor="middle">
            {n || "Start"}
          </text>
        );
      })}
      <line
        x1={x(round)}
        x2={x(round)}
        y1={top - 7}
        y2={top + height}
        stroke="#fff4cc"
        strokeOpacity=".7"
        strokeDasharray="3 4"
      />
      {lines.map(({ index: i, values }) => {
        const points = values.flatMap((v, n) =>
          v === undefined ? [] : [[x(n), y(v)]],
        );
        if (!points.length) return null;
        const v = values[round];
        return (
          <g key={i}>
            <polyline
              fill="none"
              stroke={colors[i]}
              strokeWidth={2.6}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={strokes[i]}
              points={points.map((p) => p.join(",")).join(" ")}
            />
            {points.length === 1 && (
              <circle
                cx={points[0][0]}
                cy={points[0][1]}
                r="3"
                fill={colors[i]}
              />
            )}
            {v !== undefined && (
              <circle
                cx={x(round)}
                cy={y(v)}
                r="4.7"
                fill={colors[i]}
                stroke="#081524"
                strokeWidth="2"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

type ProgressProps = {
  names: string[];
  rounds: RoundSnapshot[][];
  reports: ImpactReport[];
  me: number;
  firstSeat: number;
};
function highlights(
  rounds: RoundSnapshot[][],
  reports: ImpactReport[],
  seat: number,
  order: number[],
) {
  type Moment = {
    round: number;
    player: number;
    label: string;
    value: number;
    unit: string;
  };
  let province: Moment | undefined,
    peak: Moment | undefined,
    gain: Moment | undefined;
  for (let r = 1; r < rounds.length; r++) {
    for (const i of order) {
      if (seat !== -1 && seat !== i) continue;
      const turn = reports[i].turns[r - 1];
      const delta = rounds[r][i].vp - rounds[r - 1][i].vp;
      if (delta > (gain?.value ?? 0))
        gain = {
          round: r,
          player: i,
          label: "Biggest VP gain",
          value: delta,
          unit: "VP",
        };
      if (!turn) continue;
      if (turn.power > (peak?.value ?? 0))
        peak = {
          round: r,
          player: i,
          label: "Peak buying power",
          value: turn.power,
          unit: "coins",
        };
      if (!province && turn.bought.includes("Province"))
        province = {
          round: r,
          player: i,
          label: "First Province buy",
          value: 0,
          unit: "",
        };
    }
  }
  return [gain, peak, province].filter((m) => m !== undefined);
}
export function Progress({
  names,
  rounds,
  reports,
  me,
  firstSeat,
}: ProgressProps) {
  const last = rounds.length - 1;
  const [round, select] = useState(last);
  const [seat, setSeat] = useState(-1);
  const [groupIndex, setGroup] = useState(0);
  const [metric, setMetric] = useState(0);
  const [hidden, hide] = useState<number[]>([]);
  const group = groups[groupIndex];
  const chart = useRef<HTMLDivElement>(null);
  // Resolve ties and list purchases in actual play order.
  const order = useMemo(
    () =>
      Array.from(
        { length: reports.length },
        (_, i) => (i + firstSeat) % reports.length,
      ),
    [reports.length, firstSeat],
  );
  const moments = useMemo(
    () => highlights(rounds, reports, seat, order),
    [rounds, reports, seat, order],
  );
  const comparing = seat === -1;
  const playerName = (i: number) => names[i] + (i === me ? " (you)" : "");
  const series = (i: number, measure: Measure, index: number): Series => ({
    label: comparing ? playerName(i) : measure.label,
    values: rounds.map((points, r) =>
      measure.get(points[i], reports[i].turns[r - 1], rounds[r - 1]?.[i]),
    ),
    index,
  });
  const lines = comparing
    ? names.map((_, i) => series(i, group.measures[metric], i))
    : group.measures.map((m, i) => series(seat, m, i));
  const visible = lines.filter((l) => !hidden.includes(l.index));
  const partial = reports.some((r) => r.turns.length < round);
  const heading = comparing
    ? group.measures[metric].label
    : group.title + " · " + names[seat];
  return (
    <section className="match-progress">
      <div className="progress-groups" role="group" aria-label="Chart group">
        {groups.map((g, i) => (
          <button
            key={g.title}
            aria-pressed={i === groupIndex}
            onClick={() => {
              setGroup(i);
              setMetric(0);
              hide([]);
            }}
          >
            {g.title}
          </button>
        ))}
      </div>
      <div className="progress-options">
        <select
          aria-label="Chart player"
          value={seat}
          onChange={(e) => {
            setSeat(+e.target.value);
            hide([]);
          }}
        >
          <option value={-1}>All players</option>
          {names.map((_, i) => (
            <option key={i} value={i}>
              {playerName(i)}
            </option>
          ))}
        </select>
        {comparing ? (
          <select
            aria-label="Chart metric"
            value={metric}
            onChange={(e) => setMetric(+e.target.value)}
          >
            {group.measures.map((m, i) => (
              <option key={m.label} value={i}>
                {m.label}
              </option>
            ))}
          </select>
        ) : (
          <span>All {group.title.toLowerCase()} metrics</span>
        )}
      </div>
      <div className="chart-frame" ref={chart}>
        <div className="chart-header">
          <h3>{heading}</h3>
          <span>{group.unit} by round</span>
        </div>
        <Chart
          lines={visible}
          unit={group.unit}
          round={round}
          last={last}
          select={select}
        />
        <div className="round-readout">
          <button
            aria-label="Previous round"
            disabled={!round}
            onClick={() => select(round - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <strong aria-live="polite">
            {round ? "Round " + round + " of " + last : "Starting decks"}
          </strong>
          <button
            aria-label="Next round"
            disabled={round === last}
            onClick={() => select(round + 1)}
          >
            <ChevronRight size={17} />
          </button>
          <button
            aria-label="Final round"
            disabled={round === last}
            onClick={() => select(last)}
          >
            <ChevronsRight size={17} />
          </button>
        </div>
        <div className="line-legend" role="group" aria-label="Visible lines">
          {lines.map(({ index: i, label, values }) => {
            const on = !hidden.includes(i);
            return (
              <button
                key={i}
                aria-pressed={on}
                disabled={on && visible.length === 1}
                onClick={() =>
                  hide(on ? [...hidden, i] : hidden.filter((n) => n !== i))
                }
              >
                <svg width="23" height="10" aria-hidden="true">
                  <line
                    x1="1"
                    y1="5"
                    x2="22"
                    y2="5"
                    stroke={colors[i]}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={strokes[i]}
                  />
                </svg>
                <span>{label}</span>
                <b style={{ color: colors[i] }}>{values[round] ?? "—"}</b>
              </button>
            );
          })}
        </div>
      </div>
      {moments.length > 0 && (
        <div
          className="round-jumps"
          role="group"
          aria-label="Jump to highlights"
        >
          {moments.map((m) => (
            <button
              key={m.label}
              onClick={() => {
                setGroup(
                  groups.findIndex(
                    (g) =>
                      g.title === (m.unit === "coins" ? "Buying" : "Score"),
                  ),
                );
                setMetric(0);
                hide([]);
                select(m.round);
                chart.current?.scrollIntoView({ block: "nearest" });
              }}
            >
              <small>Round {m.round}</small>
              <strong>{m.label}</strong>
              <span>
                {names[m.player]}
                {m.value ? " · " + m.value + " " + m.unit : ""}
              </span>
            </button>
          ))}
        </div>
      )}
      <p className="report-note">
        Tap or drag to inspect a round. Select a legend entry to hide its line.{" "}
        {group.hint}
      </p>
      {round > 0 && (
        <div className="round-purchases">
          <h3>Round {round} · Buys and VP change</h3>
          {partial && (
            <p className="report-note">
              The game ended before everyone took a turn.
            </p>
          )}
          {order.map((i) => {
            if (!comparing && seat !== i) return null;
            const turn = reports[i].turns[round - 1];
            const delta = rounds[round][i].vp - rounds[round - 1][i].vp;
            return (
              <div key={i}>
                <strong>{playerName(i)}</strong>
                <div className="round-loot">
                  {turn?.bought.length
                    ? groupCards(turn.bought).map(([name, n]) => (
                        <span key={name}>
                          <CardThumb name={name} />
                          {name}
                          {n > 1 ? " ×" + n : ""}
                        </span>
                      ))
                    : turn
                      ? "No purchase"
                      : "No turn"}
                </div>
                <span className={delta > 0 ? "up" : delta < 0 ? "down" : ""}>
                  {delta > 0 ? "+" : ""}
                  {delta} VP
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
