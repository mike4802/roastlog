import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ghost, Pause, Play, RotateCcw, Upload, X } from 'lucide-react';
import { Header, type AppView } from './components/Header';
import { TelemetryStrip } from './components/TelemetryStrip';
import { RoastChart } from './components/RoastChart';
import { MilestoneBar } from './components/MilestoneBar';
import { BeanLibraryView } from './components/BeanLibraryView';
import { RoastArchiveView } from './components/RoastArchiveView';
import {
  AlogReplaySource,
  BUNDLED_ALOG_SAMPLES,
} from './telemetry/AlogReplaySource';
import { parseAlog } from './telemetry/alogParser';
import { PicoSerialSource } from './telemetry/PicoSerialSource';
import { Phidget1048Source } from './telemetry/Phidget1048Source';
import {
  isDebugTelemetryEnabled,
  setDebugTelemetryEnabled,
} from './telemetry/debug';
import type { TelemetrySource, TelemetryStatus, TempUnit } from './telemetry/types';
import {
  SEED_BEANS,
  type BeanRecord,
  type MilestoneKey,
  type RoastMilestones,
  type RoastRecord,
  type TelemetryPoint,
} from './types/roast';
import {
  computePhaseMetrics,
  convertTemp,
  recomputeRoRSeries,
} from './utils/roastMath';

const EMPTY_MILESTONES: RoastMilestones = {
  charge: null,
  turningPoint: null,
  dryEnd: null,
  firstCrack: null,
  secondCrack: null,
  drop: null,
};

export function App() {
  const alogSourceRef = useRef<AlogReplaySource | null>(null);
  if (!alogSourceRef.current) alogSourceRef.current = new AlogReplaySource();

  const sources: TelemetrySource[] = useMemo(
    () => [
      alogSourceRef.current!,
      new PicoSerialSource(),
      new Phidget1048Source(),
    ],
    []
  );

  const [activeView, setActiveView] = useState<AppView>('console');
  const [activeSourceId, setActiveSourceId] = useState<string>('alog-sim');
  const [status, setStatus] = useState<TelemetryStatus>('disconnected');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const isRecordingRef = useRef<boolean>(false);
  isRecordingRef.current = isRecording;
  const [liveReading, setLiveReading] = useState<{ bt: number; et?: number } | null>(null);
  const [readingCount, setReadingCount] = useState<number>(0);
  const [lastReadingAt, setLastReadingAt] = useState<string | null>(null);

  const [theme, setTheme] = useState<'tokyo-night' | 'tokyo-day'>('tokyo-night');
  const [unit, setUnit] = useState<TempUnit>('F');
  const [debugEnabled, setDebugEnabled] = useState<boolean>(() =>
    isDebugTelemetryEnabled()
  );

  // Roast session state
  const [beans, setBeans] = useState<BeanRecord[]>(SEED_BEANS);
  const [selectedBeanId, setSelectedBeanId] = useState<string>(SEED_BEANS[0].id);
  const [chargeGrams, setChargeGrams] = useState<number>(250);
  const [rorWindow, setRorWindow] = useState<number>(30);
  const [useEma, setUseEma] = useState<boolean>(true);
  const [showET, setShowET] = useState<boolean>(true);

  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [milestones, setMilestones] = useState<RoastMilestones>(EMPTY_MILESTONES);

  // Simulator controls
  const [selectedSampleUrl, setSelectedSampleUrl] = useState<string>(
    BUNDLED_ALOG_SAMPLES[0].url
  );
  const [customSampleName, setCustomSampleName] = useState<string | null>(null);
  const [simSpeed, setSimSpeed] = useState<number>(10);
  const [simPaused, setSimPaused] = useState<boolean>(false);

  // Archive & Ghost
  const [roasts, setRoasts] = useState<RoastRecord[]>([]);
  const [ghostRoast, setGhostRoast] = useState<RoastRecord | null>(null);
  const [ghostSelection, setGhostSelection] = useState<string>('none');
  const ghostFileInputRef = useRef<HTMLInputElement | null>(null);

  // Drop / Save modal
  const [showSaveModal, setShowSaveModal] = useState<boolean>(false);
  const [dropGrams, setDropGrams] = useState<string>('214');
  const [rating, setRating] = useState<number>(5);
  const [tastingNotes, setTastingNotes] = useState<string>('');
  const [unsavedRoast, setUnsavedRoast] = useState<RoastRecord | null>(null);

  const activeSource = useMemo(
    () => sources.find((s) => s.id === activeSourceId) ?? sources[0],
    [sources, activeSourceId]
  );

  // Apply theme to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Load saved roasts & beans from central server storage on startup
  useEffect(() => {
    let cancelled = false;
    fetch('/api/roasts')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setRoasts(data as RoastRecord[]);
        }
      })
      .catch(() => {
        // Ignore if running standalone without backend API
      });
    fetch('/api/beans')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          const customBeans = data as BeanRecord[];
          const customIds = new Set(customBeans.map((b) => b.id));
          setBeans([...customBeans, ...SEED_BEANS.filter((b) => !customIds.has(b.id))]);
        }
      })
      .catch(() => {
        // Ignore if running standalone without backend API
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe to active source status & readings
  useEffect(() => {
    setStatus(activeSource.getStatus());
    setErrorMessage(activeSource.getErrorMessage());

    const unsubStatus = activeSource.onStatusChange((nextStatus, err) => {
      setStatus(nextStatus);
      setErrorMessage(err ?? null);
      if (nextStatus === 'disconnected') {
        setIsRecording(false);
        setLiveReading(null);
        setReadingCount(0);
        setLastReadingAt(null);
      } else if (nextStatus === 'error') {
        setIsRecording(false);
      }
    });

    const unsubReading = activeSource.onReading((reading) => {
      if ('error' in reading && reading.error) {
        setErrorMessage(`Sensor error: ${reading.error}`);
        return;
      }
      if ('temp' in reading) {
        const bt = convertTemp(reading.temp, reading.unit, unit);
        const et =
          reading.et !== undefined
            ? convertTemp(reading.et, reading.unit, unit)
            : undefined;

        setLiveReading({
          bt: Number(bt.toFixed(2)),
          et: et !== undefined ? Number(et.toFixed(2)) : undefined,
        });
        setReadingCount((c) => c + 1);
        setLastReadingAt(
          new Date().toLocaleTimeString([], {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );

        if (!isRecordingRef.current) return;

        setTelemetry((prev) => {
          const nextT = prev.length === 0 ? 0 : prev[prev.length - 1].t + 1;
          const nextPoints = recomputeRoRSeries(
            [...prev, { t: nextT, bt: Number(bt.toFixed(2)), et, ror: null }],
            rorWindow,
            useEma
          );
          return nextPoints;
        });
      }
    });

    return () => {
      unsubStatus();
      unsubReading();
    };
  }, [activeSource, unit, rorWindow, useEma]);

  // Recompute RoR when window or EMA changes
  useEffect(() => {
    setTelemetry((prev) =>
      prev.length > 0 ? recomputeRoRSeries(prev, rorWindow, useEma) : prev
    );
  }, [rorWindow, useEma]);

  // Guard against accidental trackpad swipe-back, refresh, or tab close while connected/recording
  useEffect(() => {
    const isActive = status === 'connected' || isRecording;
    if (!isActive) return;

    const confirmMsg = 'Roast in progress! Are you sure you want to leave this page?';

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = confirmMsg;
      return confirmMsg;
    };

    window.history.pushState({ roastGuard: true }, '');
    const onPopState = () => {
      if (window.confirm(confirmMsg)) {
        void activeSource.disconnect();
        window.history.back();
      } else {
        window.history.pushState({ roastGuard: true }, '');
      }
    };

    const onPageHide = () => {
      void activeSource.disconnect();
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [status, isRecording, activeSource]);

  // Keep the laptop screen/system awake while connected or recording
  useEffect(() => {
    const isActive = status === 'connected' || isRecording;
    if (!isActive || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const requestWakeLock = async () => {
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await lock.release();
        } else {
          sentinel = lock;
        }
      } catch {
        // Ignore if battery saver / browser policy denies wake lock
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void requestWakeLock();
      }
    };

    void requestWakeLock();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [status, isRecording]);

  const handleToggleUnit = () => {
    const nextUnit: TempUnit = unit === 'C' ? 'F' : 'C';
    setTelemetry((prev) =>
      recomputeRoRSeries(
        prev.map((p) => ({
          ...p,
          bt: Number(convertTemp(p.bt, unit, nextUnit).toFixed(2)),
          et:
            p.et !== undefined
              ? Number(convertTemp(p.et, unit, nextUnit).toFixed(2))
              : undefined,
        })),
        rorWindow,
        useEma
      )
    );
    setMilestones((prev) => {
      const conv = (m: RoastMilestones['charge']) =>
        m ? { ...m, bt: Number(convertTemp(m.bt, unit, nextUnit).toFixed(2)) } : null;
      return {
        charge: conv(prev.charge),
        turningPoint: conv(prev.turningPoint),
        dryEnd: conv(prev.dryEnd),
        firstCrack: conv(prev.firstCrack),
        secondCrack: conv(prev.secondCrack),
        drop: conv(prev.drop),
      };
    });
    setLiveReading((prev) =>
      prev
        ? {
            bt: Number(convertTemp(prev.bt, unit, nextUnit).toFixed(2)),
            et:
              prev.et !== undefined
                ? Number(convertTemp(prev.et, unit, nextUnit).toFixed(2))
                : undefined,
          }
        : null
    );
    setUnit(nextUnit);
  };

  const handleToggleConnect = async () => {
    if (status === 'connected') {
      setIsRecording(false);
      setLiveReading(null);
      setReadingCount(0);
      setLastReadingAt(null);
      await activeSource.disconnect();
    } else {
      setIsRecording(false);
      setLiveReading(null);
      setReadingCount(0);
      setLastReadingAt(null);
      await activeSource.connect();
      if (activeSourceId === 'alog-sim') {
        alogSourceRef.current?.setPaused(true);
        setSimPaused(true);
      }
    }
  };

  const handleToggleRecording = () => {
    if (status !== 'connected') return;
    if (isRecording) {
      setIsRecording(false);
      if (activeSourceId === 'alog-sim') {
        alogSourceRef.current?.setPaused(true);
        setSimPaused(true);
      }
    } else {
      setTelemetry([]);
      setMilestones(EMPTY_MILESTONES);
      setIsRecording(true);
      if (activeSourceId === 'alog-sim') {
        setSimPaused(false);
        alogSourceRef.current?.restart();
      }
    }
  };

  const handleStampMilestone = useCallback(
    (key: MilestoneKey) => {
      const latest = telemetry[telemetry.length - 1];
      if (!latest) return;

      setMilestones((prev) => ({
        ...prev,
        [key]: { t: latest.t, bt: latest.bt },
      }));

      if (key === 'drop') {
        setIsRecording(false);
        if (activeSourceId === 'alog-sim') {
          alogSourceRef.current?.setPaused(true);
          setSimPaused(true);
        }
        setShowSaveModal(true);
      }
    },
    [telemetry, activeSourceId]
  );

  // Keyboard shortcuts for milestones
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'console' || showSaveModal) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const k = e.key.toLowerCase();
      if (k === '1' || k === 'c') {
        e.preventDefault();
        handleStampMilestone('charge');
      } else if (k === '2' || k === 't') {
        e.preventDefault();
        handleStampMilestone('turningPoint');
      } else if (k === '3' || k === 'd') {
        e.preventDefault();
        handleStampMilestone('dryEnd');
      } else if (k === '4' || k === 'f') {
        e.preventDefault();
        handleStampMilestone('firstCrack');
      } else if (k === '5' || k === 's') {
        e.preventDefault();
        handleStampMilestone('secondCrack');
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (telemetry.length > 0) {
          e.preventDefault();
          handleStampMilestone('drop');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, showSaveModal, handleStampMilestone, telemetry.length]);

  const handleUploadAlog = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !alogSourceRef.current) return;
    const text = await file.text();
    const profile = alogSourceRef.current.loadFromText(text, file.name);
    setCustomSampleName(file.name);
    setUnit(profile.unit);
    if (status === 'connected') {
      setTelemetry([]);
      setMilestones(EMPTY_MILESTONES);
      alogSourceRef.current.restart();
    }
  };

  const handleSampleChange = async (url: string) => {
    setSelectedSampleUrl(url);
    setCustomSampleName(null);
    const alog = alogSourceRef.current;
    if (!alog) return;
    alog.setSelectedSampleUrl(url);
    const res = await fetch(url);
    const text = await res.text();
    alog.loadFromText(text, url);
    if (status === 'connected') {
      setTelemetry([]);
      setMilestones(EMPTY_MILESTONES);
      alog.restart();
    }
  };

  const loadAlogTextAsGhost = useCallback(
    (rawText: string, label: string, selectionKey: string) => {
      const profile = parseAlog(rawText, label);
      const pts = recomputeRoRSeries(
        profile.samples.map((s) => ({
          t: s.t,
          bt: s.bt,
          et: s.et,
          ror: null,
        })),
        rorWindow,
        useEma
      );
      const findBtAt = (t?: number) => {
        if (t === undefined) return null;
        const pt = pts.find((p) => p.t >= t) ?? pts[pts.length - 1];
        return pt ? { t, bt: pt.bt } : null;
      };
      const record: RoastRecord = {
        id: `ghost_${Date.now()}`,
        beanId: selectedBeanId,
        roastDate: profile.roastDate || new Date().toISOString(),
        unit: profile.unit,
        rorWindowSeconds: rorWindow,
        weights: { chargeGrams, dropGrams: null, weightLossPercent: null },
        milestones: {
          charge: findBtAt(profile.milestones.charge),
          turningPoint: null,
          dryEnd: findBtAt(profile.milestones.dryEnd),
          firstCrack: findBtAt(profile.milestones.firstCrack),
          secondCrack: findBtAt(profile.milestones.secondCrack),
          drop: findBtAt(profile.milestones.drop),
        },
        summary: {
          totalDurationSeconds: pts[pts.length - 1]?.t ?? 0,
          developmentTimeSeconds: null,
          developmentTimeRatioPercent: null,
          rating: null,
          tastingNotes: label,
        },
        telemetry: pts,
      };
      setGhostRoast(record);
      setGhostSelection(selectionKey);
    },
    [rorWindow, useEma, selectedBeanId, chargeGrams]
  );

  const handleGhostSelectChange = async (value: string) => {
    if (value === 'none') {
      setGhostRoast(null);
      setGhostSelection('none');
      return;
    }
    if (value === 'upload') {
      ghostFileInputRef.current?.click();
      return;
    }
    if (value.startsWith('roast:')) {
      const id = value.slice('roast:'.length);
      const found = roasts.find((r) => r.id === id) ?? null;
      setGhostRoast(found);
      setGhostSelection(found ? value : 'none');
      return;
    }
    if (value.startsWith('sample:')) {
      const url = value.slice('sample:'.length);
      const res = await fetch(url);
      if (res.ok) {
        const text = await res.text();
        const label =
          BUNDLED_ALOG_SAMPLES.find((s) => s.url === url)?.label ?? url;
        loadAlogTextAsGhost(text, label, value);
      }
    }
  };

  const handleUploadGhostAlog = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    loadAlogTextAsGhost(text, file.name, `file:${file.name}`);
  };

  const syncRoastToServer = async (record: RoastRecord) => {
    try {
      const res = await fetch('/api/roasts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });
      if (!res.ok) {
        setUnsavedRoast(record);
        setErrorMessage(`Failed to save roast to server (${res.status})`);
      } else {
        setUnsavedRoast(null);
      }
    } catch {
      setUnsavedRoast(record);
      setErrorMessage('Failed to reach server API when saving roast');
    }
  };

  const handleSaveRoast = async () => {
    const latest = telemetry[telemetry.length - 1];
    const totalSec = milestones.drop?.t ?? latest?.t ?? 0;
    const phase = computePhaseMetrics(milestones, totalSec);
    const dropNum = parseFloat(dropGrams);
    const validDrop = !Number.isNaN(dropNum) && dropNum > 0 ? dropNum : null;
    const lossPct =
      validDrop !== null && chargeGrams > 0
        ? Number((((chargeGrams - validDrop) / chargeGrams) * 100).toFixed(2))
        : null;

    const record: RoastRecord = {
      id: `roast_${Date.now()}`,
      beanId: selectedBeanId,
      roastDate: new Date().toISOString(),
      unit,
      rorWindowSeconds: rorWindow,
      weights: {
        chargeGrams,
        dropGrams: validDrop,
        weightLossPercent: lossPct,
      },
      milestones,
      summary: {
        totalDurationSeconds: totalSec,
        developmentTimeSeconds: phase.developmentSec,
        developmentTimeRatioPercent: phase.dtrPct,
        rating,
        tastingNotes,
      },
      telemetry,
    };

    setRoasts((prev) => [record, ...prev]);
    setShowSaveModal(false);
    setTastingNotes('');
    await syncRoastToServer(record);
  };

  const handleAddBean = async (bean: BeanRecord) => {
    setBeans((prev) => [bean, ...prev.filter((b) => b.id !== bean.id)]);
    setSelectedBeanId(bean.id);
    try {
      const res = await fetch('/api/beans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bean),
      });
      if (!res.ok) {
        setErrorMessage(`Failed to save bean to server (${res.status})`);
      }
    } catch {
      setErrorMessage('Failed to reach server API when saving bean');
    }
  };

  const handleDeleteRoast = async (id: string) => {
    setRoasts((prev) => prev.filter((r) => r.id !== id));
    if (ghostSelection === `roast:${id}`) {
      setGhostRoast(null);
      setGhostSelection('none');
    }
    try {
      const res = await fetch(`/api/roasts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setErrorMessage(`Failed to delete roast from server (${res.status})`);
      }
    } catch {
      setErrorMessage('Failed to reach server API when deleting roast');
    }
  };

  const latest = telemetry[telemetry.length - 1];
  const elapsedSeconds = latest?.t ?? 0;
  const phaseMetrics = computePhaseMetrics(milestones, elapsedSeconds);

  const ghostTelemetryConverted = useMemo(() => {
    if (!ghostRoast) return undefined;
    if (ghostRoast.unit === unit) return ghostRoast.telemetry;
    const rorScale = unit === 'F' ? 9 / 5 : 5 / 9;
    return ghostRoast.telemetry.map((p) => ({
      ...p,
      bt: Number(convertTemp(p.bt, ghostRoast.unit, unit).toFixed(2)),
      ror: p.ror !== null ? Number((p.ror * rorScale).toFixed(2)) : null,
    }));
  }, [ghostRoast, unit]);

  return (
    <div className={activeView === 'console' ? 'h-dvh flex flex-col overflow-hidden' : 'min-h-screen flex flex-col'}>
      <Header
        activeView={activeView}
        onViewChange={setActiveView}
        sources={sources}
        activeSourceId={activeSourceId}
        onSelectSource={(id) => setActiveSourceId(id)}
        status={status}
        onToggleConnect={handleToggleConnect}
        isRecording={isRecording}
        onToggleRecording={handleToggleRecording}
        unit={unit}
        onToggleUnit={handleToggleUnit}
        theme={theme}
        onToggleTheme={() =>
          setTheme((t) => (t === 'tokyo-night' ? 'tokyo-day' : 'tokyo-night'))
        }
        debugEnabled={debugEnabled}
        onToggleDebug={() => {
          const next = !debugEnabled;
          setDebugTelemetryEnabled(next);
          setDebugEnabled(next);
        }}
      />

      {unsavedRoast && (
        <div
          className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: 'rgba(247, 118, 142, 0.14)',
            borderColor: 'var(--accent-red)',
            color: 'var(--text-primary)',
          }}
        >
          <span>
            <strong style={{ color: 'var(--accent-red)' }}>Server save failed:</strong>{' '}
            Roast is only in browser memory right now (is the host Mac awake?).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void syncRoastToServer(unsavedRoast)}
              className="px-2.5 py-1 rounded font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-red)', color: '#1a1b26' }}
            >
              Retry Save
            </button>
            <button
              type="button"
              onClick={() => setUnsavedRoast(null)}
              className="px-2 py-1 rounded border cursor-pointer"
              style={{ borderColor: 'var(--border-color)', color: 'var(--text-subtle)' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {activeView === 'console' && (
        <main className="flex-1 min-h-0 flex flex-col gap-2 p-2.5 max-w-[1440px] w-full mx-auto">
          <TelemetryStrip
            currentBT={liveReading?.bt ?? latest?.bt ?? null}
            currentET={liveReading?.et ?? latest?.et ?? null}
            currentRoR={latest?.ror ?? null}
            elapsedSeconds={elapsedSeconds}
            developmentSeconds={phaseMetrics.developmentSec}
            dtrPercent={phaseMetrics.dtrPct}
            unit={unit}
            status={status}
            isRecording={isRecording}
            readingCount={readingCount}
            lastReadingAt={lastReadingAt}
            sourceName={activeSource.name}
            errorMessage={errorMessage}
          />

          {/* Pre-Roast Setup + Simulator Controls Bar */}
          <div
            className="rounded-lg px-3 py-1.5 border flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5">
                <span style={{ color: 'var(--text-muted)' }}>Bean:</span>
                <select
                  value={selectedBeanId}
                  onChange={(e) => setSelectedBeanId(e.target.value)}
                  className="rounded px-2 py-1 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {beans.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5">
                <span style={{ color: 'var(--text-muted)' }}>Charge (g):</span>
                <input
                  type="number"
                  value={chargeGrams}
                  onChange={(e) => setChargeGrams(Number(e.target.value) || 0)}
                  className="w-16 rounded px-2 py-1 border font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="flex items-center gap-1.5">
                <span style={{ color: 'var(--text-muted)' }}>RoR:</span>
                <select
                  value={rorWindow}
                  onChange={(e) => setRorWindow(Number(e.target.value))}
                  className="rounded px-2 py-1 border font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value={15}>15s</option>
                  <option value={20}>20s</option>
                  <option value={30}>30s</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useEma}
                  onChange={(e) => setUseEma(e.target.checked)}
                />
                <span style={{ color: 'var(--text-subtle)' }}>EMA</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showET}
                  onChange={(e) => setShowET(e.target.checked)}
                />
                <span style={{ color: 'var(--text-subtle)' }}>Show ET</span>
              </label>

              <label className="flex items-center gap-1.5">
                <Ghost
                  className="w-3.5 h-3.5"
                  style={{
                    color: ghostRoast ? 'var(--accent-cyan)' : 'var(--text-muted)',
                  }}
                />
                <span style={{ color: 'var(--text-muted)' }}>Ghost:</span>
                <select
                  aria-label="Ghost Reference Roast"
                  value={ghostSelection}
                  onChange={(e) => void handleGhostSelectChange(e.target.value)}
                  className="max-w-[200px] rounded px-2 py-1 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: ghostRoast
                      ? 'var(--accent-cyan)'
                      : 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="none">None</option>
                  {roasts.length > 0 && (
                    <optgroup label="Saved Roasts">
                      {roasts.map((r) => (
                        <option key={r.id} value={`roast:${r.id}`}>
                          {beans.find((b) => b.id === r.beanId)?.name ?? r.beanId} (
                          {new Date(r.roastDate).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          )
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Sample .alog Profiles">
                    {BUNDLED_ALOG_SAMPLES.map((s) => (
                      <option key={s.id} value={`sample:${s.url}`}>
                        {s.label}
                      </option>
                    ))}
                  </optgroup>
                  {ghostSelection.startsWith('file:') && (
                    <option value={ghostSelection}>
                      {ghostSelection.slice('file:'.length)}
                    </option>
                  )}
                  <option value="upload">+ Load .alog file...</option>
                </select>
                <input
                  ref={ghostFileInputRef}
                  type="file"
                  accept=".alog"
                  onChange={handleUploadGhostAlog}
                  className="hidden"
                />
              </label>

              {ghostRoast && (
                <button
                  type="button"
                  onClick={() => {
                    setGhostRoast(null);
                    setGhostSelection('none');
                  }}
                  title="Clear Ghost Overlay"
                  className="inline-flex items-center gap-1 px-1.5 py-1 rounded border cursor-pointer"
                  style={{
                    borderColor: 'var(--accent-cyan)',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {activeSourceId === 'alog-sim' && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Sample .alog file"
                  value={customSampleName ? 'custom' : selectedSampleUrl}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      void handleSampleChange(e.target.value);
                    }
                  }}
                  className="rounded px-2 py-1 border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {BUNDLED_ALOG_SAMPLES.map((s) => (
                    <option key={s.id} value={s.url}>
                      {s.label}
                    </option>
                  ))}
                  {customSampleName && (
                    <option value="custom">{customSampleName}</option>
                  )}
                </select>

                <label
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load .alog</span>
                  <input
                    type="file"
                    accept=".alog"
                    onChange={handleUploadAlog}
                    className="hidden"
                  />
                </label>

                <div className="flex items-center rounded border overflow-hidden" style={{ borderColor: 'var(--border-color)' }}>
                  {[1, 5, 10, 30].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => {
                        setSimSpeed(spd);
                        alogSourceRef.current?.setSpeed(spd);
                      }}
                      className="px-2 py-1 font-mono-tabular cursor-pointer"
                      style={{
                        backgroundColor:
                          simSpeed === spd ? 'var(--bg-elevated)' : 'var(--bg-primary)',
                        color:
                          simSpeed === spd ? 'var(--accent-cyan)' : 'var(--text-muted)',
                      }}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                {status === 'connected' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !simPaused;
                        setSimPaused(next);
                        alogSourceRef.current?.setPaused(next);
                      }}
                      className="p-1.5 rounded border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-primary)',
                        borderColor: 'var(--border-color)',
                      }}
                      title={simPaused ? 'Resume' : 'Pause'}
                    >
                      {simPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTelemetry([]);
                        setMilestones(EMPTY_MILESTONES);
                        setSimPaused(false);
                        alogSourceRef.current?.restart();
                      }}
                      className="p-1.5 rounded border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-primary)',
                        borderColor: 'var(--border-color)',
                      }}
                      title="Restart Replay"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Main Dual-Axis Chart */}
          <div
            className="relative flex-1 min-h-0 overflow-hidden rounded-lg border p-2 flex flex-col"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <RoastChart
              telemetry={telemetry}
              ghostTelemetry={ghostTelemetryConverted}
              milestones={milestones}
              ghostMilestones={ghostRoast?.milestones}
              unit={unit}
              theme={theme}
              showET={showET}
            />
            {status === 'connected' && !isRecording && telemetry.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                <div
                  className="pointer-events-auto flex flex-col items-center gap-3 rounded-lg border px-6 py-4 text-center shadow-lg"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <div className="text-xs font-medium" style={{ color: 'var(--text-subtle)' }}>
                    Hardware connected in standby. Click below when you&apos;re ready to start the roast.
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleRecording}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--accent-cyan)',
                      color: '#1a1b26',
                    }}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Start Recording
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Milestone Action Bar */}
          <MilestoneBar
            milestones={milestones}
            phaseMetrics={phaseMetrics}
            unit={unit}
            onStamp={handleStampMilestone}
            disabled={telemetry.length === 0}
          />
        </main>
      )}

      {activeView === 'beans' && (
        <BeanLibraryView
          beans={beans}
          onStartRoastWithBean={(id) => {
            setSelectedBeanId(id);
            setActiveView('console');
          }}
          onAddBean={handleAddBean}
        />
      )}

      {activeView === 'archive' && (
        <RoastArchiveView
          roasts={roasts}
          beans={beans}
          theme={theme}
          onLoadAsGhost={(roast) => {
            setGhostRoast(roast);
            setGhostSelection(`roast:${roast.id}`);
            setActiveView('console');
          }}
          onDeleteRoast={handleDeleteRoast}
        />
      )}

      {/* Post-Drop Save Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-md rounded-xl border p-5 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Save Completed Roast</h3>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="p-1 rounded cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span style={{ color: 'var(--text-muted)' }}>Bean</span>
              <select
                value={selectedBeanId}
                onChange={(e) => setSelectedBeanId(e.target.value)}
                className="w-full rounded px-2.5 py-1.5 border outline-none"
                style={{
                  backgroundColor: 'var(--bg-primary)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              >
                {beans.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Drop Weight (g)</span>
                <input
                  type="number"
                  step="0.1"
                  value={dropGrams}
                  onChange={(e) => setDropGrams(e.target.value)}
                  className="w-full rounded px-2.5 py-1.5 border font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>

              <label className="space-y-1">
                <span style={{ color: 'var(--text-muted)' }}>Rating (1–5)</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value) || 5)}
                  className="w-full rounded px-2.5 py-1.5 border font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span style={{ color: 'var(--text-muted)' }}>Tasting / Roast Notes</span>
              <textarea
                rows={3}
                value={tastingNotes}
                onChange={(e) => setTastingNotes(e.target.value)}
                placeholder="Vibrant blueberry, clean cocoa finish..."
                className="w-full rounded px-2.5 py-1.5 border outline-none"
                style={{
                  backgroundColor: 'var(--bg-primary)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="px-3 py-1.5 rounded-md text-xs border cursor-pointer"
                style={{
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-subtle)',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRoast}
                className="px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-green)',
                  color: '#1a1b26',
                }}
              >
                Save to Archive
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
