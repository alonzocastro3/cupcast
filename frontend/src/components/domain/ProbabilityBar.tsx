import type { ModelPrediction } from "@/lib/api";
import { formatPct } from "@/lib/utils";

interface ProbabilityBarProps {
  prediction: ModelPrediction;
  compact?: boolean;
}

export function ProbabilityBar({ prediction, compact = false }: ProbabilityBarProps) {
  const { home_team, away_team, home_win_probability, draw_probability, away_win_probability } =
    prediction;

  const homePct = home_win_probability * 100;
  const drawPct = draw_probability * 100;
  const awayPct = away_win_probability * 100;

  const segments = [
    { pct: homePct, color: "bg-emerald-500", label: "Home" },
    { pct: drawPct, color: "bg-amber-400", label: "Draw" },
    { pct: awayPct, color: "bg-violet-500", label: "Away" },
  ];

  return (
    <div className="space-y-2.5">
      {/* Team name headers (full mode only) */}
      {!compact && (
        <div className="flex justify-between text-xs text-gray-400">
          <span className="font-medium truncate max-w-[38%]">{home_team.name}</span>
          <span className="text-gray-500">Draw</span>
          <span className="font-medium truncate max-w-[38%] text-right">{away_team.name}</span>
        </div>
      )}

      {/* Segmented bar */}
      <div
        className={`flex w-full overflow-hidden rounded-full bg-gray-800/80 gap-px ${compact ? "h-3" : "h-4"}`}
        role="img"
        aria-label={`Home win ${formatPct(homePct)}, Draw ${formatPct(drawPct)}, Away win ${formatPct(awayPct)}`}
      >
        {segments.map(({ pct, color, label }) => (
          <div
            key={label}
            className={`${color} h-full transition-all first:rounded-l-full last:rounded-r-full`}
            style={{ width: `${pct}%` }}
          />
        ))}
      </div>

      {/* Percentage labels */}
      <div className="flex justify-between">
        <span className="text-xs font-semibold font-mono tabular-nums text-emerald-400">
          {formatPct(homePct)}
        </span>
        <span className="text-xs font-semibold font-mono tabular-nums text-amber-400">
          {formatPct(drawPct)}
        </span>
        <span className="text-xs font-semibold font-mono tabular-nums text-violet-400">
          {formatPct(awayPct)}
        </span>
      </div>
    </div>
  );
}
