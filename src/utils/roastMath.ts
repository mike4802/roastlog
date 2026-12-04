import type { TempUnit } from '../telemetry/types';
import type { RoastMilestones, TelemetryPoint } from '../types/roast';

export function convertTemp(value: number, from: TempUnit, to: TempUnit): number {
  if (from === to) return value;
  return from === 'C' ? (value * 9) / 5 + 32 : ((value - 32) * 5) / 9;
}

export function formatTemp(value: number | null | undefined, unit: TempUnit): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '---';
  return `${value.toFixed(1)}°${unit}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds) || seconds < 0) {
    return '00:00';
  }
  const s = Math.floor(seconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Recompute RoR across a telemetry series using a sliding delta window (15s/20s/30s)
 * and optional Exponential Moving Average (EMA) smoothing.
 */
export function recomputeRoRSeries(
  points: TelemetryPoint[],
  windowSeconds: number,
  useEma: boolean
): TelemetryPoint[] {
  const alpha = 0.25;
  let prevEma: number | null = null;

  return points.map((pt, idx) => {
    const targetTime = pt.t - windowSeconds;
    if (targetTime < points[0]?.t) {
      return { ...pt, ror: null };
    }

    // Find closest point at or just before targetTime
    let refIdx = idx - 1;
    while (refIdx > 0 && points[refIdx].t > targetTime) {
      refIdx--;
    }
    const ref = points[refIdx];
    const dt = pt.t - ref.t;
    if (dt <= 0) {
      return { ...pt, ror: null };
    }

    const rawRoR = ((pt.bt - ref.bt) * 60) / dt;
    let ror = rawRoR;
    if (useEma) {
      prevEma = prevEma === null ? rawRoR : alpha * rawRoR + (1 - alpha) * prevEma;
      ror = prevEma;
    }

    return { ...pt, ror: Number(ror.toFixed(2)) };
  });
}

export interface PhaseMetrics {
  totalSec: number;
  dryingSec: number | null;
  dryingPct: number | null;
  maillardSec: number | null;
  maillardPct: number | null;
  developmentSec: number | null;
  dtrPct: number | null;
}

export function computePhaseMetrics(
  milestones: RoastMilestones,
  currentElapsedSec: number
): PhaseMetrics {
  const chargeT = milestones.charge?.t ?? 0;
  const endT = milestones.drop?.t ?? currentElapsedSec;
  const totalSec = Math.max(0, endT - chargeT);

  const dryT = milestones.dryEnd?.t ?? null;
  const fcT = milestones.firstCrack?.t ?? null;

  const dryingSec = dryT !== null ? Math.max(0, dryT - chargeT) : null;
  const maillardSec =
    dryT !== null && fcT !== null ? Math.max(0, fcT - dryT) : null;
  const developmentSec = fcT !== null ? Math.max(0, endT - fcT) : null;

  const pct = (part: number | null) =>
    part !== null && totalSec > 0 ? Number(((part / totalSec) * 100).toFixed(1)) : null;

  return {
    totalSec,
    dryingSec,
    dryingPct: pct(dryingSec),
    maillardSec,
    maillardPct: pct(maillardSec),
    developmentSec,
    dtrPct: pct(developmentSec),
  };
}
