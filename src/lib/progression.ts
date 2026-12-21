import { levels } from '@/data/levels';
import type { Epoch, Level } from '@/types';

export const MAX_LEVEL = levels[levels.length - 1].id;

const epochByLevel = new Map<number, Epoch>(levels.map((l) => [l.id, l.epoch]));

export function epochOf(levelId: number): Epoch {
  return epochByLevel.get(levelId) ?? 'Expert';
}

const XP_BY_EPOCH: Record<Epoch, number> = {
  Foundational: 10,
  Intermediate: 15,
  Advanced: 20,
  Expert: 30,
};

export function xpFor(levelId: number): number {
  return XP_BY_EPOCH[epochOf(levelId)];
}

export const EPOCH_RANK: Record<Epoch, string> = {
  Foundational: 'Graduate Analyst',
  Intermediate: 'Senior Analyst',
  Advanced: 'VP, Data & Analytics',
  Expert: 'Managing Director',
};

export const EPOCH_COLOR: Record<Epoch, string> = {
  Foundational: '#c9a84c',
  Intermediate: '#60a5fa',
  Advanced:     '#34d399',
  Expert:       '#f59e0b',
};

export const EPOCH_BLURB: Record<Epoch, string> = {
  Foundational: 'Basic SQL Foundations',
  Intermediate: 'Aggregation & Joins',
  Advanced:     'CTEs & Window Functions',
  Expert:       'Advanced Analytics',
};

export type ShipKind = 'tugboat' | 'cargo' | 'container' | 'supertanker';

export interface Ship {
  species: string;
  kind: ShipKind;
  color: string;
  size: number;
}

const SHIP_BY_EPOCH: Record<Epoch, Ship> = {
  Foundational: { species: 'Tugboat',        kind: 'tugboat',     color: EPOCH_COLOR.Foundational, size: 14 },
  Intermediate: { species: 'Cargo Ship',     kind: 'cargo',       color: EPOCH_COLOR.Intermediate, size: 22 },
  Advanced:     { species: 'Container Ship', kind: 'container',   color: EPOCH_COLOR.Advanced,     size: 30 },
  Expert:       { species: 'Supertanker',    kind: 'supertanker', color: EPOCH_COLOR.Expert,       size: 38 },
};

export function shipFor(levelId: number): Ship {
  return SHIP_BY_EPOCH[epochOf(levelId)];
}

const levelById = new Map<number, Level>(levels.map((l) => [l.id, l]));

export function nextLevel(levelId: number): Level | undefined {
  return levelById.get(levelId + 1);
}

export const EPOCH_RANGES: { name: Epoch; min: number; max: number }[] = levels.reduce(
  (ranges, level) => {
    const last = ranges[ranges.length - 1];
    if (last && last.name === level.epoch) {
      last.max = level.id;
    } else {
      ranges.push({ name: level.epoch, min: level.id, max: level.id });
    }
    return ranges;
  },
  [] as { name: Epoch; min: number; max: number }[]
);

export const EPOCHS: Epoch[] = EPOCH_RANGES.map((r) => r.name);

export const EPOCH_STARTS = new Set(EPOCH_RANGES.slice(1).map((r) => r.min));

export const TOTAL_XP = levels.reduce((sum, l) => sum + xpFor(l.id), 0);

export const RANK_LADDER: { name: string; minXp: number }[] = (() => {
  let cumulative = 0;
  const ladder: { name: string; minXp: number }[] = [];
  for (const range of EPOCH_RANGES) {
    ladder.push({ name: EPOCH_RANK[range.name], minXp: cumulative });
    cumulative += levels
      .filter((l) => l.id >= range.min && l.id <= range.max)
      .reduce((sum, l) => sum + xpFor(l.id), 0);
  }
  return ladder;
})();

interface RankInfo {
  name: string;
  nextName: string | null;
  progress: number;
  xpToNext: number;
}

export function rankInfo(totalXp: number): RankInfo {
  let idx = 0;
  for (let i = 0; i < RANK_LADDER.length; i++) {
    if (totalXp >= RANK_LADDER[i].minXp) idx = i;
  }
  const current = RANK_LADDER[idx];
  const next = RANK_LADDER[idx + 1];
  if (!next) return { name: current.name, nextName: null, progress: 1, xpToNext: 0 };
  return {
    name: current.name,
    nextName: next.name,
    progress: (totalXp - current.minXp) / (next.minXp - current.minXp),
    xpToNext: next.minXp - totalXp,
  };
}
