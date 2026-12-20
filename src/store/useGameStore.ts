import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { levels } from '@/data/levels';
import { executeReadOnlyQuery } from '@/lib/db';
import { validateQuery } from '@/lib/validator';
import { xpFor, MAX_LEVEL } from '@/lib/progression';
import type { QueryResult } from '@/types';

/**
 * Where the player's play on the current Level stands. Run and Submit are
 * accepted only while idle. A Solve holds the phase at `solved` until the
 * player acknowledges it, and only then does the player move on.
 */
export type AttemptPhase =
  | { kind: 'idle' }
  | { kind: 'running' } // a Run, or an Attempt being graded
  | { kind: 'solved'; levelId: number; replay: boolean; xpAwarded: number };

/** The last Run's or Attempt's outcome, shown in the editor toast and the Results panel. */
export interface Feedback {
  result: QueryResult | null;
  message: string | null;
}

interface GameState {
  currentLevel: number;
  completedLevels: number[]; // the Fleet: one Ship per entry
  levelHistory: number[]; // visited Levels, for back navigation
  totalXp: number;
  solveStreak: number;
  hasSeenOnboarding: boolean;

  // Play on the current Level; reset whenever the Level changes.
  phase: AttemptPhase;
  feedback: Feedback;
  failedAttempts: number;

  run: (sql: string) => Promise<void>;
  submit: (sql: string) => Promise<void>;
  acknowledgeSolve: () => void;
  setCurrentLevel: (level: number) => void;
  goToPreviousLevel: () => void;
  setHasSeenOnboarding: () => void;
}

type PersistedProgress = Pick<
  GameState,
  'currentLevel' | 'completedLevels' | 'levelHistory' | 'totalXp' | 'solveStreak' | 'hasSeenOnboarding'
>;

const IDLE: AttemptPhase = { kind: 'idle' };
const FRESH_LEVEL = {
  phase: IDLE,
  feedback: { result: null, message: null },
  failedAttempts: 0,
} satisfies Partial<GameState>;

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Query execution failed';
}

function visit(state: GameState, level: number): Partial<GameState> {
  return {
    currentLevel: level,
    levelHistory: state.levelHistory.includes(level)
      ? state.levelHistory
      : [...state.levelHistory, level],
    ...FRESH_LEVEL,
  };
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      currentLevel: 1,
      completedLevels: [],
      levelHistory: [1],
      totalXp: 0,
      solveStreak: 0,
      hasSeenOnboarding: false,
      ...FRESH_LEVEL,

      // A Run shows the query's output with no grading and no consequence.
      run: async (sql) => {
        if (get().phase.kind !== 'idle') return;
        const query = sql.trim();
        if (!query) {
          set({ feedback: { result: null, message: 'Type a query first — try SELECT * FROM customers LIMIT 5' } });
          return;
        }
        const running: AttemptPhase = { kind: 'running' };
        set({ phase: running });
        let feedback: Feedback;
        try {
          feedback = { result: await executeReadOnlyQuery(query), message: null };
        } catch (err) {
          feedback = { result: null, message: errorMessage(err) };
        }
        // The player may have left the Level while the Run was in flight.
        if (get().phase === running) set({ phase: IDLE, feedback });
      },

      // An Attempt grades the query against the current Level. A Solve of a
      // Level not yet completed banks completion, XP and the Solve streak
      // right away, so a reload before acknowledging cannot lose it.
      submit: async (sql) => {
        const { phase, currentLevel } = get();
        if (phase.kind !== 'idle') return;
        const query = sql.trim();
        if (!query) {
          set({ feedback: { result: null, message: 'Write your query before submitting — the Harbour Master expects a report.' } });
          return;
        }
        const level = levels.find((l) => l.id === currentLevel);
        if (!level) return;
        const running: AttemptPhase = { kind: 'running' };
        set({ phase: running });
        let verdict: Awaited<ReturnType<typeof validateQuery>>;
        try {
          verdict = await validateQuery(query, level.solutionQuery, { orderMatters: level.orderMatters });
        } catch (err) {
          // Grading itself failed, not the player's query: no Attempt is recorded.
          if (get().phase === running) set({ phase: IDLE, feedback: { result: null, message: errorMessage(err) } });
          return;
        }
        if (get().phase !== running) return;

        set((state) => {
          const alreadyCompleted = state.completedLevels.includes(level.id);
          const result = verdict.userResult ?? null;
          if (!verdict.success) {
            return {
              phase: IDLE,
              feedback: { result, message: verdict.message },
              failedAttempts: state.failedAttempts + 1,
              // Replays neither extend nor break the Solve streak.
              solveStreak: alreadyCompleted ? state.solveStreak : 0,
            };
          }
          if (alreadyCompleted) {
            return {
              phase: { kind: 'solved', levelId: level.id, replay: true, xpAwarded: 0 },
              feedback: { result, message: null },
            };
          }
          const xpAwarded = xpFor(level.id);
          return {
            phase: { kind: 'solved', levelId: level.id, replay: false, xpAwarded },
            feedback: { result, message: null },
            completedLevels: [...state.completedLevels, level.id],
            totalXp: state.totalXp + xpAwarded,
            solveStreak: state.solveStreak + 1,
          };
        });
      },

      // Closing the level-up modal moves the player on to the next Level.
      acknowledgeSolve: () =>
        set((state) =>
          state.phase.kind === 'solved'
            ? visit(state, Math.min(state.phase.levelId + 1, MAX_LEVEL))
            : {}
        ),

      setCurrentLevel: (level) => set((state) => visit(state, level)),

      goToPreviousLevel: () => {
        const state = get();
        if (state.levelHistory.length > 1) {
          const newHistory = [...state.levelHistory];
          newHistory.pop(); // Remove current level
          const previousLevel = newHistory[newHistory.length - 1];
          set({
            currentLevel: previousLevel,
            levelHistory: newHistory,
            ...FRESH_LEVEL,
          });
        }
      },

      setHasSeenOnboarding: () => set({ hasSeenOnboarding: true }),
    }),
    {
      name: 'lcb-analytics-storage',
      version: 1,
      // Version 0 stored a flockSize counter that drifted on Replays (the
      // Fleet now derives from completedLevels) and a streak that never
      // reset, so drop the counter and start the Solve streak afresh.
      migrate: (persisted) => {
        const progress: Record<string, unknown> = { ...(persisted as object), solveStreak: 0 };
        delete progress.flockSize;
        delete progress.currentStreak;
        return progress as unknown as PersistedProgress;
      },
      partialize: (state): PersistedProgress => ({
        currentLevel: state.currentLevel,
        completedLevels: state.completedLevels,
        levelHistory: state.levelHistory,
        totalXp: state.totalXp,
        solveStreak: state.solveStreak,
        hasSeenOnboarding: state.hasSeenOnboarding,
      }),
    }
  )
);
