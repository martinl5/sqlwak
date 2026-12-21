import { beforeEach, describe, expect, it } from 'vitest';

// The store persists to window.localStorage, which it looks up once when the
// module is created. Give Node a minimal implementation for that moment only,
// so PGlite never mistakes this process for a browser.
const backing = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => backing.get(k) ?? null,
  setItem: (k: string, v: string) => void backing.set(k, v),
  removeItem: (k: string) => void backing.delete(k),
  clear: () => backing.clear(),
  key: (i: number) => [...backing.keys()][i] ?? null,
  get length() {
    return backing.size;
  },
} as Storage;

const { levels } = await import('@/data/levels');
const { MAX_LEVEL, xpFor } = await import('@/lib/progression');
await import('@/lib/db');
Object.assign(globalThis, { window: { localStorage } });
const { useGameStore } = await import('@/store/useGameStore');
Reflect.deleteProperty(globalThis, 'window');

const STORAGE_KEY = 'lcb-analytics-storage';
const WRONG_QUERY = 'SELECT 1 AS wrong';

const store = () => useGameStore.getState();
const solutionOf = (levelId: number) => levels.find((l) => l.id === levelId)!.solutionQuery;

async function solve(levelId: number) {
  store().setCurrentLevel(levelId);
  await store().submit(solutionOf(levelId));
}

async function solveAndContinue(levelId: number) {
  await solve(levelId);
  store().acknowledgeSolve();
}

async function reload() {
  const saved = localStorage.getItem(STORAGE_KEY);
  useGameStore.setState(useGameStore.getInitialState(), true);
  if (saved === null) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, saved);
  await useGameStore.persist.rehydrate();
}

beforeEach(() => {
  useGameStore.setState(useGameStore.getInitialState(), true);
});

describe('a first Solve', () => {
  it('banks completion, XP and the Solve streak at grading, then advances on acknowledge', async () => {
    await store().submit(solutionOf(1));

    expect(store().completedLevels).toEqual([1]);
    expect(store().totalXp).toBe(xpFor(1));
    expect(store().solveStreak).toBe(1);
    expect(store().phase).toEqual({ kind: 'solved', levelId: 1, replay: false, xpAwarded: xpFor(1) });
    expect(store().currentLevel).toBe(1);

    store().acknowledgeSolve();

    expect(store().currentLevel).toBe(2);
    expect(store().phase).toEqual({ kind: 'idle' });
    expect(store().feedback).toEqual({ result: null, message: null });
    expect(store().levelHistory).toContain(2);
  });

  it('awards the Level’s epoch XP', async () => {
    expect(xpFor(41)).toBeGreaterThan(xpFor(1));
    await solve(41);
    expect(store().totalXp).toBe(xpFor(41));
  });

  it('stays on the final Level after acknowledging it', async () => {
    await solveAndContinue(MAX_LEVEL);
    expect(store().currentLevel).toBe(MAX_LEVEL);
    expect(store().phase).toEqual({ kind: 'idle' });
  });

  it('survives a reload before the level-up modal is closed', async () => {
    await solve(1);
    await reload();

    expect(store().completedLevels).toEqual([1]);
    expect(store().totalXp).toBe(xpFor(1));
    expect(store().solveStreak).toBe(1);
    expect(store().currentLevel).toBe(1);
    expect(store().phase).toEqual({ kind: 'idle' });
  });
});

describe('a Replay', () => {
  it('opens the level-up as a Replay with no XP, no new Ship and the streak unchanged', async () => {
    await solveAndContinue(1);
    const before = { ...store() };

    await solve(1);

    expect(store().phase).toEqual({ kind: 'solved', levelId: 1, replay: true, xpAwarded: 0 });
    expect(store().totalXp).toBe(before.totalXp);
    expect(store().solveStreak).toBe(before.solveStreak);
    expect(store().completedLevels).toEqual(before.completedLevels);
  });
});

describe('a failed Attempt', () => {
  it('shows one feedback message with the query’s result and resets the Solve streak', async () => {
    await solveAndContinue(1);
    expect(store().solveStreak).toBe(1);

    await store().submit(WRONG_QUERY);

    expect(store().feedback.message).toEqual(expect.any(String));
    expect(store().feedback.result).toEqual({ columns: ['wrong'], values: [[1]] });
    expect(store().failedAttempts).toBe(1);
    expect(store().solveStreak).toBe(0);
    expect(store().phase).toEqual({ kind: 'idle' });
    expect(store().completedLevels).toEqual([1]);
  });

  it('leaves the Solve streak alone on a Level already completed', async () => {
    await solveAndContinue(1);
    await solveAndContinue(2);
    expect(store().solveStreak).toBe(2);

    store().setCurrentLevel(1);
    await store().submit(WRONG_QUERY);

    expect(store().failedAttempts).toBe(1);
    expect(store().solveStreak).toBe(2);
  });

  it('counts per Level and resets when the Level changes', async () => {
    await store().submit(WRONG_QUERY);
    await store().submit(WRONG_QUERY);
    expect(store().failedAttempts).toBe(2);

    store().setCurrentLevel(3);

    expect(store().failedAttempts).toBe(0);
    expect(store().feedback).toEqual({ result: null, message: null });
  });

  it('is not counted for an empty query', async () => {
    await store().submit('   ');
    expect(store().feedback.message).toEqual(expect.any(String));
    expect(store().failedAttempts).toBe(0);
  });
});

describe('a Run', () => {
  it('shows the query’s result without grading it', async () => {
    await store().run(solutionOf(1));

    expect(store().feedback.result?.columns.length).toBeGreaterThan(0);
    expect(store().feedback.message).toBeNull();
    expect(store().completedLevels).toEqual([]);
    expect(store().phase).toEqual({ kind: 'idle' });
  });

  it('shows a rejected query’s error as the feedback message', async () => {
    await store().run('DELETE FROM customers');

    expect(store().feedback).toEqual({ result: null, message: expect.any(String) });
    expect(store().failedAttempts).toBe(0);
  });
});

describe('Run and Submit are ignored', () => {
  it('while an Attempt is being graded', async () => {
    await Promise.all([
      store().submit(WRONG_QUERY),
      store().run('SELECT 2 AS other'),
      store().submit(WRONG_QUERY),
    ]);
    expect(store().failedAttempts).toBe(1);
    expect(store().feedback.result).toEqual({ columns: ['wrong'], values: [[1]] });
  });

  it('so a double Submit of a Solve banks it once', async () => {
    await Promise.all([store().submit(solutionOf(1)), store().submit(solutionOf(1))]);
    expect(store().totalXp).toBe(xpFor(1));
    expect(store().completedLevels).toEqual([1]);
  });

  it('while a Solve awaits acknowledgement', async () => {
    await solve(1);
    const solved = { ...store() };

    await store().submit(solutionOf(1));
    await store().submit(WRONG_QUERY);
    await store().run('SELECT 2 AS other');

    expect(store().totalXp).toBe(solved.totalXp);
    expect(store().completedLevels).toEqual(solved.completedLevels);
    expect(store().solveStreak).toBe(solved.solveStreak);
    expect(store().feedback).toBe(solved.feedback);
    expect(store().phase).toEqual(solved.phase);
  });
});

describe('navigation', () => {
  it('goToPreviousLevel walks back through history and is a no-op at the start', () => {
    store().setCurrentLevel(3);
    store().setCurrentLevel(7);
    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(3);

    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(1);

    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(1);
  });

  it('goes back to where you were after revisiting a Level', () => {
    store().setCurrentLevel(2);
    store().setCurrentLevel(3);
    store().setCurrentLevel(2);

    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(3);
    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(2);
    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(1);
  });

  it('pushes the next Level once when a Solve advances', async () => {
    await solveAndContinue(1);
    expect(store().levelHistory).toEqual([1, 2]);
  });

  it('does not push the Level you are already on', () => {
    store().setCurrentLevel(1);
    store().setCurrentLevel(1);
    expect(store().levelHistory).toEqual([1]);
  });

  it('keeps only the latest 50 Levels of history', () => {
    for (let level = 2; level <= 80; level++) store().setCurrentLevel(level);
    expect(store().levelHistory).toHaveLength(50);
    expect(store().levelHistory.at(-1)).toBe(80);
  });

  it('discards a Run that finishes after the player left the Level', async () => {
    const pending = store().run('SELECT 1 AS stale');
    store().setCurrentLevel(4);
    await pending;

    expect(store().feedback).toEqual({ result: null, message: null });
    expect(store().phase).toEqual({ kind: 'idle' });
  });
});

describe('saved history from before Back was a stack', () => {
  async function loadSave(currentLevel: number, levelHistory: number[]) {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: { currentLevel, completedLevels: [], levelHistory, totalXp: 0, solveStreak: 0, hasSeenOnboarding: true },
        version: 1,
      })
    );
    await useGameStore.persist.rehydrate();
  }

  it('goes back to the last visited Level when the save is not on its last entry', async () => {
    await loadSave(3, [1, 2, 3, 4, 5]);

    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(5);
    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(4);
  });

  it('leaves the current Level when it is the only other entry', async () => {
    await loadSave(2, [1, 2, 3]);

    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(3);
  });

  it('returns to where you were after a new visit', async () => {
    await loadSave(3, [1, 2, 3, 4, 5]);

    store().setCurrentLevel(6);
    store().goToPreviousLevel();

    expect(store().currentLevel).toBe(3);
  });

  it('enables Back for a save whose only entry is another Level', async () => {
    await loadSave(1, [5]);

    store().goToPreviousLevel();
    expect(store().currentLevel).toBe(5);
  });
});

describe('persisted progress from version 0', () => {
  it('drops the flockSize counter and starts the Solve streak afresh', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: {
          currentLevel: 4,
          completedLevels: [1, 2, 3],
          levelHistory: [1, 2, 3, 4],
          flockSize: 7,
          totalXp: 30,
          currentStreak: 9,
          hasSeenOnboarding: true,
        },
        version: 0,
      })
    );

    await useGameStore.persist.rehydrate();

    const s = store();
    expect(s.currentLevel).toBe(4);
    expect(s.completedLevels).toEqual([1, 2, 3]);
    expect(s.levelHistory).toEqual([1, 2, 3, 4]);
    expect(s.totalXp).toBe(30);
    expect(s.hasSeenOnboarding).toBe(true);
    expect(s.solveStreak).toBe(0);
    expect(s).not.toHaveProperty('flockSize');
    expect(s).not.toHaveProperty('currentStreak');

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.version).toBe(1);
    expect(saved.state).not.toHaveProperty('flockSize');
  });
});
