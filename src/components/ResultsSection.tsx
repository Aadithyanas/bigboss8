import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  EyeOff,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import type { VotingResultsPayload, VotingResultItem } from "../types/database";

interface ResultsSectionProps {
  data: VotingResultsPayload | null;
  loading: boolean;
  isRefreshing: boolean;
  lastUpdated: Date | null;
  isAdmin: boolean;
  onRefresh: () => void;
}

const CHART_PALETTE = [
  "#14B8A6", // Luminous Teal
  "#D4AF37", // Stage Gold
  "#3B82F6", // Royal Blue
  "#8B5CF6", // Violet
  "#64748B", // Slate Steel
];

function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const end = value;
    if (start === end) return;
    const duration = 650;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + (end - start) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <>
      {decimals > 0
        ? display.toFixed(decimals)
        : Math.round(display).toLocaleString()}
      {suffix}
    </>
  );
}

/**
 * Computes live statistical win probabilities and trajectory curves directly
 * from current database vote shares (never hardcoded fake values).
 */
function computeWinPredictions(
  results: VotingResultItem[],
  totalVotes: number
) {
  if (results.length === 0) return [];

  if (totalVotes === 0) {
    const equalProb = Number((100 / results.length).toFixed(1));
    return results.map((item, idx) => ({
      ...item,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      winProbability: equalProb,
      points: [equalProb, equalProb, equalProb, equalProb],
    }));
  }

  const shares = results.map((r) => Number(r.percentage) / 100);
  const sharpness = Math.min(3.5 + Math.log10(totalVotes + 1) * 1.4, 7.5);
  const expWeights = shares.map((s) => Math.exp(s * sharpness));
  const sumWeights = expWeights.reduce((acc, w) => acc + w, 0);

  return results.map((item, idx) => {
    const currentPct = Number(item.percentage);
    const winProb = Number(((expWeights[idx] / sumWeights) * 100).toFixed(1));
    const equalBase = 100 / results.length;
    const p0 = Number(equalBase.toFixed(1));
    const p1 = Number(((equalBase + currentPct) / 2).toFixed(1));
    const p2 = Number(currentPct.toFixed(1));
    const p3 = winProb;

    return {
      ...item,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      winProbability: winProb,
      points: [p0, p1, p2, p3],
    };
  });
}

// Exact 2:1 equal-sided isometric projection (±26.57°, 346.6px on every side)
const ISO_OX = 110;
const ISO_OY = 310;
const ISO_UX = 310;
const ISO_UY = -155;
const ISO_VX = 310;
const ISO_VY = 155;
const ISO_Z_MAX = 220; // Taller 100% height in pixels

function iso(u: number, v: number, z = 0): [number, number] {
  return [
    ISO_OX + u * ISO_UX + v * ISO_VX,
    ISO_OY + u * ISO_UY + v * ISO_VY - z,
  ];
}

function pts(points: [number, number][]): string {
  return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

const LANE_SLOTS = [
  { v: 0.14, u: 0.25 },
  { v: 0.32, u: 0.41 },
  { v: 0.5, u: 0.57 },
  { v: 0.68, u: 0.73 },
  { v: 0.86, u: 0.89 },
];

interface AnimatedIsoBarProps {
  bar: VotingResultItem & {
    color: string;
    winProbability: number;
    u: number;
    v: number;
    pct: number;
    barH: number;
    index: number;
  };
  isHovered: boolean;
  isDimmed: boolean;
  uAngleDeg: number;
  onHover: (id: string | null) => void;
}

function AnimatedIsoBar({
  bar,
  isHovered,
  isDimmed,
  uAngleDeg,
  onHover,
}: AnimatedIsoBarProps) {
  const [animH, setAnimH] = useState(12);

  useEffect(() => {
    const startH = animH;
    const targetH = bar.barH;
    const duration = 800;
    const delay = bar.index * 70;
    let rafId = 0;

    const timer = window.setTimeout(() => {
      const startTime = performance.now();
      const step = (now: number) => {
        const t = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        setAnimH(startH + (targetH - startH) * eased);
        if (t < 1) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bar.barH]);

  // Identical 38.1px x 38.1px isometric square cross-section on both visible faces
  const dv = 0.11;
  const du = 0.11;
  const halfV = dv / 2;
  const halfU = du / 2;
  const isLeader = bar.rank === 1 && bar.vote_count > 0;

  const runwayPoly = pts([
    iso(0.01, bar.v - halfV, 0.2),
    iso(bar.u + halfU, bar.v - halfV, 0.2),
    iso(bar.u + halfU, bar.v + halfV, 0.2),
    iso(0.01, bar.v + halfV, 0.2),
  ]);

  const shadowPoly = pts([
    iso(bar.u - halfU - 0.02, bar.v - halfV - 0.02, 0.3),
    iso(bar.u + halfU + 0.02, bar.v - halfV - 0.02, 0.3),
    iso(bar.u + halfU + 0.02, bar.v + halfV + 0.02, 0.3),
    iso(bar.u - halfU - 0.02, bar.v + halfV + 0.02, 0.3),
  ]);

  const [labelX, labelY] = iso(0.025, bar.v, 0.8);

  const tl0 = iso(bar.u - halfU, bar.v - halfV, 0);
  const bl0 = iso(bar.u - halfU, bar.v + halfV, 0);
  const br0 = iso(bar.u + halfU, bar.v + halfV, 0);

  const tlH = iso(bar.u - halfU, bar.v - halfV, animH);
  const blH = iso(bar.u - halfU, bar.v + halfV, animH);
  const brH = iso(bar.u + halfU, bar.v + halfV, animH);
  const trH = iso(bar.u + halfU, bar.v - halfV, animH);

  const [capCx, capCy] = iso(bar.u, bar.v, animH);
  const [backWallRefX, backWallRefY] = iso(bar.u, 0, animH);
  const [rightWallRefX, rightWallRefY] = iso(1, bar.v, animH);
  const [badgeX, badgeY] = iso(bar.u, bar.v, animH + 32);
  const [faceTextX, faceTextY] = iso(
    bar.u - halfU,
    bar.v,
    Math.min(animH * 0.5, 36)
  );

  // Align horizontal measurement lines on the right face directly with 20%, 40%, 60%, 80% wall marks
  const scaleTicks = [20, 40, 60, 80, 100]
    .map((pct) => (pct / 100) * ISO_Z_MAX)
    .filter((z) => z < animH - 6);

  const shortName = bar.name.split(" ")[0].toUpperCase();

  return (
    <g
      onMouseEnter={() => onHover(bar.contestant_id)}
      onMouseLeave={() => onHover(null)}
      className="cursor-pointer transition-opacity duration-200"
      style={{ opacity: isDimmed ? 0.35 : 1 }}
    >
      {/* Floor Runway Strip */}
      <polygon
        points={runwayPoly}
        fill={bar.color}
        fillOpacity={isHovered || isLeader ? 0.45 : 0.28}
        stroke={bar.color}
        strokeOpacity={0.65}
        strokeWidth="0.8"
      />

      {/* Depth Guide Projections to Both Scale Walls (verifies exact % height) */}
      {bar.pct > 0 && (
        <g opacity={isHovered || isLeader ? 0.78 : 0.35}>
          <line
            x1={capCx}
            y1={capCy}
            x2={backWallRefX}
            y2={backWallRefY}
            stroke={bar.color}
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <circle cx={backWallRefX} cy={backWallRefY} r="2.5" fill={bar.color} />
          <line
            x1={capCx}
            y1={capCy}
            x2={rightWallRefX}
            y2={rightWallRefY}
            stroke={bar.color}
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <circle cx={rightWallRefX} cy={rightWallRefY} r="2.5" fill={bar.color} />
        </g>
      )}

      {/* Ambient Base Glow Shadow */}
      <polygon points={shadowPoly} fill={bar.color} fillOpacity={0.22} />

      {/* Runway Lane Name */}
      <text
        x={labelX}
        y={labelY + 3.5}
        fill="#f8fafc"
        fontSize="10.5"
        fontFamily="monospace"
        fontWeight="700"
        transform={`rotate(${uAngleDeg}, ${labelX}, ${labelY})`}
      >
        {shortName}
      </text>

      {/* Left-Front Face (solid crisp 3D face) */}
      <polygon
        points={pts([tl0, bl0, blH, tlH])}
        fill={bar.color}
        fillOpacity={isHovered ? 1 : 0.96}
        stroke="rgba(255,255,255,0.34)"
        strokeWidth="0.9"
      />

      {/* Right-Front Shaded Face (opaque base + shadow tint for clean 3D depth) */}
      <polygon
        points={pts([bl0, br0, brH, blH])}
        fill={bar.color}
        fillOpacity={isHovered ? 0.98 : 0.94}
      />
      <polygon
        points={pts([bl0, br0, brH, blH])}
        fill="rgba(5,7,12,0.42)"
        stroke="rgba(255,255,255,0.24)"
        strokeWidth="0.9"
      />

      {/* Exact 20%-step measurement lines wrapped across BOTH visible faces */}
      {scaleTicks.map((z) => {
        const [lx1, ly1] = iso(bar.u - halfU, bar.v - halfV + 0.008, z);
        const [cornerX, cornerY] = iso(bar.u - halfU, bar.v + halfV, z);
        const [rx2, ry2] = iso(bar.u + halfU - 0.008, bar.v + halfV, z);
        return (
          <polyline
            key={`tick-${bar.contestant_id}-${z}`}
            points={`${lx1.toFixed(1)},${ly1.toFixed(1)} ${cornerX.toFixed(1)},${cornerY.toFixed(1)} ${rx2.toFixed(1)},${ry2.toFixed(1)}`}
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="0.85"
          />
        );
      })}

      {/* Top Isometric Cap */}
      <polygon
        points={pts([tlH, blH, brH, trH])}
        fill={bar.color}
        fillOpacity={1}
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="1"
      />
      <polygon
        points={pts([tlH, blH, brH, trH])}
        fill="rgba(255,255,255,0.24)"
      />

      {/* Top Cap Number */}
      <text
        x={capCx}
        y={capCy + 4}
        textAnchor="middle"
        fill="#06070a"
        fontSize="11"
        fontFamily="monospace"
        fontWeight="800"
      >
        {String(bar.contestant_number).padStart(2, "0")}
      </text>

      {/* Vertical Percentage on Front Face */}
      {animH >= 38 && (
        <text
          x={faceTextX + 1}
          y={faceTextY}
          textAnchor="middle"
          fill="#ffffff"
          fontSize="11"
          fontFamily="monospace"
          fontWeight="800"
          transform={`rotate(-90, ${faceTextX}, ${faceTextY})`}
        >
          {bar.pct.toFixed(0)}%
        </text>
      )}

      {/* Floating Detail Pin & Live Percentage/Votes Callout Pill */}
      <line
        x1={capCx}
        y1={capCy - 4}
        x2={badgeX}
        y2={badgeY + 11}
        stroke={bar.color}
        strokeOpacity={0.75}
        strokeWidth="1.1"
        strokeDasharray="2 2"
      />
      <circle cx={capCx} cy={capCy - 4} r="2.2" fill="#ffffff" />

      <g transform={`translate(${badgeX}, ${badgeY})`}>
        <rect
          x="-43"
          y="-14"
          width="86"
          height="28"
          rx="14"
          fill="#0c0d13"
          fillOpacity="0.92"
          stroke={isLeader || isHovered ? bar.color : "rgba(255,255,255,0.18)"}
          strokeWidth={isLeader || isHovered ? "1.3" : "0.9"}
        />
        <text
          x="0"
          y="-1"
          textAnchor="middle"
          fill={bar.color}
          fontSize="11"
          fontFamily="monospace"
          fontWeight="800"
        >
          {bar.pct.toFixed(1)}%
        </text>
        <text
          x="0"
          y="9.5"
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="8.5"
          fontFamily="monospace"
        >
          {bar.vote_count} {bar.vote_count === 1 ? "vote" : "votes"}
        </text>
      </g>
    </g>
  );
}

export function ResultsSection({
  data,
  loading,
  isRefreshing,
  lastUpdated,
  isAdmin,
  onRefresh,
}: ResultsSectionProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const resultsPublic = data?.results_public ?? true;
  const results = data?.results ?? [];
  const totalVotes = data?.total_votes ?? 0;

  const predictions = computeWinPredictions(results, totalVotes);

  const stageItems = [...predictions].sort(
    (a, b) => a.contestant_number - b.contestant_number
  );

  // Donut Ring SVG metrics
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulativeFraction = 0;

  // Trajectory SVG dimensions
  const chartW = 540;
  const chartH = 220;
  const padX = 36;
  const padY = 24;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;
  const maxY = Math.max(60, ...predictions.flatMap((p) => p.points), 10);

  const toCoords = (points: number[]) =>
    points.map((val, i) => ({
      x: padX + (i / (points.length - 1)) * plotW,
      y: padY + plotH - (val / maxY) * plotH,
      val,
    }));

  const buildSmoothPath = (coords: { x: number; y: number }[]) => {
    if (coords.length === 0) return "";
    return coords.reduce((path, pt, idx, arr) => {
      if (idx === 0) return `M ${pt.x} ${pt.y}`;
      const prev = arr[idx - 1];
      const cx1 = prev.x + (pt.x - prev.x) * 0.45;
      const cx2 = prev.x + (pt.x - prev.x) * 0.55;
      return `${path} C ${cx1} ${prev.y}, ${cx2} ${pt.y}, ${pt.x} ${pt.y}`;
    }, "");
  };

  const uAngleDeg = (Math.atan2(ISO_UY, ISO_UX) * 180) / Math.PI;
  const vAngleDeg = (Math.atan2(ISO_VY, ISO_VX) * 180) / Math.PI;

  const isoBars = stageItems.map((item, idx) => {
    const slot = LANE_SLOTS[idx % LANE_SLOTS.length];
    const pct = Math.min(Math.max(Number(item.percentage), 0), 100);
    // Exact 0%-100% scale: 0% rests as a crisp 12px 3D plinth, 100% reaches ISO_Z_MAX (220px)
    const barH = pct === 0 ? 12 : Math.max(14, (pct / 100) * ISO_Z_MAX);
    return {
      ...item,
      u: slot.u,
      v: slot.v,
      pct,
      barH,
      index: idx,
    };
  });

  const activeDetail =
    isoBars.find((b) => b.contestant_id === hoveredId) ??
    [...isoBars].sort((a, b) => a.rank - b.rank)[0] ??
    null;

  return (
    <section
      id="results"
      className="relative overflow-hidden border-t border-white/[0.07] bg-[#0a0a0c] px-4 py-16 pb-24 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.22em] text-[#E50914]">
              <BarChart3 className="h-3.5 w-3.5" />
              Live Analytics &amp; Standings
            </div>
            <h2 className="font-display text-4xl tracking-wider text-white sm:text-5xl">
              VOTING <span className="text-gold-metallic">RESULTS</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {lastUpdated && (
              <span className="font-mono text-[11px] text-zinc-400">
                Updated{" "}
                {lastUpdated.toLocaleTimeString(undefined, {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#151518] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-200 transition hover:border-[#D4AF37]/60 hover:text-[#F3E5AB] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-[#D4AF37]" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>

        {/* Hidden Results State */}
        {!loading && !resultsPublic && !isAdmin ? (
          <div className="shade-card rounded-3xl border border-white/10 px-6 py-16 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10">
              <EyeOff className="h-7 w-7 text-[#D4AF37]" />
            </div>
            <h3 className="font-display text-3xl tracking-wider text-white">
              RESULTS ARE CURRENTLY HIDDEN
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              Public vote percentages have been temporarily sealed by the poll
              administrator to keep the suspense alive. Cast your vote above!
            </p>
          </div>
        ) : loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-3xl border border-white/10 bg-[#151518]"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-6 sm:space-y-8">
            {!resultsPublic && isAdmin && (
              <div className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                <EyeOff className="h-4 w-4 shrink-0" />
                Public results are currently disabled for visitors. You are
                seeing this preview as Admin.
              </div>
            )}

            {/* Top Analytics Grid: Vote Share Ring + Win Prediction Trajectory */}
            {results.length > 0 && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Donut Share Breakdown */}
                <div className="shade-card rounded-3xl border border-white/10 p-5 sm:p-6 lg:col-span-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-[#D4AF37]" />
                      <h3 className="font-display text-xl tracking-wider text-white sm:text-2xl">
                        VOTE SHARE RING
                      </h3>
                    </div>
                    <span className="rounded-full border border-white/10 bg-black/40 px-3 py-1 font-mono text-[11px] font-bold text-[#F3E5AB]">
                      <AnimatedNumber value={totalVotes} /> Votes
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-6">
                    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center sm:h-40 sm:w-40">
                      <svg
                        viewBox="0 0 140 140"
                        className="h-full w-full -rotate-90"
                      >
                        <circle
                          cx="70"
                          cy="70"
                          r={radius}
                          fill="none"
                          stroke="rgba(255,255,255,0.06)"
                          strokeWidth="16"
                        />
                        {predictions.map((item) => {
                          const fraction =
                            totalVotes > 0 ? item.vote_count / totalVotes : 0;
                          const segLen = fraction * circumference;
                          const dashOffset = -cumulativeFraction * circumference;
                          cumulativeFraction += fraction;

                          if (segLen <= 0) return null;

                          return (
                            <motion.circle
                              key={item.contestant_id}
                              cx="70"
                              cy="70"
                              r={radius}
                              fill="none"
                              stroke={item.color}
                              strokeWidth={
                                hoveredId === item.contestant_id ? 19 : 16
                              }
                              strokeLinecap="round"
                              strokeDasharray={`${segLen} ${circumference}`}
                              strokeDashoffset={dashOffset}
                              initial={{ pathLength: 0, opacity: 0 }}
                              whileInView={{ pathLength: 1, opacity: 1 }}
                              viewport={{ once: true }}
                              transition={{ duration: 0.85, ease: "easeOut" }}
                              onMouseEnter={() => setHoveredId(item.contestant_id)}
                              onMouseLeave={() => setHoveredId(null)}
                              className="cursor-pointer transition-all"
                            />
                          );
                        })}
                      </svg>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                          Total
                        </span>
                        <span className="font-mono text-xl font-extrabold text-white">
                          <AnimatedNumber value={totalVotes} />
                        </span>
                      </div>
                    </div>

                    <div className="w-full space-y-2">
                      {predictions.map((item) => (
                        <div
                          key={item.contestant_id}
                          onMouseEnter={() => setHoveredId(item.contestant_id)}
                          onMouseLeave={() => setHoveredId(null)}
                          className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition ${
                            hoveredId === item.contestant_id
                              ? "bg-white/10"
                              : "hover:bg-white/[0.04]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate font-semibold text-zinc-200">
                              {item.name}
                            </span>
                          </div>
                          <span className="ml-2 font-mono font-bold tabular-nums text-[#F3E5AB]">
                            <AnimatedNumber
                              value={Number(item.percentage)}
                              decimals={1}
                              suffix="%"
                            />
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Win Prediction & Momentum Trajectory Graph */}
                <div className="shade-card rounded-3xl border border-white/10 p-5 sm:p-6 lg:col-span-7">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-[#E50914]" />
                      <h3 className="font-display text-xl tracking-wider text-white sm:text-2xl">
                        WIN PREDICTION TRAJECTORY
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      Live Momentum Model
                    </span>
                  </div>

                  <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0b0b0e] p-2.5 sm:p-3">
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="h-44 w-full overflow-visible sm:h-52"
                      role="img"
                      aria-label="Live Win Prediction Graph"
                    >
                      <defs>
                        {predictions.map((p) => (
                          <linearGradient
                            key={`grad-${p.contestant_id}`}
                            id={`grad-${p.contestant_id}`}
                            x1="0"
                            y1="0"
                            x2="1"
                            y2="0"
                          >
                            <stop offset="0%" stopColor={p.color} stopOpacity="0.45" />
                            <stop offset="100%" stopColor={p.color} stopOpacity="1" />
                          </linearGradient>
                        ))}
                      </defs>

                      {[0, 0.5, 1].map((ratio, idx) => {
                        const y = padY + plotH * (1 - ratio);
                        const labelVal = Math.round(maxY * ratio);
                        return (
                          <g key={idx}>
                            <line
                              x1={padX}
                              y1={y}
                              x2={chartW - padX}
                              y2={y}
                              stroke="rgba(255,255,255,0.06)"
                              strokeDasharray="4 6"
                            />
                            <text
                              x={padX - 8}
                              y={y + 4}
                              textAnchor="end"
                              fill="#71717a"
                              fontSize="10"
                              fontFamily="monospace"
                            >
                              {labelVal}%
                            </text>
                          </g>
                        );
                      })}

                      {["Baseline", "Early Trend", "Live Share", "Win Odds"].map(
                        (label, i) => (
                          <text
                            key={label}
                            x={padX + (i / 3) * plotW}
                            y={chartH - 4}
                            textAnchor="middle"
                            fill="#9ca3af"
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            {label}
                          </text>
                        )
                      )}

                      {predictions.map((item) => {
                        const coords = toCoords(item.points);
                        const d = buildSmoothPath(coords);
                        const isHighlighted =
                          hoveredId === null || hoveredId === item.contestant_id;
                        const lastPt = coords[coords.length - 1];

                        return (
                          <g
                            key={item.contestant_id}
                            onMouseEnter={() => setHoveredId(item.contestant_id)}
                            onMouseLeave={() => setHoveredId(null)}
                            className="cursor-pointer"
                          >
                            <motion.path
                              d={d}
                              fill="none"
                              stroke={`url(#grad-${item.contestant_id})`}
                              strokeWidth={
                                hoveredId === item.contestant_id ? 4 : 2.5
                              }
                              strokeLinecap="round"
                              initial={{ pathLength: 0, opacity: 0 }}
                              whileInView={{
                                pathLength: 1,
                                opacity: isHighlighted ? 1 : 0.2,
                              }}
                              viewport={{ once: true }}
                              transition={{ duration: 1.0, ease: "easeInOut" }}
                            />
                            <motion.circle
                              cx={lastPt.x}
                              cy={lastPt.y}
                              r={hoveredId === item.contestant_id ? 6 : 4.5}
                              fill={item.color}
                              stroke="#080808"
                              strokeWidth="2"
                              initial={{ scale: 0 }}
                              whileInView={{ scale: 1 }}
                              viewport={{ once: true }}
                              transition={{ delay: 0.75 }}
                            />
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {predictions.map((item) => (
                      <button
                        key={item.contestant_id}
                        type="button"
                        onMouseEnter={() => setHoveredId(item.contestant_id)}
                        onMouseLeave={() => setHoveredId(null)}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                          hoveredId === item.contestant_id
                            ? "border-white/30 bg-white/10"
                            : "border-white/10 bg-[#121216]"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-semibold text-zinc-200">
                          {item.name.split(" ")[0]}
                        </span>
                        <span className="font-mono font-bold text-[#F3E5AB]">
                          {item.winProbability.toFixed(1)}%
                        </span>
                      </button>
                    ))}
                  </div>

                  <p className="mt-2.5 text-[11px] text-zinc-500">
                    Win odds are dynamically computed from live database vote
                    shares and update automatically as votes arrive.
                  </p>
                </div>
              </div>
            )}

            {/* Detailed Animated 3D Isometric Bar Chart (responsive across mobile & desktop) */}
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#13151d] via-[#0b0c11] to-[#060608] px-2.5 py-4 shadow-2xl sm:p-8">
              {/* Top Interactive Spotlight Bar (no headline) */}
              <div className="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-3">
                {activeDetail ? (
                  <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-white/10 bg-black/45 px-3.5 py-2 backdrop-blur-md">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: activeDetail.color }}
                    />
                    <span className="font-mono text-xs font-bold text-white">
                      #{String(activeDetail.contestant_number).padStart(2, "0")}{" "}
                      {activeDetail.name}
                    </span>
                    <span className="hidden h-3 w-px bg-white/15 sm:inline-block" />
                    <span
                      className="font-mono text-xs font-extrabold"
                      style={{ color: activeDetail.color }}
                    >
                      {activeDetail.pct.toFixed(1)}%
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      ({activeDetail.vote_count.toLocaleString()}{" "}
                      {activeDetail.vote_count === 1 ? "vote" : "votes"} • Win{" "}
                      {activeDetail.winProbability.toFixed(1)}%)
                    </span>
                  </div>
                ) : (
                  <div />
                )}

                <span className="rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-1.5 font-mono text-xs font-bold text-[#F3E5AB]">
                  <AnimatedNumber value={totalVotes} /> Total Votes
                </span>
              </div>

              {results.length === 0 ? (
                <p className="py-12 text-center text-sm text-zinc-400">
                  No active contestants found.
                </p>
              ) : (
                <div className="relative z-10">
                  <div className="-mx-1 w-[calc(100%+0.5rem)] overflow-hidden sm:mx-0 sm:w-full">
                    <svg
                      viewBox="54 -78 732 568"
                      className="h-auto w-full"
                      role="img"
                      aria-label="Live Voting Distribution Chart"
                    >
                      <defs>
                        <linearGradient
                          id="iso-wall-bg"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="rgba(56,189,248,0.12)" />
                          <stop offset="100%" stopColor="rgba(15,23,42,0.24)" />
                        </linearGradient>

                        <linearGradient
                          id="iso-floor-bg"
                          x1="0"
                          y1="0"
                          x2="1"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#181c28" />
                          <stop offset="100%" stopColor="#0f121a" />
                        </linearGradient>
                      </defs>

                      {/* Back Vertical Wall + Alternating Translucent Stripes */}
                      <polygon
                        points={pts([
                          iso(0, 0, 0),
                          iso(1, 0, 0),
                          iso(1, 0, ISO_Z_MAX),
                          iso(0, 0, ISO_Z_MAX),
                        ])}
                        fill="url(#iso-wall-bg)"
                        stroke="rgba(148,163,184,0.2)"
                        strokeWidth="1"
                      />

                      {[0, 0.2, 0.4, 0.6, 0.8].map((uStart, idx) =>
                        idx % 2 === 0 ? (
                          <polygon
                            key={`stripe-${uStart}`}
                            points={pts([
                              iso(uStart, 0, 0),
                              iso(uStart + 0.2, 0, 0),
                              iso(uStart + 0.2, 0, ISO_Z_MAX),
                              iso(uStart, 0, ISO_Z_MAX),
                            ])}
                            fill="rgba(255,255,255,0.035)"
                          />
                        ) : null
                      )}

                      {/* Right Vertical Wall (u = 1, v = 0..1) completing the 3D corner */}
                      <polygon
                        points={pts([
                          iso(1, 0, 0),
                          iso(1, 1, 0),
                          iso(1, 1, ISO_Z_MAX),
                          iso(1, 0, ISO_Z_MAX),
                        ])}
                        fill="url(#iso-wall-bg)"
                        fillOpacity="0.82"
                        stroke="rgba(148,163,184,0.2)"
                        strokeWidth="1"
                      />

                      {[0, 0.2, 0.4, 0.6, 0.8].map((vStart, idx) =>
                        idx % 2 === 0 ? (
                          <polygon
                            key={`rstripe-${vStart}`}
                            points={pts([
                              iso(1, vStart, 0),
                              iso(1, vStart + 0.2, 0),
                              iso(1, vStart + 0.2, ISO_Z_MAX),
                              iso(1, vStart, ISO_Z_MAX),
                            ])}
                            fill="rgba(255,255,255,0.025)"
                          />
                        ) : null
                      )}

                      {/* Percentage Grid Lines (0% .. 100%) across BOTH 3D Walls */}
                      {[0, 20, 40, 60, 80, 100].map((pctTick) => {
                        const z = (pctTick / 100) * ISO_Z_MAX;
                        const [x1, y1] = iso(0, 0, z);
                        const [cx, cy] = iso(1, 0, z);
                        const [rx, ry] = iso(1, 1, z);
                        return (
                          <g key={`pct-${pctTick}`}>
                            <polyline
                              points={`${x1.toFixed(1)},${y1.toFixed(1)} ${cx.toFixed(1)},${cy.toFixed(1)} ${rx.toFixed(1)},${ry.toFixed(1)}`}
                              fill="none"
                              stroke="rgba(148,163,184,0.22)"
                              strokeWidth="1"
                            />
                            <line
                              x1={x1 - 6}
                              y1={y1}
                              x2={x1}
                              y2={y1}
                              stroke="rgba(203,213,225,0.55)"
                              strokeWidth="1.2"
                            />
                            <text
                              x={x1 - 11}
                              y={y1 + 4}
                              textAnchor="end"
                              fill="#94a3b8"
                              fontSize="12.5"
                              fontFamily="monospace"
                              fontWeight="700"
                            >
                              {pctTick}%
                            </text>
                            <line
                              x1={rx}
                              y1={ry}
                              x2={rx + 6}
                              y2={ry}
                              stroke="rgba(203,213,225,0.55)"
                              strokeWidth="1.2"
                            />
                            <text
                              x={rx + 11}
                              y={ry + 4}
                              textAnchor="start"
                              fill="#94a3b8"
                              fontSize="12.5"
                              fontFamily="monospace"
                              fontWeight="700"
                            >
                              {pctTick}%
                            </text>
                          </g>
                        );
                      })}

                      {/* Isometric Base Platform Slab */}
                      <polygon
                        points={pts([
                          iso(0, 0, 0),
                          iso(1, 0, 0),
                          iso(1, 1, 0),
                          iso(0, 1, 0),
                        ])}
                        fill="url(#iso-floor-bg)"
                        stroke="rgba(148,163,184,0.28)"
                        strokeWidth="1"
                      />
                      <polygon
                        points={pts([
                          iso(0, 0, 0),
                          iso(0, 1, 0),
                          iso(0, 1, -12),
                          iso(0, 0, -12),
                        ])}
                        fill="#090b10"
                      />
                      <polygon
                        points={pts([
                          iso(0, 1, 0),
                          iso(1, 1, 0),
                          iso(1, 1, -12),
                          iso(0, 1, -12),
                        ])}
                        fill="#131824"
                      />

                      {/* Animated Isometric 3D Bars & Runway Strips */}
                      {isoBars.map((bar) => (
                        <AnimatedIsoBar
                          key={bar.contestant_id}
                          bar={bar}
                          isHovered={hoveredId === bar.contestant_id}
                          isDimmed={
                            hoveredId !== null && hoveredId !== bar.contestant_id
                          }
                          uAngleDeg={uAngleDeg}
                          onHover={setHoveredId}
                        />
                      ))}

                      {/* Front-Right Sequential Scale Ticks (01..05) */}
                      {(() => {
                        const [fx1, fy1] = iso(0.1, 1.07, 0);
                        const [fx2, fy2] = iso(0.98, 1.07, 0);
                        return (
                          <g>
                            <line
                              x1={fx1}
                              y1={fy1}
                              x2={fx2}
                              y2={fy2}
                              stroke="rgba(148,163,184,0.45)"
                              strokeWidth="1.2"
                            />
                            {isoBars.map((bar) => {
                              const [tx, ty] = iso(bar.u, 1.07, 0);
                              const [tickTopX, tickTopY] = iso(bar.u, 1.01, 0);
                              return (
                                <g key={`tick-${bar.contestant_id}`}>
                                  <line
                                    x1={tickTopX}
                                    y1={tickTopY}
                                    x2={tx}
                                    y2={ty + 4}
                                    stroke="rgba(148,163,184,0.45)"
                                    strokeWidth="1.2"
                                  />
                                  <text
                                    x={tx}
                                    y={ty + 19}
                                    textAnchor="middle"
                                    fill="#94a3b8"
                                    fontSize="12.5"
                                    fontFamily="monospace"
                                    fontWeight="700"
                                  >
                                    {String(bar.contestant_number).padStart(
                                      2,
                                      "0"
                                    )}
                                  </text>
                                </g>
                              );
                            })}
                          </g>
                        );
                      })()}

                      {/* Axis Label along Front-Left Edge */}
                      {(() => {
                        const [ax, ay] = iso(-0.04, 0.5, -18);
                        return (
                          <text
                            x={ax}
                            y={ay}
                            textAnchor="middle"
                            fill="#64748b"
                            fontSize="11.5"
                            fontFamily="monospace"
                            fontWeight="700"
                            transform={`rotate(${vAngleDeg}, ${ax}, ${ay})`}
                          >
                            FINALISTS
                          </text>
                        );
                      })()}
                    </svg>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
