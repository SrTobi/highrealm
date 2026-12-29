import { useState, type ReactNode } from "react";
import {
  Crown,
  ChevronDown,
  ChevronRight,
  Shield,
  Coins,
  Medal,
  ChartNoAxesColumn,
  ChartLine,
  Layers,
} from "lucide-react";
import { cards, is } from "./cards.ts";
import { art } from "./assets.ts";
import { CardCollection, CardThumb, RecapContent } from "./Recap.tsx";
import type { GameView } from "./game.ts";
import type { ImpactReport, CardStats } from "./impact.ts";
import "./results.css";
import { Progress } from "./Progress.tsx";

const categories = ["Scores", "Card Impact", "Progress", "Statistics"] as const;
type Tab = (typeof categories)[number];
const fmt = (n: number, d = 1) =>
  n > 0 && n < 0.5 * 10 ** -d
    ? "<" + (10 ** -d).toFixed(d)
    : Number(n.toFixed(d)).toString();
const playable = (s: CardStats) =>
  is(s.name, "Action") || is(s.name, "Treasure");
const disruption = (s: CardStats) => s.curses + s.forced + s.destroyed;
function awards({ stats, combo, best }: ImpactReport) {
  const list: {
    label: string;
    names: string[];
    value: string;
    detail: string;
  }[] = [];
  const candidates = stats.filter(playable);
  function top(
    label: string,
    score: (s: CardStats) => number,
    describe: (s: CardStats) => string,
  ) {
    const s = [...candidates].sort((a, b) => score(b) - score(a))[0];
    if (s && score(s) > 0)
      list.push({ label, names: [s.name], value: s.name, detail: describe(s) });
  }
  top(
    "Most valuable card",
    (s) => s.credit,
    (s) => fmt(s.credit) + " estimated VP",
  );
  top(
    "Biggest earner",
    (s) => s.coins + s.banked,
    (s) => s.coins + s.banked + " coins generated",
  );
  top(
    "Best draw card",
    (s) => s.drawn,
    (s) => s.drawn + " cards drawn",
  );
  top(
    "Engine builder",
    (s) => s.actionsUsed,
    (s) => s.actionsUsed + " extra Actions used",
  );
  top("Most disruptive", disruption, (s) =>
    [
      s.curses && s.curses + " Curses",
      s.forced && s.forced + " discarded",
      s.destroyed && s.destroyed + " trashed",
    ]
      .filter(Boolean)
      .join(" · "),
  );
  top(
    "Best investment",
    (s) => s.efficiency,
    (s) => fmt(s.efficiency, 2) + " VP per cost",
  );
  const idle = candidates
    .filter(
      (s) =>
        s.copies &&
        cards[s.name].cost &&
        !s.blocks &&
        !disruption(s) &&
        !s.tokens &&
        !s.direct &&
        !s.trashed &&
        !s.credit &&
        !s.gains &&
        !s.banked &&
        !s.drawn &&
        !s.actionsUsed &&
        !s.buysUsed &&
        !s.coins &&
        !s.saved,
    )
    .sort(
      (a, b) => a.played / a.copies - b.played / b.copies || b.paid - a.paid,
    )[0];
  if (idle)
    list.push({
      label: "Least useful",
      names: [idle.name],
      value: idle.name,
      detail: idle.played + " plays · no tracked payoff",
    });
  if (combo)
    list.push({
      label: "Best combination",
      names: combo.names,
      value: combo.names.join(" → "),
      detail: combo.count + " linked plays",
    });
  if (best)
    list.push({
      label: "Best turn",
      names: best.bought.slice(0, 2),
      value: "Turn " + best.number,
      detail: fmt(best.points) + " VP · " + best.spent + " coins spent",
    });
  return list;
}
function Awards({ report }: { report: ImpactReport }) {
  const items = awards(report);
  return (
    <div className="honors">
      {items.map((a) => (
        <div key={a.label}>
          <div className="award-art">
            {a.names.length ? (
              a.names.map((n, i) => <CardThumb key={i} name={n} />)
            ) : (
              <Medal />
            )}
          </div>
          <div>
            <small>{a.label}</small>
            <strong>{a.value}</strong>
            <span>{a.detail}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function Details({ s }: { s: CardStats }) {
  const measures: [string, number | string][] = [
    ["Copies acquired", s.copies],
    ["Copies bought", s.bought],
    ["Coins paid", s.paid],
    ["Times played", s.played],
    ["Coins in play", s.coins],
    ["Coins banked", s.banked],
    ["Discounts used", s.saved],
    ["Cards gained by effect", s.gains],
    ["Cards drawn", s.drawn],
    ["Draws played", s.drawsPlayed],
    ["Extra Actions used / given", s.actionsUsed + " / " + s.actions],
    ["Extra Buys used / given", s.buysUsed + " / " + s.buys],
    ["Cards trashed", s.trashed],
    ["Coppers, Estates or Curses removed", s.junk],
    ["Curses given", s.curses],
    ["Rival cards discarded", s.forced],
    ["Rival cards trashed", s.destroyed],
    ["Attacks blocked", s.blocks],
    ["VP in final deck", s.direct],
    ["VP tokens", s.tokens],
    ["Province buys assisted", s.provinces],
    ["Indirect coins (est.)", fmt(s.indirect)],
    ["VP per copy (est.)", fmt(s.credit / (s.copies || 1), 2)],
    [
      "VP per cost (est.)",
      cards[s.name].cost && s.copies ? fmt(s.efficiency, 2) : "—",
    ],
  ];
  return (
    <div className="impact-detail">
      <img alt={s.name} src={art(cards[s.name].art)} />
      <div>
        <strong>Estimated contribution · {fmt(s.credit, 2)} VP</strong>
        <div className="path-list">
          {Object.entries(s.via)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => (
              <span key={k}>
                {cards[k] && <CardThumb name={k} />}
                {k} +{fmt(v, 2)}
              </span>
            ))}
        </div>
        <dl>
          {measures
            .filter(
              ([label, n], i) =>
                i < 4 ||
                (Number(n) !== 0 && n !== "0 / 0") ||
                label.includes("per "),
            )
            .map(([label, n]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{n}</dd>
              </div>
            ))}
        </dl>
      </div>
    </div>
  );
}
const rankings = {
  "Estimated VP": (s: CardStats) => s.credit,
  "VP per copy": (s: CardStats) => s.credit / Math.max(1, s.copies),
  Efficiency: (s: CardStats) => s.efficiency,
  Plays: (s: CardStats) => s.played,
  "Coins generated": (s: CardStats) => s.coins + s.banked,
  "Cards drawn": (s: CardStats) => s.drawn,
  "Extra Actions used": (s: CardStats) => s.actionsUsed,
  "Extra Buys used": (s: CardStats) => s.buysUsed,
  "Cards trashed": (s: CardStats) => s.trashed,
  "Discounts used": (s: CardStats) => s.saved,
  "Rival cards affected": disruption,
  "Province buys assisted": (s: CardStats) => s.provinces,
  "Attacks blocked": (s: CardStats) => s.blocks,
};
function Impact({ report }: { report: ImpactReport }) {
  const [sort, setSort] = useState<keyof typeof rankings>("Estimated VP");
  const measure = rankings[sort];
  const rows = report.stats
    .filter(playable)
    .sort(
      (a, b) =>
        measure(b) - measure(a) ||
        b.credit - a.credit ||
        a.name.localeCompare(b.name),
    );
  const top = rows.length ? measure(rows[0]) : 0;
  const total = report.totals.attributed;
  return (
    <>
      <div className="impact-heading">
        <span>
          <b>{fmt(total)} VP</b> traced to plays and purchases
        </span>
        <select
          aria-label="Rank cards by"
          value={sort}
          onChange={(e) => setSort(e.target.value as keyof typeof rankings)}
        >
          {Object.keys(rankings).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="impact-list" key={sort}>
        {rows.map((s, i) => {
          const value = measure(s);
          return (
            <details key={s.name}>
              <summary>
                <small>{i + 1}</small>
                <CardThumb name={s.name} />
                <div className="rank-track">
                  <strong>{s.name}</strong>
                  <div>
                    <i
                      style={{ width: (top ? (100 * value) / top : 0) + "%" }}
                    />
                  </div>
                </div>
                <span className="rank-value">
                  {sort === "Efficiency"
                    ? cards[s.name].cost
                      ? fmt(value, 2) + " / cost"
                      : "—"
                    : sort === "Estimated VP" || sort === "VP per copy"
                      ? fmt(value, 2) + " VP"
                      : value}
                  <small>
                    {total ? fmt((100 * s.credit) / total) : 0}% of credit
                  </small>
                </span>
                <ChevronDown size={16} />
              </summary>
              <Details s={s} />
            </details>
          );
        })}
      </div>
      <details className="method">
        <summary>How the estimates work</summary>
        <p>
          The game records plays, effects and spending during the match. The
          percentages split the positive VP we could trace, including VP tokens.
          Starting Estates, penalties and points without a recorded source stay
          outside the pool. Scoring-only cards appear under Scores.
        </p>
        <p>
          For each purchase, the game estimates how often a contribution would
          take the total across the price in different orders, including earlier
          spending and discounts. For more than 24 contributions it samples 512
          orders. Banked coins and extra Actions and Buys are used oldest first.
        </p>
        <p>
          A play with helpers keeps 70% of its credit. The other 30% passes back
          through draws, extra Actions and earlier gains or purchases. An extra
          Buy receives 30% of its purchase credit. Identical copies share
          acquisition history. Indirect coins follow the same links.
        </p>
        <p>
          Efficiency divides estimated VP by printed cost times copies acquired,
          including free gains. Zero-cost cards have no cost ratio. Attacks,
          defense and thinning are counted separately because their effect on
          the final score is uncertain.
        </p>
      </details>
    </>
  );
}

type Seat = GameView["players"][number];
function Comparison({
  game,
  games,
}: {
  game: GameView;
  games: ImpactReport[];
}) {
  const columns = games.map(({ stats, totals }, i) => {
    const p = game.players[i];
    const sum = (f: (s: CardStats) => number) =>
      stats.reduce((v, s) => v + f(s), 0);
    return {
      "Victory points": p.vp ?? 0,
      Turns: p.turns,
      "Final deck size": p.collection?.length ?? 0,
      "VP tokens": p.tokens,
      "Coins generated": sum((s) => s.coins + s.banked),
      "Coins spent": totals.spent,
      "Coins banked": sum((s) => s.banked),
      "Bank withdrawals": totals.withdrawn,
      "Discounts used": sum((s) => s.saved),
      "Avg. buying power": totals.power / Math.max(1, p.turns),
      "Unspent coins": totals.wasted,
      "Actions played": sum((s) => (is(s.name, "Action") ? s.played : 0)),
      "Cards drawn by effects": sum((s) => s.drawn),
      "Draws played": sum((s) => s.drawsPlayed),
      "Extra Actions used": sum((s) => s.actionsUsed),
      "Extra Buys used": sum((s) => s.buysUsed),
      "Cards bought": sum((s) => s.bought),
      "Cards gained by effects": sum((s) => s.gains),
      "Cards trashed": sum((s) => s.trashed),
      "Curses given": sum((s) => s.curses),
      "Rival cards discarded": sum((s) => s.forced),
      "Rival cards trashed": sum((s) => s.destroyed),
      "Attacks blocked": sum((s) => s.blocks),
    };
  });
  return (
    <>
      <table className="match-comparison">
        <thead>
          <tr>
            <th>Match totals</th>
            {game.players.map((p, i) => (
              <th key={i} scope="col">
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.keys(columns[0]) as (keyof (typeof columns)[number])[]).map(
            (label) => {
              const values = columns.map((c) => c[label]);
              const maximum = Math.max(...values);
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {values.map((n, i) => (
                    <td
                      key={i}
                      className={
                        n === maximum && Math.min(...values) !== maximum
                          ? "peak"
                          : ""
                      }
                    >
                      {fmt(n)}
                    </td>
                  ))}
                </tr>
              );
            },
          )}
        </tbody>
      </table>
      <p className="report-note">
        Gold marks the highest value in each row. Generated coins include
        deposits once. Buying power includes available savings and Treasures in
        hand. Unspent coins include unused Treasures and exclude savings.
      </p>
    </>
  );
}

function Points({ player, report }: { player: Seat; report?: ImpactReport }) {
  return (
    <>
      <div className="path-list">
        {report?.stats
          .filter((s) => s.direct)
          .map((s) => (
            <span key={s.name}>
              <CardThumb name={s.name} />
              {s.name} {s.direct} VP
            </span>
          ))}
        {!!player.tokens && (
          <span>
            <Shield size={15} />
            {player.tokens} VP from tokens
          </span>
        )}
        {!!player.bank && (
          <span>
            <Coins size={15} />
            {player.bank} banked
          </span>
        )}
      </div>
      {player.collection && <CardCollection names={player.collection} />}
    </>
  );
}

export function Results({
  game,
  me,
  avatar,
}: {
  game: GameView;
  me: number;
  avatar: (seat: number) => ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("Scores");
  const [seat, setSeat] = useState(me);
  const reports = game.reports;
  const last = game.recaps[0];
  const standings = game.players
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (b.p.vp ?? 0) - (a.p.vp ?? 0) || a.p.turns - b.p.turns);
  const report = reports?.[seat];
  return (
    <div className="match-report">
      {reports && (
        <div className="report-tabs" role="tablist" aria-label="Game results">
          {categories.map((name, i) => {
            const Icon = [Crown, Layers, ChartLine, ChartNoAxesColumn][i];
            return (
              <button
                role="tab"
                id={"tab-" + i}
                key={name}
                aria-selected={tab === name}
                aria-controls="report-content"
                onClick={() => setTab(name)}
              >
                <Icon size={16} />
                {name}
              </button>
            );
          })}
        </div>
      )}
      <div
        id="report-content"
        role="tabpanel"
        aria-labelledby={"tab-" + categories.indexOf(tab)}
        key={tab}
      >
        {tab === "Scores" && (
          <>
            {standings.map(({ p, i }) => (
              <details
                className={
                  "standing " + (game.winners.includes(i) ? "won" : "")
                }
                key={i}
              >
                <summary>
                  {avatar(i)}
                  <div>
                    <strong>
                      {game.winners.includes(i) && <Crown size={16} />}
                      {p.name}
                      {i === me ? " (you)" : ""}
                    </strong>
                    <small>
                      {p.turns} {p.turns === 1 ? "turn" : "turns"} ·{" "}
                      {p.collection?.length} cards
                    </small>
                  </div>
                  <b>{p.vp} VP</b>
                  <ChevronDown size={17} />
                </summary>
                <Points player={p} report={reports?.[i]} />
              </details>
            ))}
          </>
        )}
        {(tab === "Card Impact" || tab === "Scores") && report && (
          <>
            <div className="report-chooser">
              <h3>{tab === "Scores" ? "Awards" : "Card Impact"}</h3>
              <select
                aria-label="View player"
                value={seat}
                onChange={(e) => setSeat(+e.target.value)}
              >
                {game.players.map((p, i) => (
                  <option value={i} key={i}>
                    {p.name}
                    {me === i ? " (you)" : ""}
                  </option>
                ))}
              </select>
            </div>
            {tab === "Scores" ? (
              <>
                <Awards report={report} />
                <p className="report-note">
                  Best combination counts linked plays. Best turn ranks retained
                  VP and tokens, then spending. Awards appear when a card
                  qualifies.
                </p>
                <button
                  className="impact-link"
                  onClick={() => setTab("Card Impact")}
                >
                  Explore card contributions <ChevronRight size={16} />
                </button>
              </>
            ) : (
              <Impact report={report} key={seat} />
            )}
          </>
        )}
        {tab === "Scores" && last && last.id === game.revision && (
          <details className="final-recap">
            <summary>{game.players[last.seat].name} · Final turn</summary>
            <RecapContent recap={last} />
          </details>
        )}
        {tab === "Progress" && reports && game.rounds && (
          <Progress
            reports={reports}
            rounds={game.rounds}
            firstSeat={game.firstSeat}
            names={game.players.map((p) => p.name)}
            me={me}
          />
        )}
        {tab === "Statistics" && reports && (
          <Comparison game={game} games={reports} />
        )}
      </div>
    </div>
  );
}
