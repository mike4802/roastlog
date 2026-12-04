import type { TempUnit } from '../telemetry/types';

export interface BeanOrigin {
  country: string;
  region: string;
  process: string;
  cultivar: string;
  harvestYear: number;
}

export interface BeanRecord {
  id: string;
  name: string;
  vendor: string;
  sourceUrl: string;
  origin: BeanOrigin;
  initialWeightGrams: number;
  notes: string;
  createdAt: string;
}

export interface MilestoneStamp {
  t: number;
  bt: number;
}

export type MilestoneKey =
  | 'charge'
  | 'turningPoint'
  | 'dryEnd'
  | 'firstCrack'
  | 'secondCrack'
  | 'drop';

export interface RoastMilestones {
  charge: MilestoneStamp | null;
  turningPoint: MilestoneStamp | null;
  dryEnd: MilestoneStamp | null;
  firstCrack: MilestoneStamp | null;
  secondCrack: MilestoneStamp | null;
  drop: MilestoneStamp | null;
}

export interface TelemetryPoint {
  t: number;
  bt: number;
  et?: number;
  ror: number | null;
}

export interface RoastRecord {
  id: string;
  beanId: string;
  roastDate: string;
  unit: TempUnit;
  rorWindowSeconds: number;
  weights: {
    chargeGrams: number;
    dropGrams: number | null;
    weightLossPercent: number | null;
  };
  milestones: RoastMilestones;
  summary: {
    totalDurationSeconds: number;
    developmentTimeSeconds: number | null;
    developmentTimeRatioPercent: number | null;
    rating: number | null;
    tastingNotes: string;
  };
  telemetry: TelemetryPoint[];
}

export const SEED_BEANS: BeanRecord[] = [
  {
    id: 'bean_ethiopia_guji_uraga_2026',
    name: 'Ethiopia Guji Uraga Natural',
    vendor: "Sweet Maria's",
    sourceUrl: 'https://www.sweetmarias.com/ethiopia-guji-uraga.html',
    origin: {
      country: 'Ethiopia',
      region: 'Guji, Oromia',
      process: 'Natural',
      cultivar: 'Heirloom',
      harvestYear: 2026,
    },
    initialWeightGrams: 2268,
    notes: 'Heavy blueberry jam, jasmine, dense bean—handles high initial heat.',
    createdAt: '2026-11-15T14:00:00Z',
  },
  {
    id: 'bean_colombia_huila_pink_bourbon',
    name: 'Colombia Huila Pink Bourbon',
    vendor: 'Bodhi Leaf',
    sourceUrl: 'https://www.bodhileafcoffee.com/',
    origin: {
      country: 'Colombia',
      region: 'Huila',
      process: 'Washed',
      cultivar: 'Pink Bourbon',
      harvestYear: 2026,
    },
    initialWeightGrams: 1814,
    notes: 'Grapefruit, honey, crisp acidity. Watch RoR crash after Dry End.',
    createdAt: '2026-11-20T10:00:00Z',
  },
];
