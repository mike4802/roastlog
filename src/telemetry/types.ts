export type TempUnit = 'C' | 'F';

export type TelemetryStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export type TelemetryReading =
  | {
      temp: number;
      et?: number;
      unit: TempUnit;
      timestamp: number;
      error?: undefined;
    }
  | {
      error: string;
      timestamp: number;
    };

export type ReadingListener = (reading: TelemetryReading) => void;
export type StatusListener = (status: TelemetryStatus, error?: string) => void;

export interface TelemetrySource {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  getStatus(): TelemetryStatus;
  getErrorMessage(): string | null;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  onReading(cb: ReadingListener): () => void;
  onStatusChange(cb: StatusListener): () => void;
}
