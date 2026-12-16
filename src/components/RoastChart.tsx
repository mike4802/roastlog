import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import type { TempUnit } from '../telemetry/types';
import type { RoastMilestones, TelemetryPoint } from '../types/roast';
import { formatDuration } from '../utils/roastMath';

interface RoastChartProps {
  telemetry: TelemetryPoint[];
  ghostTelemetry?: TelemetryPoint[];
  milestones: RoastMilestones;
  ghostMilestones?: RoastMilestones;
  unit: TempUnit;
  theme: 'tokyo-night' | 'tokyo-day';
  showET?: boolean;
}

function getCssVar(name: string, fallback: string): string {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

export function RoastChart({
  telemetry,
  ghostTelemetry,
  milestones,
  ghostMilestones,
  unit,
  theme,
  showET = true,
}: RoastChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const milestonesRef = useRef<RoastMilestones>(milestones);
  milestonesRef.current = milestones;
  const ghostMilestonesRef = useRef<RoastMilestones | undefined>(ghostMilestones);
  ghostMilestonesRef.current = ghostMilestones;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const textMuted = getCssVar('--text-muted', '#565f89');
    const textPrimary = getCssVar('--text-primary', '#c0caf5');
    const borderColor = getCssVar('--border-color', '#414868');
    const btColor = getCssVar('--bt-color', '#ff9e64');
    const rorColor = getCssVar('--ror-color', '#7aa2f7');
    const etColor = getCssVar('--et-color', '#f7768e');
    const ghostColor = getCssVar('--ghost-color', 'rgba(219, 109, 40, 0.55)');
    const ghostRorColor = getCssVar('--ghost-ror-color', 'rgba(122, 162, 247, 0.35)');
    const accentGreen = getCssVar('--accent-green', '#9ece6a');
    const accentRed = getCssVar('--accent-red', '#f7768e');
    const accentYellow = getCssVar('--accent-yellow', '#e0af68');
    const accentCyan = getCssVar('--accent-cyan', '#7dcfff');

    const gridColor =
      theme === 'tokyo-night' ? 'rgba(65, 72, 104, 0.35)' : 'rgba(148, 163, 184, 0.35)';

    const milestonePlugin: uPlot.Plugin = {
      hooks: {
        draw: [
          (u) => {
            const ctx = u.ctx;
            const dpr = window.devicePixelRatio || 1;
            const fontPx = Math.round(11 * dpr);
            const rowHeight = Math.round(15 * dpr);
            const padX = Math.round(5 * dpr);
            const padY = Math.round(6 * dpr);

            const buildItems = (m: RoastMilestones | undefined, isGhost: boolean) => {
              if (!m) return [];
              const prefix = isGhost ? 'G:' : '';
              const suffix = (t: number) => (isGhost ? ` ${formatDuration(t)}` : '');
              const list: { label: string; t: number; color: string }[] = [];
              if (m.charge) list.push({ label: `${prefix}CHARGE${suffix(m.charge.t)}`, t: m.charge.t, color: accentGreen });
              if (m.turningPoint) list.push({ label: `${prefix}TP${suffix(m.turningPoint.t)}`, t: m.turningPoint.t, color: accentCyan });
              if (m.dryEnd) list.push({ label: `${prefix}DRY${suffix(m.dryEnd.t)}`, t: m.dryEnd.t, color: accentYellow });
              if (m.firstCrack) list.push({ label: `${prefix}FC${suffix(m.firstCrack.t)}`, t: m.firstCrack.t, color: btColor });
              if (m.secondCrack) list.push({ label: `${prefix}SC${suffix(m.secondCrack.t)}`, t: m.secondCrack.t, color: accentRed });
              if (m.drop) list.push({ label: `${prefix}DROP${suffix(m.drop.t)}`, t: m.drop.t, color: accentRed });
              return list;
            };

            const drawSet = (
              items: { label: string; t: number; color: string }[],
              isGhost: boolean
            ) => {
              if (items.length === 0) return;
              ctx.save();
              ctx.font = `${isGhost ? 600 : 700} ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
              ctx.textBaseline = isGhost ? 'bottom' : 'top';
              if (isGhost) ctx.globalAlpha = theme === 'tokyo-day' ? 0.82 : 0.72;

              const rowRightEdges: number[] = [];

              for (const item of items) {
                const x = u.valToPos(item.t, 'x', true);
                if (x < u.bbox.left || x > u.bbox.left + u.bbox.width) continue;

                ctx.strokeStyle = item.color;
                ctx.lineWidth = Math.max(1, Math.round((isGhost ? 1 : 1.5) * dpr));
                ctx.setLineDash(
                  isGhost
                    ? [Math.round(2 * dpr), Math.round(4 * dpr)]
                    : [Math.round(4 * dpr), Math.round(4 * dpr)]
                );
                ctx.beginPath();
                ctx.moveTo(x, u.bbox.top);
                ctx.lineTo(x, u.bbox.top + u.bbox.height);
                ctx.stroke();

                ctx.setLineDash([]);
                ctx.fillStyle = item.color;
                const textW = ctx.measureText(item.label).width;
                const labelX = Math.min(
                  x + padX,
                  u.bbox.left + u.bbox.width - textW - padX
                );

                let row = 0;
                while (
                  row < rowRightEdges.length &&
                  labelX < rowRightEdges[row] + padX
                ) {
                  row++;
                }
                rowRightEdges[row] = labelX + textW;

                const labelY = isGhost
                  ? u.bbox.top + u.bbox.height - padY - row * rowHeight
                  : u.bbox.top + padY + row * rowHeight;
                ctx.fillText(item.label, labelX, labelY);
              }
              ctx.restore();
            };

            drawSet(buildItems(ghostMilestonesRef.current, true), true);
            drawSet(buildItems(milestonesRef.current, false), false);
          },
        ],
      },
    };

    const initW = Math.max(300, container.clientWidth || 800);
    const initH = Math.max(140, (container.clientHeight || 320) - 52);

    const opts: uPlot.Options = {
      width: initW,
      height: initH,
      padding: [16, 12, 8, 8],
      cursor: {
        drag: { x: false, y: false },
      },
      scales: {
        x: {
          time: false,
          auto: true,
        },
        bt: {
          auto: true,
        },
        ror: {
          auto: true,
        },
        dtr: {
          range: (_u, _min, max) => [0, Math.max(30, Math.ceil((max || 0) / 5) * 5)],
        },
      },
      axes: [
        {
          stroke: textMuted,
          grid: { stroke: gridColor, width: 1 },
          ticks: { stroke: borderColor, width: 1 },
          values: (_u, splits) => splits.map((v) => formatDuration(v)),
        },
        {
          scale: 'bt',
          label: `Temp (°${unit})`,
          stroke: btColor,
          grid: { stroke: gridColor, width: 1 },
          ticks: { stroke: borderColor, width: 1 },
          size: 56,
        },
        {
          scale: 'ror',
          side: 1,
          label: `RoR (°${unit}/min)`,
          stroke: rorColor,
          grid: { show: false },
          ticks: { stroke: borderColor, width: 1 },
          size: 56,
        },
        {
          scale: 'dtr',
          side: 1,
          label: 'Dev %',
          stroke: accentGreen,
          grid: { show: false },
          ticks: { stroke: borderColor, width: 1 },
          values: (_u, splits) => splits.map((v) => `${v}%`),
          size: 52,
        },
      ],
      series: [
        {
          label: 'Time',
          value: (_u, v) => formatDuration(v),
        },
        {
          label: 'BT',
          scale: 'bt',
          stroke: btColor,
          width: 2.5,
          value: (_u, v) => (v == null ? '--' : `${v.toFixed(1)}°${unit}`),
        },
        {
          label: 'RoR',
          scale: 'ror',
          stroke: rorColor,
          width: 2,
          value: (_u, v) => (v == null ? '--' : `${v.toFixed(1)}°/m`),
        },
        {
          label: 'ET',
          scale: 'bt',
          stroke: etColor,
          width: 2,
          show: showET,
          value: (_u, v) => (v == null ? '--' : `${v.toFixed(1)}°${unit}`),
        },
        {
          label: 'Ghost BT',
          scale: 'bt',
          stroke: ghostColor,
          width: 2,
          dash: [2, 4],
          show: Boolean(ghostTelemetry && ghostTelemetry.length > 0),
          value: (_u, v) => (v == null ? '--' : `${v.toFixed(1)}°${unit}`),
        },
        {
          label: 'Ghost RoR',
          scale: 'ror',
          stroke: ghostRorColor,
          width: 1.75,
          dash: [3, 4],
          show: Boolean(ghostTelemetry && ghostTelemetry.length > 0),
          value: (_u, v) => (v == null ? '--' : `${v.toFixed(1)}°/m`),
        },
        {
          label: 'Dev %',
          scale: 'dtr',
          stroke: accentGreen,
          width: 2,
          value: (_u, v) => (v == null ? '--' : `${v.toFixed(1)}%`),
        },
        {
          label: 'Ghost Dev %',
          scale: 'dtr',
          stroke: accentGreen,
          width: 1.5,
          dash: [2, 4],
          show: Boolean(
            ghostTelemetry &&
              ghostTelemetry.length > 0 &&
              ghostMilestones?.firstCrack
          ),
          value: (_u, v) => (v == null ? '--' : `${v.toFixed(1)}%`),
        },
      ],
      plugins: [milestonePlugin],
    };

    // Unused variable check guard for textPrimary
    void textPrimary;

    const plot = new uPlot(opts, [[], [], [], [], [], [], [], []], container);
    plotRef.current = plot;

    let lastW = initW;
    let lastH = initH;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextW = Math.max(300, Math.floor(entry.contentRect.width));
        const nextH = Math.max(140, Math.floor(entry.contentRect.height) - 52);
        if (Math.abs(nextW - lastW) > 1 || Math.abs(nextH - lastH) > 1) {
          lastW = nextW;
          lastH = nextH;
          requestAnimationFrame(() => {
            plotRef.current?.setSize({ width: nextW, height: nextH });
          });
        }
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [
    theme,
    unit,
    showET,
    Boolean(ghostTelemetry && ghostTelemetry.length > 0),
    Boolean(ghostMilestones?.firstCrack),
  ]);

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;

    // Merge live telemetry and optional ghost telemetry along integer seconds
    const maxLen = Math.max(telemetry.length, ghostTelemetry?.length ?? 0);
    if (maxLen === 0) {
      plot.setData([[], [], [], [], [], [], [], []]);
      return;
    }

    const xs: number[] = [];
    const bts: (number | null)[] = [];
    const rors: (number | null)[] = [];
    const ets: (number | null)[] = [];
    const ghostBts: (number | null)[] = [];
    const ghostRors: (number | null)[] = [];
    const dtrs: (number | null)[] = [];
    const ghostDtrs: (number | null)[] = [];

    const liveChargeT = milestones.charge?.t ?? 0;
    const liveFcT = milestones.firstCrack?.t ?? null;
    const liveDropT = milestones.drop?.t ?? null;

    const ghostChargeT = ghostMilestones?.charge?.t ?? 0;
    const ghostFcT = ghostMilestones?.firstCrack?.t ?? null;
    const ghostDropT = ghostMilestones?.drop?.t ?? null;

    const calcDtr = (t: number, chargeT: number, fcT: number | null, dropT: number | null) => {
      if (fcT === null || t < fcT || t <= chargeT) return null;
      if (dropT !== null && t > dropT) return null;
      return Number((((t - fcT) / (t - chargeT)) * 100).toFixed(1));
    };

    for (let i = 0; i < maxLen; i++) {
      const live = telemetry[i];
      const ghost = ghostTelemetry?.[i];
      const t = live?.t ?? ghost?.t ?? i;
      xs.push(t);
      bts.push(live ? live.bt : null);
      rors.push(live ? live.ror : null);
      ets.push(live?.et ?? null);
      ghostBts.push(ghost ? ghost.bt : null);
      ghostRors.push(ghost ? ghost.ror : null);
      dtrs.push(live ? calcDtr(live.t, liveChargeT, liveFcT, liveDropT) : null);
      ghostDtrs.push(ghost ? calcDtr(ghost.t, ghostChargeT, ghostFcT, ghostDropT) : null);
    }

    plot.setData([xs, bts, rors, ets, ghostBts, ghostRors, dtrs, ghostDtrs]);
  }, [telemetry, ghostTelemetry, milestones, ghostMilestones, theme, unit, showET]);

  return (
    <div className="relative w-full flex-1 min-h-0 overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />
      {telemetry.length === 0 && (!ghostTelemetry || ghostTelemetry.length === 0) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <p className="text-sm font-medium" style={{ color: 'var(--text-subtle)' }}>
            Select a telemetry source and click <strong style={{ color: 'var(--text-primary)' }}>Connect</strong> to start streaming 1 Hz roast data.
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Tip: Use <span className="font-mono-tabular">Artisan .alog Simulator</span> at 10x speed to preview your Ethiopian Guji roasts right away.
          </p>
        </div>
      )}
    </div>
  );
}
