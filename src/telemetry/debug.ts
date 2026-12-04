const STORAGE_KEY = 'roastlog:debug';

let debugEnabled =
  typeof window !== 'undefined' &&
  window.localStorage.getItem(STORAGE_KEY) === 'true';

export function isDebugTelemetryEnabled(): boolean {
  return debugEnabled;
}

export function setDebugTelemetryEnabled(enabled: boolean): void {
  debugEnabled = enabled;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, String(enabled));
  }
}

export function debugLog(scope: string, ...args: unknown[]): void {
  if (debugEnabled) {
    console.log(`[${scope}]`, ...args);
  }
}
