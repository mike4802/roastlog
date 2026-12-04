import { parseAlog, type AlogProfile } from './alogParser';
import type {
  ReadingListener,
  StatusListener,
  TelemetryReading,
  TelemetrySource,
  TelemetryStatus,
} from './types';

export interface BundledAlogOption {
  id: string;
  label: string;
  url: string;
}

export const BUNDLED_ALOG_SAMPLES: BundledAlogOption[] = [
  { id: 'eth-gu-01', label: '260822-eth-gu-01.alog (Batch #22)', url: '/samples/260822-eth-gu-01.alog' },
  { id: 'eth-gu-02', label: '260822-eth-gu-02.alog', url: '/samples/260822-eth-gu-02.alog' },
  { id: 'eth-gu-03', label: '260822-eth-gu-03.alog', url: '/samples/260822-eth-gu-03.alog' },
];

export class AlogReplaySource implements TelemetrySource {
  readonly id = 'alog-sim';
  readonly name = 'Artisan .alog Simulator';
  readonly description = 'Replays recorded Artisan .alog profiles at 1 Hz (or accelerated speed)';

  private status: TelemetryStatus = 'disconnected';
  private errorMessage: string | null = null;
  private readingListeners = new Set<ReadingListener>();
  private statusListeners = new Set<StatusListener>();

  private profile: AlogProfile | null = null;
  private cursor = 0;
  private speed = 10; // default 10x for quick UI testing
  private timer: number | null = null;
  private paused = false;
  private selectedSampleUrl = BUNDLED_ALOG_SAMPLES[0].url;

  getStatus(): TelemetryStatus {
    return this.status;
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  getSpeed(): number {
    return this.speed;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getProfile(): AlogProfile | null {
    return this.profile;
  }

  getProgress(): { currentSec: number; totalSec: number } {
    const totalSec = this.profile?.samples.length ? this.profile.samples.length - 1 : 0;
    return { currentSec: this.cursor, totalSec };
  }

  setSelectedSampleUrl(url: string) {
    this.selectedSampleUrl = url;
  }

  loadFromText(rawText: string, label: string): AlogProfile {
    const parsed = parseAlog(rawText, label);
    this.profile = parsed;
    this.cursor = 0;
    return parsed;
  }

  setSpeed(newSpeed: number) {
    this.speed = Math.max(1, newSpeed);
    if (this.status === 'connected' && !this.paused) {
      this.stopTimer();
      this.startTimer();
    }
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (this.status !== 'connected') return;
    if (paused) {
      this.stopTimer();
    } else {
      this.startTimer();
    }
  }

  restart() {
    this.cursor = 0;
    this.paused = false;
    if (this.status === 'connected') {
      this.stopTimer();
      this.emitCurrentSample();
      this.startTimer();
    }
  }

  async connect(): Promise<void> {
    this.setStatus('connecting');
    try {
      if (!this.profile) {
        const res = await fetch(this.selectedSampleUrl);
        if (!res.ok) throw new Error(`Failed to fetch sample (${res.status})`);
        const text = await res.text();
        this.profile = parseAlog(text, this.selectedSampleUrl);
      }
      this.cursor = 0;
      this.paused = false;
      this.setStatus('connected');
      this.emitCurrentSample();
      this.startTimer();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load .alog file';
      this.setStatus('error', msg);
    }
  }

  async disconnect(): Promise<void> {
    this.stopTimer();
    this.paused = false;
    this.setStatus('disconnected');
  }

  onReading(cb: ReadingListener): () => void {
    this.readingListeners.add(cb);
    return () => this.readingListeners.delete(cb);
  }

  onStatusChange(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private startTimer() {
    this.stopTimer();
    const intervalMs = Math.max(25, Math.round(1000 / this.speed));
    this.timer = window.setInterval(() => {
      if (!this.profile || this.paused) return;
      this.cursor++;
      if (this.cursor >= this.profile.samples.length) {
        this.stopTimer();
        return;
      }
      this.emitCurrentSample();
    }, intervalMs);
  }

  private stopTimer() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private emitCurrentSample() {
    if (!this.profile) return;
    const sample = this.profile.samples[this.cursor];
    if (!sample) return;
    const reading: TelemetryReading = {
      temp: sample.bt,
      et: sample.et,
      unit: this.profile.unit,
      timestamp: Date.now(),
    };
    this.readingListeners.forEach((cb) => cb(reading));
  }

  private setStatus(status: TelemetryStatus, error?: string) {
    this.status = status;
    this.errorMessage = error ?? null;
    this.statusListeners.forEach((cb) => cb(status, error));
  }
}
