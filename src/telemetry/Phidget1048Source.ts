import type {
  ReadingListener,
  StatusListener,
  TelemetrySource,
  TelemetryStatus,
} from './types';

/**
 * Placeholder TelemetrySource for the Phidget 1048_2 (4-Input Thermocouple USB HID).
 * Can be backed by either Phidget22 Network Server (WebSocket) or Chromium WebHID.
 */
export class Phidget1048Source implements TelemetrySource {
  readonly id = 'phidget-1048';
  readonly name = 'Phidget 1048_2 (Fallback)';
  readonly description = 'USB HID 4xTC via Phidget22 WebSocket or WebHID (adapter stub)';

  private status: TelemetryStatus = 'disconnected';
  private errorMessage: string | null = null;
  private statusListeners = new Set<StatusListener>();

  getStatus(): TelemetryStatus {
    return this.status;
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  async connect(): Promise<void> {
    this.setStatus(
      'error',
      'Phidget 1048_2 adapter is stubbed. Wire Phidget22 WebSocket or WebHID here when hardware is ready.'
    );
  }

  async disconnect(): Promise<void> {
    this.setStatus('disconnected');
  }

  onReading(_cb: ReadingListener): () => void {
    return () => undefined;
  }

  onStatusChange(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private setStatus(status: TelemetryStatus, error?: string) {
    this.status = status;
    this.errorMessage = error ?? null;
    this.statusListeners.forEach((cb) => cb(status, error));
  }
}
