import { useState } from 'react';
import { ExternalLink, Play, Plus, X } from 'lucide-react';
import type { BeanRecord } from '../types/roast';

interface BeanLibraryViewProps {
  beans: BeanRecord[];
  onStartRoastWithBean: (beanId: string) => void;
  onAddBean: (bean: BeanRecord) => void | Promise<void>;
}

export function BeanLibraryView({
  beans,
  onStartRoastWithBean,
  onAddBean,
}: BeanLibraryViewProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [vendor, setVendor] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [country, setCountry] = useState('');
  const [region, setRegion] = useState('');
  const [process, setProcess] = useState('Washed');
  const [cultivar, setCultivar] = useState('');
  const [harvestYear, setHarvestYear] = useState(String(new Date().getFullYear()));
  const [initialWeightGrams, setInitialWeightGrams] = useState('2268');
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setName('');
    setVendor('');
    setSourceUrl('');
    setCountry('');
    setRegion('');
    setProcess('Washed');
    setCultivar('');
    setHarvestYear(String(new Date().getFullYear()));
    setInitialWeightGrams('2268');
    setNotes('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const record: BeanRecord = {
      id: `bean_${Date.now()}`,
      name: trimmedName,
      vendor: vendor.trim() || 'Custom',
      sourceUrl: sourceUrl.trim(),
      origin: {
        country: country.trim() || 'Unknown',
        region: region.trim() || 'Unknown',
        process: process.trim() || 'Washed',
        cultivar: cultivar.trim() || 'Unknown',
        harvestYear: Number(harvestYear) || new Date().getFullYear(),
      },
      initialWeightGrams: Number(initialWeightGrams) || 0,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };

    void onAddBean(record);
    resetForm();
    setShowAddModal(false);
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Green Bean Library</h2>
          <p className="text-xs" style={{ color: 'var(--text-subtle)' }}>
            Catalog with origin metadata, stock tracking, and vendor links.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: 'var(--accent-cyan)', color: '#1a1b26' }}
        >
          <Plus className="w-4 h-4" />
          Add Bean
        </button>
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

              {bean.notes && (
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                  {bean.notes}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
              {bean.sourceUrl ? (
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
              ) : (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {bean.vendor}
                </span>
              )}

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

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-xl border p-5 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Add Green Coffee Bean</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span style={{ color: 'var(--text-muted)' }}>Coffee Name *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kenya Nyeri AA"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Vendor</span>
                <input
                  type="text"
                  placeholder="e.g. Sweet Maria's"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Stock Weight (g)</span>
                <input
                  type="number"
                  value={initialWeightGrams}
                  onChange={(e) => setInitialWeightGrams(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Country</span>
                <input
                  type="text"
                  placeholder="e.g. Kenya"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Region</span>
                <input
                  type="text"
                  placeholder="e.g. Nyeri"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Process</span>
                <input
                  type="text"
                  placeholder="Washed / Natural / Honey"
                  value={process}
                  onChange={(e) => setProcess(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Cultivar / Harvest Year</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. SL28"
                    value={cultivar}
                    onChange={(e) => setCultivar(e.target.value)}
                    className="w-full rounded px-2.5 py-1.5 border outline-none"
                    style={{
                      backgroundColor: 'var(--bg-primary)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <input
                    type="number"
                    value={harvestYear}
                    onChange={(e) => setHarvestYear(e.target.value)}
                    className="w-20 rounded px-2 py-1.5 border font-mono-tabular outline-none"
                    style={{
                      backgroundColor: 'var(--bg-primary)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span style={{ color: 'var(--text-muted)' }}>Source URL (optional)</span>
                <input
                  type="url"
                  placeholder="https://..."
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span style={{ color: 'var(--text-muted)' }}>Notes</span>
                <textarea
                  rows={2}
                  placeholder="Tasting notes, density, target roast..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border outline-none resize-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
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
                type="submit"
                className="px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-cyan)',
                  color: '#1a1b26',
                }}
              >
                Save Bean
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
