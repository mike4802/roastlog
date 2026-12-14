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
  unit,
  theme,
  showET = true,
}: RoastChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const milestonesRef = useRef<RoastMilestones>(milestones);
  milestonesRef.current = milestones;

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
      theme === 'tokyo-night' ? 'rgba(65, 72, 104, 0.35)' : 'rgba(150, 153, 163, 0.35)';

    const milestonePlugin: uPlot.Plugin = {
      hooks: {
        draw: [
          (u) => {
            const ctx = u.ctx;
            const m = milestonesRef.current;
            const items: { label: string; t: number; color: string }[] = [];
            if (m.charge) items.push({ label: 'CHARGE', t: m.charge.t, color: accentGreen });
            if (m.turningPoint) items.push({ label: 'TP', t: m.turningPoint.t, color: accentCyan });
            if (m.dryEnd) items.push({ label: 'DRY', t: m.dryEnd.t, color: accentYellow });
            if (m.firstCrack) items.push({ label: 'FC', t: m.firstCrack.t, color: btColor });
            if (m.secondCrack) items.push({ label: 'SC', t: m.secondCrack.t, color: accentRed });
            if (m.drop) items.push({ label: 'DROP', t: m.drop.t, color: accentRed });

            if (items.length === 0) return;

            ctx.save();
            const dpr = window.devicePixelRatio || 1;
            const fontPx = Math.round(11 * dpr);
            const rowHeight = Math.round(15 * dpr);
            const padX = Math.round(5 * dpr);
            const padY = Math.round(6 * dpr);
            ctx.font = `700 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            ctx.textBaseline = 'top';

            const rowRightEdges: number[] = [];

            for (const item of items) {
              const x = u.valToPos(item.t, 'x', true);
              if (x < u.bbox.left || x > u.bbox.left + u.bbox.width) continue;

              ctx.strokeStyle = item.color;
              ctx.lineWidth = Math.max(1, Math.round(1.5 * dpr));
              ctx.setLineDash([Math.round(4 * dpr), Math.round(4 * dpr)]);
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

              ctx.fillText(item.label, labelX, u.bbox.top + padY + row * rowHeight);
            }
            ctx.restore();
          },
        ],
      },
    };

    const initW = Math.max(300, container.clientWidth || 800);
    const initH = Math.max(260, (container.clientHeight || 420) - 44);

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
      ],
      plugins: [milestonePlugin],
    };

    // Unused variable check guard for textPrimary
    void textPrimary;

    const plot = new uPlot(opts, [[], [], [], [], [], []], container);
    plotRef.current = plot;

    let lastW = initW;
    let lastH = initH;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextW = Math.max(300, Math.floor(entry.contentRect.width));
        const nextH = Math.max(260, Math.floor(entry.contentRect.height) - 44);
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
  }, [theme, unit, showET, Boolean(ghostTelemetry && ghostTelemetry.length > 0)]);

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;

    // Merge live telemetry and optional ghost telemetry along integer seconds
    const maxLen = Math.max(telemetry.length, ghostTelemetry?.length ?? 0);
    if (maxLen === 0) {
      plot.setData([[], [], [], [], [], []]);
      return;
    }

    const xs: number[] = [];
    const bts: (number | null)[] = [];
    const rors: (number | null)[] = [];
    const ets: (number | null)[] = [];
    const ghostBts: (number | null)[] = [];
    const ghostRors: (number | null)[] = [];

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
    }

    plot.setData([xs, bts, rors, ets, ghostBts, ghostRors]);
  }, [telemetry, ghostTelemetry, milestones, theme, unit, showET]);

  return (
    <div className="relative w-full flex-1 min-h-[380px] overflow-hidden">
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
