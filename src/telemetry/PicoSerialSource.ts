import { debugLog } from './debug';
import type {
  ReadingListener,
  StatusListener,
  TelemetryReading,
  TelemetrySource,
  TelemetryStatus,
} from './types';

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
}

export class PicoSerialSource implements TelemetrySource {
  readonly id = 'pico-serial';
  readonly name = 'Raspberry Pi Pico (Web Serial)';
  readonly description = 'USB CDC Serial at 115200 baud, newline-delimited JSON';

  private status: TelemetryStatus = 'disconnected';
  private errorMessage: string | null = null;
  private readingListeners = new Set<ReadingListener>();
  private statusListeners = new Set<StatusListener>();

  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<string> | null = null;
  private readableClosed: Promise<void> | null = null;
  private keepReading = false;

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  getStatus(): TelemetryStatus {
    return this.status;
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  async connect(): Promise<void> {
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) {
      this.setStatus('error', 'Web Serial API not supported in this browser. Use Chrome or Edge.');
      return;
    }

    this.setStatus('connecting');
    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 115200 });
      this.port = port;
      this.keepReading = true;
      this.setStatus('connected');
      void this.readLoop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to open serial port';
      this.setStatus('error', msg);
    }
  }

  async disconnect(): Promise<void> {
    this.keepReading = false;
    try {
      if (this.reader) {
        await this.reader.cancel();
        this.reader.releaseLock();
        this.reader = null;
      }
      if (this.readableClosed) {
        await this.readableClosed.catch(() => undefined);
        this.readableClosed = null;
      }
      if (this.port) {
        await this.port.close();
        this.port = null;
      }
    } catch {
      // Ignore cleanup errors on already-closed ports
    } finally {
      this.setStatus('disconnected');
    }
  }

  onReading(cb: ReadingListener): () => void {
    this.readingListeners.add(cb);
    return () => this.readingListeners.delete(cb);
  }

  onStatusChange(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private async readLoop(): Promise<void> {
    if (!this.port?.readable) return;

    const decoder = new TextDecoderStream();
    this.readableClosed = this.port.readable.pipeTo(decoder.writable as unknown as WritableStream<Uint8Array>);
    this.reader = decoder.readable.getReader();

    let buffer = '';
    try {
      while (this.keepReading) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (!value) continue;

        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          this.handleLine(line);
        }
      }
    } catch (err) {
      if (this.keepReading) {
        const msg = err instanceof Error ? err.message : 'Serial read error';
        this.setStatus('error', msg);
      }
    } finally {
      if (this.keepReading) {
        await this.disconnect();
      }
    }
  }

  private handleLine(line: string) {
    debugLog('Pico WebSerial', 'line:', line);
    try {
      const parsed = JSON.parse(line) as { temp?: number; unit?: string; error?: string };
      const now = Date.now();
      if (parsed.error) {
        this.emitReading({ error: parsed.error, timestamp: now });
        return;
      }
      if (typeof parsed.temp === 'number') {
        const unit = parsed.unit === 'F' ? 'F' : 'C';
        this.emitReading({ temp: parsed.temp, unit, timestamp: now });
      }
    } catch {
      // Ignore malformed partial JSON lines
    }
  }

  private emitReading(reading: TelemetryReading) {
    this.readingListeners.forEach((cb) => cb(reading));
  }

  private setStatus(status: TelemetryStatus, error?: string) {
    this.status = status;
    this.errorMessage = error ?? null;
    this.statusListeners.forEach((cb) => cb(status, error));
  }
}
