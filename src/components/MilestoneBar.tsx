import type { TempUnit } from '../telemetry/types';
import type { MilestoneKey, RoastMilestones } from '../types/roast';
import { formatDuration, formatTemp, type PhaseMetrics } from '../utils/roastMath';

interface MilestoneBarProps {
  milestones: RoastMilestones;
  phaseMetrics: PhaseMetrics;
  unit: TempUnit;
  onStamp: (key: MilestoneKey) => void;
  disabled: boolean;
}

const BUTTONS: {
  key: MilestoneKey;
  label: string;
  shortcut: string;
  accent: string;
}[] = [
  { key: 'charge', label: 'Charge', shortcut: '1 / C', accent: 'var(--accent-green)' },
  { key: 'turningPoint', label: 'Turning Pt', shortcut: '2 / T', accent: 'var(--accent-cyan)' },
  { key: 'dryEnd', label: 'Dry End', shortcut: '3 / D', accent: 'var(--accent-yellow)' },
  { key: 'firstCrack', label: 'First Crack', shortcut: '4 / F', accent: 'var(--bt-color)' },
  { key: 'secondCrack', label: 'Second Crack', shortcut: '5 / S', accent: 'var(--accent-red)' },
  { key: 'drop', label: 'Drop', shortcut: 'Space', accent: 'var(--accent-red)' },
];

export function MilestoneBar({
  milestones,
  phaseMetrics,
  unit,
  onStamp,
  disabled,
}: MilestoneBarProps) {
  return (
    <div
      className="rounded-lg p-2 border flex flex-col gap-1.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-color)',
      }}
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
        {BUTTONS.map((btn) => {
          const stamped = milestones[btn.key];
          return (
            <button
              key={btn.key}
              type="button"
              onClick={() => onStamp(btn.key)}
              disabled={disabled}
              className="flex flex-col items-start justify-between px-2.5 py-1.5 rounded-md border text-left transition-all cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: stamped ? 'var(--bg-elevated)' : 'var(--bg-primary)',
                borderColor: stamped ? btn.accent : 'var(--border-color)',
              }}
            >
              <div className="w-full flex items-center justify-between gap-1">
                <span className="text-xs font-semibold" style={{ color: stamped ? btn.accent : 'var(--text-primary)' }}>
                  {btn.label}
                </span>
                <kbd
                  className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-muted)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  {btn.shortcut}
                </kbd>
              </div>
              <div className="text-[11px] font-mono-tabular mt-0.5" style={{ color: 'var(--text-subtle)' }}>
                {stamped
                  ? `${formatDuration(stamped.t)} @ ${formatTemp(stamped.bt, unit)}`
                  : 'Tap to stamp'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Phase Breakdown Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pt-1.5 border-t text-xs font-mono-tabular"
        style={{ borderColor: 'var(--border-color)', color: 'var(--text-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Drying:{' '}
            <strong style={{ color: 'var(--accent-yellow)' }}>
              {phaseMetrics.dryingSec !== null
                ? `${formatDuration(phaseMetrics.dryingSec)} (${phaseMetrics.dryingPct ?? 0}%)`
                : '--'}
            </strong>
          </span>
          <span>
            Maillard:{' '}
            <strong style={{ color: 'var(--bt-color)' }}>
              {phaseMetrics.maillardSec !== null
                ? `${formatDuration(phaseMetrics.maillardSec)} (${phaseMetrics.maillardPct ?? 0}%)`
                : '--'}
            </strong>
          </span>
          <span>
            Development:{' '}
            <strong style={{ color: 'var(--accent-green)' }}>
              {phaseMetrics.developmentSec !== null
                ? `${formatDuration(phaseMetrics.developmentSec)} (${phaseMetrics.dtrPct ?? 0}%)`
                : '--'}
            </strong>
          </span>
        </div>
        <span style={{ color: 'var(--text-muted)' }}>
          Hotkeys: [1-5] Milestones • [Space] Drop
        </span>
      </div>
    </div>
  );
}
