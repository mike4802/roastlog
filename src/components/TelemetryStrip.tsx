import type { TelemetryStatus, TempUnit } from '../telemetry/types';
import { formatDuration, formatTemp } from '../utils/roastMath';

interface TelemetryStripProps {
  currentBT: number | null;
  currentET: number | null;
  currentRoR: number | null;
  elapsedSeconds: number;
  developmentSeconds: number | null;
  dtrPercent: number | null;
  unit: TempUnit;
  status: TelemetryStatus;
  isRecording: boolean;
  readingCount: number;
  lastReadingAt: string | null;
  sourceName: string;
  errorMessage: string | null;
}

export function TelemetryStrip({
  currentBT,
  currentET,
  currentRoR,
  elapsedSeconds,
  developmentSeconds,
  dtrPercent,
  unit,
  status,
  isRecording,
  readingCount,
  lastReadingAt,
  sourceName,
  errorMessage,
}: TelemetryStripProps) {
  const statusColor =
    status === 'connected'
      ? 'var(--accent-green)'
      : status === 'error'
        ? 'var(--accent-red)'
        : status === 'connecting'
          ? 'var(--accent-yellow)'
          : 'var(--text-muted)';

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {/* Current BT */}
      <div
        className="rounded-lg px-4 py-2.5 border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
      >
        <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
          Bean Temp (BT)
        </span>
        <div
          className="text-2xl sm:text-3xl font-bold font-mono-tabular mt-0.5"
          style={{ color: 'var(--bt-color)' }}
        >
          {formatTemp(currentBT, unit)}
        </div>
      </div>

      {/* Current ET */}
      <div
        className="rounded-lg px-4 py-2.5 border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
      >
        <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
          Exhaust Temp (ET)
        </span>
        <div
          className="text-2xl sm:text-3xl font-bold font-mono-tabular mt-0.5"
          style={{ color: 'var(--et-color)' }}
        >
          {formatTemp(currentET, unit)}
        </div>
      </div>

      {/* Current RoR */}
      <div
        className="rounded-lg px-4 py-2.5 border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
      >
        <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
          Rate of Rise (RoR)
        </span>
        <div
          className="text-2xl sm:text-3xl font-bold font-mono-tabular mt-0.5"
          style={{ color: 'var(--ror-color)' }}
        >
          {currentRoR !== null ? `${currentRoR.toFixed(1)}` : '---'}
          <span className="text-sm font-normal ml-1" style={{ color: 'var(--text-subtle)' }}>
            °{unit}/m
          </span>
        </div>
      </div>

      {/* Elapsed Timer */}
      <div
        className="rounded-lg px-4 py-2.5 border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
            Elapsed
          </span>
          {developmentSeconds !== null && (
            <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--accent-yellow)' }}>
              DT {formatDuration(developmentSeconds)}
            </span>
          )}
        </div>
        <div className="text-2xl sm:text-3xl font-bold font-mono-tabular mt-0.5">
          {formatDuration(elapsedSeconds)}
        </div>
      </div>

      {/* DTR % */}
      <div
        className="rounded-lg px-4 py-2.5 border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
      >
        <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
          Dev Time Ratio (DTR)
        </span>
        <div
          className="text-2xl sm:text-3xl font-bold font-mono-tabular mt-0.5"
          style={{ color: dtrPercent !== null ? 'var(--accent-green)' : 'var(--text-muted)' }}
        >
          {dtrPercent !== null ? `${dtrPercent.toFixed(1)}%` : '--.-%'}
        </div>
      </div>

      {/* Connection Status */}
      <div
        className="rounded-lg px-4 py-2.5 border flex flex-col justify-between"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
      >
        <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
          Hardware Link
        </span>
        <div className="mt-1">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: statusColor }}
            />
            <span className="text-xs font-semibold capitalize truncate">
              {status === 'connected'
                ? isRecording
                  ? 'Recording'
                  : 'Standby'
                : status}
            </span>
          </div>
          <div
            className="text-[11px] truncate mt-0.5"
            title={errorMessage ?? sourceName}
            style={{
              color:
                status === 'error' || errorMessage?.startsWith('Sensor error:')
                  ? 'var(--accent-red)'
                  : 'var(--text-subtle)',
            }}
          >
            {errorMessage ?? sourceName}
          </div>
          {status === 'connected' && (
            <div
              className="text-[10px] font-mono-tabular truncate mt-0.5"
              style={{ color: readingCount > 0 ? 'var(--accent-cyan)' : 'var(--accent-yellow)' }}
            >
              {readingCount > 0
                ? `RX #${readingCount}${lastReadingAt ? ` · ${lastReadingAt}` : ''}`
                : 'Waiting for data...'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
