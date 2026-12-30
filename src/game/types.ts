export type GamePhase = 'title' | 'playing' | 'paused' | 'crashed';

export type CameraMode = 'chase' | 'cockpit' | 'hood';

export type RainMode = 'light' | 'storm';

export interface CarFinish {
  id: string;
  label: string;
  bodyHex: number;
  swatch: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  accentHex: number;
  interiorGlowHex: number;
}

export const CAR_FINISHES: CarFinish[] = [
  {
    id: 'silver',
    label: 'Liquid Silver',
    bodyHex: 0x9aa5b5,
    swatch: '#9aa5b5',
    metalness: 0.62,
    roughness: 0.36,
    clearcoat: 0.45,
    accentHex: 0xef4444,
    interiorGlowHex: 0xf59e0b,
  },
  {
    id: 'crimson',
    label: 'Racing Crimson',
    bodyHex: 0xc81e1e,
    swatch: '#dc2626',
    metalness: 0.78,
    roughness: 0.22,
    clearcoat: 1.0,
    accentHex: 0xfef2f2,
    interiorGlowHex: 0xef4444,
  },
  {
    id: 'amber',
    label: 'Circuit Amber',
    bodyHex: 0xe5850b,
    swatch: '#f59e0b',
    metalness: 0.82,
    roughness: 0.22,
    clearcoat: 1.0,
    accentHex: 0x111827,
    interiorGlowHex: 0xfbbf24,
  },
  {
    id: 'obsidian',
    label: 'Midnight Carbon',
    bodyHex: 0x1c2536,
    swatch: '#334155',
    metalness: 0.7,
    roughness: 0.3,
    clearcoat: 0.95,
    accentHex: 0xf59e0b,
    interiorGlowHex: 0x38bdf8,
  },
  {
    id: 'cobalt',
    label: 'Bayshore Blue',
    bodyHex: 0x1e56d9,
    swatch: '#3b82f6',
    metalness: 0.85,
    roughness: 0.2,
    clearcoat: 1.0,
    accentHex: 0x38bdf8,
    interiorGlowHex: 0x60a5fa,
  },
  {
    id: 'emerald',
    label: 'British Racing Green',
    bodyHex: 0x0f5132,
    swatch: '#10b981',
    metalness: 0.8,
    roughness: 0.24,
    clearcoat: 1.0,
    accentHex: 0xf59e0b,
    interiorGlowHex: 0x34d399,
  },
];

export interface BestRecords {
  distanceKm: number;
  topSpeedKmh: number;
  nearMisses: number;
  bestScore: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  distanceKm: number;
  score: number;
  nearMisses: number;
  combo: number;
  boostCharge: number; // 0..1
  isBoosting: boolean;
  isBraking: boolean;
  isScraping: boolean;
  nearMissFlash: number; // timestamp ms
  lastNearMissBonus: number;
  isNewBest: boolean;
  newRecordFlash: number; // timestamp ms
  topSpeedKmh: number;
  records: BestRecords;
}

export const HIGHWAY_CONSTANTS = {
  ROAD_WIDTH: 16.4,
  LANE_WIDTH: 3.6,
  LANE_CENTERS: [-5.4, -1.8, 1.8, 5.4] as readonly number[],
  MAX_PLAYER_X: 6.45,
  SEGMENT_LENGTH: 48,
  SEGMENT_COUNT: 7,
  WORLD_DEPTH: 336,
  MIN_SPEED: 22, // m/s (~79 km/h)
  CRUISE_SPEED: 52, // m/s (~187 km/h)
  MAX_SPEED: 92, // m/s (~331 km/h)
  BOOST_MAX_SPEED: 108, // m/s (~389 km/h)
  ACCEL_RATE: 24,
  BOOST_ACCEL_RATE: 42,
  BRAKE_RATE: 44,
  COAST_DRAG: 4.5,
};
