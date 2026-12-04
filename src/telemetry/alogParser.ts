import type { TempUnit } from './types';

export interface AlogSample {
  /** Elapsed seconds from start of stream (0 = Charge if available) */
  t: number;
  bt: number;
  et?: number;
}

export interface AlogMilestones {
  charge?: number;
  dryEnd?: number;
  firstCrack?: number;
  secondCrack?: number;
  drop?: number;
}

export interface AlogProfile {
  title: string;
  roastDate: string;
  roastTime: string;
  unit: TempUnit;
  devices: string[];
  samples: AlogSample[];
  milestones: AlogMilestones;
}

/**
 * Safe recursive-descent parser for Python dict/list literals used in Artisan .alog files.
 * Handles single/double-quoted strings, True/False/None, numbers, lists, and dicts.
 */
function parsePythonLiteral(input: string): unknown {
  let pos = 0;
  const len = input.length;

  function skipWs() {
    while (pos < len && /\s/.test(input[pos])) pos++;
  }

  function parseValue(): unknown {
    skipWs();
    if (pos >= len) throw new Error('Unexpected end of .alog input');
    const ch = input[pos];
    if (ch === '{') return parseDict();
    if (ch === '[') return parseList();
    if (ch === '(') return parseTuple();
    if (ch === "'" || ch === '"') return parseString();
    if (ch === '-' || ch === '+' || (ch >= '0' && ch <= '9')) return parseNumber();
    if (input.startsWith('True', pos)) {
      pos += 4;
      return true;
    }
    if (input.startsWith('False', pos)) {
      pos += 5;
      return false;
    }
    if (input.startsWith('None', pos)) {
      pos += 4;
      return null;
    }
    throw new Error(`Unexpected token at position ${pos}: ${input.slice(pos, pos + 20)}`);
  }

  function parseString(): string {
    const quote = input[pos++];
    let out = '';
    while (pos < len) {
      const ch = input[pos++];
      if (ch === quote) return out;
      if (ch === '\\' && pos < len) {
        const esc = input[pos++];
        if (esc === 'n') out += '\n';
        else if (esc === 't') out += '\t';
        else if (esc === 'r') out += '\r';
        else out += esc;
      } else {
        out += ch;
      }
    }
    throw new Error('Unterminated string in .alog');
  }

  function parseNumber(): number {
    const start = pos;
    if (input[pos] === '-' || input[pos] === '+') pos++;
    while (pos < len && /[0-9.eE+-]/.test(input[pos])) pos++;
    const num = Number(input.slice(start, pos));
    if (Number.isNaN(num)) {
      throw new Error(`Invalid number at position ${start}`);
    }
    return num;
  }

  function parseList(): unknown[] {
    pos++; // skip '['
    const arr: unknown[] = [];
    skipWs();
    if (input[pos] === ']') {
      pos++;
      return arr;
    }
    while (pos < len) {
      arr.push(parseValue());
      skipWs();
      if (input[pos] === ',') {
        pos++;
        skipWs();
        if (input[pos] === ']') {
          pos++;
          return arr;
        }
      } else if (input[pos] === ']') {
        pos++;
        return arr;
      } else {
        throw new Error(`Expected ',' or ']' at position ${pos}`);
      }
    }
    throw new Error('Unterminated list in .alog');
  }

  function parseTuple(): unknown[] {
    pos++; // skip '('
    const arr: unknown[] = [];
    skipWs();
    if (input[pos] === ')') {
      pos++;
      return arr;
    }
    while (pos < len) {
      arr.push(parseValue());
      skipWs();
      if (input[pos] === ',') {
        pos++;
        skipWs();
        if (input[pos] === ')') {
          pos++;
          return arr;
        }
      } else if (input[pos] === ')') {
        pos++;
        return arr;
      } else {
        throw new Error(`Expected ',' or ')' at position ${pos}`);
      }
    }
    throw new Error('Unterminated tuple in .alog');
  }

  function parseDict(): Record<string, unknown> {
    pos++; // skip '{'
    const obj: Record<string, unknown> = {};
    skipWs();
    if (input[pos] === '}') {
      pos++;
      return obj;
    }
    while (pos < len) {
      const key = String(parseValue());
      skipWs();
      if (input[pos] !== ':') {
        throw new Error(`Expected ':' at position ${pos}`);
      }
      pos++;
      const val = parseValue();
      obj[key] = val;
      skipWs();
      if (input[pos] === ',') {
        pos++;
        skipWs();
        if (input[pos] === '}') {
          pos++;
          return obj;
        }
      } else if (input[pos] === '}') {
        pos++;
        return obj;
      } else {
        throw new Error(`Expected ',' or '}' at position ${pos}`);
      }
    }
    throw new Error('Unterminated dict in .alog');
  }

  return parseValue();
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Parse an Artisan .alog file and resample its BT/ET curves to 1 Hz
 * starting at Charge (or t = 0 if no Charge index is present).
 */
export function parseAlog(rawText: string, fallbackTitle = 'Artisan Roast'): AlogProfile {
  const data = parsePythonLiteral(rawText.trim()) as Record<string, unknown>;

  const timex = (data.timex as number[]) ?? [];
  const temp1 = (data.temp1 as number[]) ?? []; // ET in Artisan
  const temp2 = (data.temp2 as number[]) ?? []; // BT in Artisan
  const timeindex = (data.timeindex as number[]) ?? [];
  const mode = data.mode === 'C' ? 'C' : 'F';

  if (timex.length === 0 || temp2.length === 0) {
    throw new Error('Invalid .alog file: missing timex or temp2 (BT) arrays');
  }

  const chargeIdx = typeof timeindex[0] === 'number' && timeindex[0] >= 0 ? timeindex[0] : 0;
  const chargeTime = timex[chargeIdx] ?? timex[0];

  // Determine end time (either DROP_idx + 10s or end of timex)
  const dropIdx = typeof timeindex[6] === 'number' && timeindex[6] > chargeIdx ? timeindex[6] : timex.length - 1;
  const endIdx = Math.min(timex.length - 1, dropIdx + 5);

  const rawPoints: { t: number; bt: number; et?: number }[] = [];
  for (let i = chargeIdx; i <= endIdx; i++) {
    const bt = temp2[i];
    if (typeof bt !== 'number' || bt <= -100) continue;
    rawPoints.push({
      t: timex[i] - chargeTime,
      bt,
      et: typeof temp1[i] === 'number' && temp1[i] > -100 ? temp1[i] : undefined,
    });
  }

  // Resample to clean 1 Hz integer seconds using linear interpolation
  const maxSec = Math.floor(rawPoints[rawPoints.length - 1]?.t ?? 0);
  const samples: AlogSample[] = [];
  let cursor = 0;

  for (let sec = 0; sec <= maxSec; sec++) {
    while (cursor < rawPoints.length - 2 && rawPoints[cursor + 1].t < sec) {
      cursor++;
    }
    const p0 = rawPoints[cursor];
    const p1 = rawPoints[Math.min(cursor + 1, rawPoints.length - 1)];
    const span = p1.t - p0.t;
    const frac = span > 0 ? Math.max(0, Math.min(1, (sec - p0.t) / span)) : 0;

    samples.push({
      t: sec,
      bt: Number(lerp(p0.bt, p1.bt, frac).toFixed(2)),
      et:
        p0.et !== undefined && p1.et !== undefined
          ? Number(lerp(p0.et, p1.et, frac).toFixed(2))
          : p0.et,
    });
  }

  const relTime = (idx: number | undefined): number | undefined => {
    if (typeof idx !== 'number' || idx <= 0 || idx >= timex.length) return undefined;
    return Math.round(timex[idx] - chargeTime);
  };

  return {
    title: typeof data.title === 'string' && data.title ? data.title : fallbackTitle,
    roastDate: typeof data.roastisodate === 'string' ? data.roastisodate : '',
    roastTime: typeof data.roasttime === 'string' ? data.roasttime : '',
    unit: mode,
    devices: Array.isArray(data.devices) ? (data.devices as string[]) : [],
    samples,
    milestones: {
      charge: 0,
      dryEnd: relTime(timeindex[1]),
      firstCrack: relTime(timeindex[2]),
      secondCrack: relTime(timeindex[4]),
      drop: relTime(timeindex[6]),
    },
  };
}
