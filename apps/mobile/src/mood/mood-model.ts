import { moodEntrySchema, moodStateSchema, type MoodEntry, type MoodKey } from '@lj/shared';

/** Humor de cada pessoa do casal, pela id de quem escolheu. */
export type MoodsState = Readonly<Record<string, MoodEntry>>;

/** Estado inicial a partir do `mood:state` de quem conecta. Itens fora do formato são ignorados. */
export function applyMoodState(payload: unknown): MoodsState {
  const parsed = moodStateSchema.safeParse(payload);
  if (!parsed.success) {
    return {};
  }
  return Object.fromEntries(parsed.data.moods.map((entry) => [entry.userId, entry]));
}

/** Uma escolha nova (ack ou `mood:update` do parceiro) substitui a anterior da mesma pessoa. */
export function applyMoodEntry(state: MoodsState, payload: unknown): MoodsState {
  const parsed = moodEntrySchema.safeParse(payload);
  if (!parsed.success) {
    return state;
  }
  const previous = state[parsed.data.userId];
  if (previous && previous.updatedAt > parsed.data.updatedAt) {
    return state;
  }
  return { ...state, [parsed.data.userId]: parsed.data };
}

/** Humor escolhido pelo próprio aparelho (ou null). */
export function myMood(state: MoodsState, myUserId: string): MoodKey | null {
  return state[myUserId]?.mood ?? null;
}

/** Humor escolhido pelo parceiro, se houver. */
export function partnerMood(state: MoodsState, myUserId: string): MoodKey | null {
  const other = Object.values(state).find((entry) => entry.userId !== myUserId);
  return other?.mood ?? null;
}
