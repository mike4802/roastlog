import { useState } from 'react';
import { ChevronDown, ChevronUp, Download, Ghost, Star, Trash2, X } from 'lucide-react';
import type { BeanRecord, RoastRecord } from '../types/roast';
import { formatDuration, formatTemp } from '../utils/roastMath';
import { RoastChart } from './RoastChart';

interface RoastArchiveViewProps {
  roasts: RoastRecord[];
  beans: BeanRecord[];
  theme: 'tokyo-night' | 'tokyo-day';
  onLoadAsGhost: (roast: RoastRecord) => void;
  onDeleteRoast: (id: string) => void | Promise<void>;
}

export function RoastArchiveView({
  roasts,
  beans,
  theme,
  onLoadAsGhost,
  onDeleteRoast,
}: RoastArchiveViewProps) {
  const beanMap = new Map(beans.map((b) => [b.id, b.name]));
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RoastRecord | null>(null);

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
          Saved roasts stored centrally. Inspect charts &amp; notes, load any roast as a Ghost overlay, or export as canonical v1.0.0 JSON.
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
          {roasts.map((roast) => {
            const isExpanded = expandedId === roast.id;
            return (
              <div
                key={roast.id}
                className="rounded-lg p-4 border space-y-3"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">
                        {beanMap.get(roast.beanId) ?? roast.beanId}
                      </span>
                      <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                        {new Date(roast.roastDate).toLocaleString()}
                      </span>
                      {roast.summary.rating !== null && (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-mono-tabular px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--accent-yellow)',
                          }}
                        >
                          <Star className="w-3 h-3 fill-current" />
                          {roast.summary.rating}/5
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular" style={{ color: 'var(--text-subtle)' }}>
                      <span>Time: {formatDuration(roast.summary.totalDurationSeconds)}</span>
                      <span>DTR: {roast.summary.developmentTimeRatioPercent ?? '--'}%</span>
                      <span>Drop: {formatTemp(roast.milestones.drop?.bt, roast.unit)}</span>
                      <span>
                        Weight: {roast.weights.chargeGrams}g → {roast.weights.dropGrams ?? '--'}g ({roast.weights.weightLossPercent ?? '--'}% loss)
                      </span>
                    </div>
                    {roast.summary.tastingNotes && (
                      <p className="text-xs pt-0.5" style={{ color: 'var(--text-primary)' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Notes: </span>
                        {roast.summary.tastingNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : roast.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer"
                      style={{
                        backgroundColor: isExpanded ? 'var(--bg-elevated)' : 'var(--bg-primary)',
                        borderColor: isExpanded ? 'var(--accent-cyan)' : 'var(--border-color)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      {isExpanded ? 'Hide Chart' : 'View Chart'}
                    </button>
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
                    <button
                      type="button"
                      onClick={() => setPendingDelete(roast)}
                      title="Delete roast from archive"
                      aria-label="Delete roast from archive"
                      className="inline-flex items-center justify-center p-1.5 rounded-md border cursor-pointer transition-opacity hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-primary)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--accent-red)',
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div
                    className="pt-3 border-t space-y-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div
                      className="rounded-lg border p-2 h-[300px] flex flex-col"
                      style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-color)' }}
                    >
                      <RoastChart
                        telemetry={roast.telemetry}
                        milestones={roast.milestones}
                        unit={roast.unit}
                        theme={theme}
                        showET={true}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono-tabular" style={{ color: 'var(--text-subtle)' }}>
                      <span>Charge: {roast.milestones.charge ? `${formatDuration(roast.milestones.charge.t)} @ ${formatTemp(roast.milestones.charge.bt, roast.unit)}` : '--'}</span>
                      <span>TP: {roast.milestones.turningPoint ? `${formatDuration(roast.milestones.turningPoint.t)} @ ${formatTemp(roast.milestones.turningPoint.bt, roast.unit)}` : '--'}</span>
                      <span>Dry End: {roast.milestones.dryEnd ? `${formatDuration(roast.milestones.dryEnd.t)} @ ${formatTemp(roast.milestones.dryEnd.bt, roast.unit)}` : '--'}</span>
                      <span>1C: {roast.milestones.firstCrack ? `${formatDuration(roast.milestones.firstCrack.t)} @ ${formatTemp(roast.milestones.firstCrack.bt, roast.unit)}` : '--'}</span>
                      <span>2C: {roast.milestones.secondCrack ? `${formatDuration(roast.milestones.secondCrack.t)} @ ${formatTemp(roast.milestones.secondCrack.bt, roast.unit)}` : '--'}</span>
                      <span>Drop: {roast.milestones.drop ? `${formatDuration(roast.milestones.drop.t)} @ ${formatTemp(roast.milestones.drop.bt, roast.unit)}` : '--'}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-sm rounded-xl border p-5 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Delete Roast</h3>
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="p-1 rounded cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-primary)' }}>
              Are you sure you want to delete this roast from the archive?
            </p>
            <div className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-subtle)' }}>
              {beanMap.get(pendingDelete.beanId) ?? pendingDelete.beanId} ·{' '}
              {new Date(pendingDelete.roastDate).toLocaleString()}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-3 py-1.5 rounded-md text-xs border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-primary)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-subtle)',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = pendingDelete.id;
                  setPendingDelete(null);
                  if (expandedId === id) setExpandedId(null);
                  void onDeleteRoast(id);
                }}
                className="px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-red)',
                  color: '#1a1b26',
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
