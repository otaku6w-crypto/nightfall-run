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
    bodyHex: 0xd8e0ea,
    swatch: '#d8e0ea',
    metalness: 0.9,
    roughness: 0.2,
    clearcoat: 1.0,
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
  isNewBest: boolean;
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
  CRUISE_SPEED: 48, // m/s (~173 km/h)
  MAX_SPEED: 74, // m/s (~266 km/h)
  BOOST_MAX_SPEED: 94, // m/s (~338 km/h)
  ACCEL_RATE: 20,
  BOOST_ACCEL_RATE: 38,
  BRAKE_RATE: 38,
  COAST_DRAG: 4.8,
};
