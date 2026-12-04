import { ExternalLink, Play } from 'lucide-react';
import type { BeanRecord } from '../types/roast';

interface BeanLibraryViewProps {
  beans: BeanRecord[];
  onStartRoastWithBean: (beanId: string) => void;
}

export function BeanLibraryView({ beans, onStartRoastWithBean }: BeanLibraryViewProps) {
  return (
    <div className="max-w-5xl mx-auto w-full p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">Green Bean Library</h2>
          <p className="text-xs" style={{ color: 'var(--text-subtle)' }}>
            Seeded catalog with origin metadata, stock tracking, and vendor links.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {beans.map((bean) => (
          <div
            key={bean.id}
            className="rounded-lg p-4 border flex flex-col justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base">{bean.name}</h3>
                  <p className="text-xs" style={{ color: 'var(--text-subtle)' }}>
                    {bean.origin.country} • {bean.origin.region} • {bean.origin.process} ({bean.origin.harvestYear})
                  </p>
                </div>
                <span
                  className="text-xs font-mono-tabular px-2 py-0.5 rounded"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent-green)' }}
                >
                  {bean.initialWeightGrams}g
                </span>
              </div>

              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {bean.notes}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <a
                href={bean.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs hover:underline"
                style={{ color: 'var(--ror-color)' }}
              >
                {bean.vendor}
                <ExternalLink className="w-3 h-3" />
              </a>

              <button
                type="button"
                onClick={() => onStartRoastWithBean(bean.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-green)', color: '#1a1b26' }}
              >
                <Play className="w-3.5 h-3.5" />
                Start Roast
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
