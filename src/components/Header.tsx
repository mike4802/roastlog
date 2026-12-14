import { Flame, Moon, Sun, Usb, Archive, Coffee, Activity, Bug, Play, Square } from 'lucide-react';
import type { TelemetrySource, TelemetryStatus, TempUnit } from '../telemetry/types';

export type AppView = 'console' | 'beans' | 'archive';

interface HeaderProps {
  activeView: AppView;
  onViewChange: (view: AppView) => void;
  sources: TelemetrySource[];
  activeSourceId: string;
  onSelectSource: (id: string) => void;
  status: TelemetryStatus;
  onToggleConnect: () => void;
  isRecording: boolean;
  onToggleRecording: () => void;
  unit: TempUnit;
  onToggleUnit: () => void;
  theme: 'tokyo-night' | 'tokyo-day';
  onToggleTheme: () => void;
  debugEnabled: boolean;
  onToggleDebug: () => void;
}

export function Header({
  activeView,
  onViewChange,
  sources,
  activeSourceId,
  onSelectSource,
  status,
  onToggleConnect,
  isRecording,
  onToggleRecording,
  unit,
  onToggleUnit,
  theme,
  onToggleTheme,
  debugEnabled,
  onToggleDebug,
}: HeaderProps) {
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  const navItems: { id: AppView; label: string; icon: React.ReactNode }[] = [
    { id: 'console', label: 'Live Console', icon: <Activity className="w-4 h-4" /> },
    { id: 'beans', label: 'Bean Library', icon: <Coffee className="w-4 h-4" /> },
    { id: 'archive', label: 'Roast Archive', icon: <Archive className="w-4 h-4" /> },
  ];

  return (
    <header
      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-color)',
      }}
    >
      {/* Brand + Nav */}
      <div className="flex items-center gap-5">
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--bt-color)' }}
          >
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold tracking-tight text-base">RoastLog</span>
            <span
              className="ml-2 text-[11px] font-mono-tabular px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
              }}
            >
              v1.0
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-1">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewChange(item.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-subtle)',
                  border: active ? '1px solid var(--border-color)' : '1px solid transparent',
                }}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Hardware Source + Unit + Theme */}
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <Usb className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
          <select
            aria-label="Telemetry Source"
            value={activeSourceId}
            onChange={(e) => onSelectSource(e.target.value)}
            disabled={isConnected || isConnecting}
            className="text-xs rounded-md px-2.5 py-1.5 border outline-none cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--bg-primary)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleConnect}
            disabled={isConnecting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-opacity cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: isConnected ? 'var(--accent-red)' : 'var(--accent-green)',
              color: '#1a1b26',
            }}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: isConnected ? '#1a1b26' : '#1a1b26',
                opacity: isConnecting ? 0.4 : 1,
              }}
            />
            {isConnecting ? 'Connecting...' : isConnected ? 'Disconnect' : 'Connect'}
          </button>

          <button
            type="button"
            onClick={onToggleRecording}
            disabled={!isConnected}
            title={
              !isConnected
                ? 'Connect a telemetry source first'
                : isRecording
                  ? 'Stop recording telemetry'
                  : 'Start recording telemetry to chart'
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-opacity cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              backgroundColor: isRecording
                ? 'var(--accent-yellow)'
                : isConnected
                  ? 'var(--accent-cyan)'
                  : 'var(--bg-elevated)',
              color: isConnected ? '#1a1b26' : 'var(--text-muted)',
              border: isConnected ? 'none' : '1px solid var(--border-color)',
            }}
          >
            {isRecording ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                Start
              </>
            )}
          </button>
        </div>

        <div
          className="h-5 w-px"
          style={{ backgroundColor: 'var(--border-color)' }}
        />

        <button
          type="button"
          onClick={onToggleDebug}
          title={debugEnabled ? 'Disable Telemetry Debug Logs' : 'Enable Telemetry Debug Logs'}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-mono-tabular font-semibold border cursor-pointer transition-colors"
          style={{
            backgroundColor: debugEnabled ? 'rgba(224, 175, 104, 0.16)' : 'var(--bg-primary)',
            borderColor: debugEnabled ? 'var(--accent-yellow)' : 'var(--border-color)',
            color: debugEnabled ? 'var(--accent-yellow)' : 'var(--text-muted)',
          }}
        >
          <Bug className="w-3.5 h-3.5" />
          DEBUG
        </button>

        <button
          type="button"
          onClick={onToggleUnit}
          title="Toggle Temperature Unit (°C / °F)"
          className="px-2.5 py-1.5 rounded-md text-xs font-mono-tabular font-semibold border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-primary)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)',
          }}
        >
          °{unit}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'tokyo-night' ? 'Tokyo Day' : 'Tokyo Night'}`}
          className="p-1.5 rounded-md border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-primary)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)',
          }}
        >
          {theme === 'tokyo-night' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
