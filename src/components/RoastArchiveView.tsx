import { Download, Ghost } from 'lucide-react';
import type { BeanRecord, RoastRecord } from '../types/roast';
import { formatDuration, formatTemp } from '../utils/roastMath';

interface RoastArchiveViewProps {
  roasts: RoastRecord[];
  beans: BeanRecord[];
  onLoadAsGhost: (roast: RoastRecord) => void;
}

export function RoastArchiveView({ roasts, beans, onLoadAsGhost }: RoastArchiveViewProps) {
  const beanMap = new Map(beans.map((b) => [b.id, b.name]));

  const handleExportJson = (roast: RoastRecord) => {
    const bundle = {
      schemaVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      roasts: [roast],
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${roast.roastDate.slice(0, 10)}_${roast.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-4 space-y-4">
      <div>
        <h2 className="text-lg font-bold">Roast Archive</h2>
        <p className="text-xs" style={{ color: 'var(--text-subtle)' }}>
          Completed roasts from this session. Load any roast as a Ghost overlay or export as canonical v1.0.0 JSON.
        </p>
      </div>

      {roasts.length === 0 ? (
        <div
          className="rounded-lg p-8 border text-center"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
        >
          <p className="text-sm" style={{ color: 'var(--text-subtle)' }}>
            No roasts saved yet. Complete a roast on the Live Console and press <strong>Drop</strong> to save it here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {roasts.map((roast) => (
            <div
              key={roast.id}
              className="rounded-lg p-4 border flex flex-wrap items-center justify-between gap-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">
                    {beanMap.get(roast.beanId) ?? roast.beanId}
                  </span>
                  <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                    {new Date(roast.roastDate).toLocaleString()}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular" style={{ color: 'var(--text-subtle)' }}>
                  <span>Time: {formatDuration(roast.summary.totalDurationSeconds)}</span>
                  <span>DTR: {roast.summary.developmentTimeRatioPercent ?? '--'}%</span>
                  <span>
                    Drop: {formatTemp(roast.milestones.drop?.bt, roast.unit)}
                  </span>
                  <span>
                    Loss: {roast.weights.weightLossPercent ?? '--'}%
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLoadAsGhost(roast)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  <Ghost className="w-3.5 h-3.5" />
                  Load as Ghost
                </button>
                <button
                  type="button"
                  onClick={() => handleExportJson(roast)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
