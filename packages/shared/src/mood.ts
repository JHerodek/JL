import { z } from 'zod';

/** Humor do dia (F6-T03): uma escolha por pessoa, que o parceiro vê. `null` limpa o humor. */

export const MOOD_KEYS = ['happy', 'calm', 'tired', 'sad', 'excited', 'stressed'] as const;
export type MoodKey = (typeof MOOD_KEYS)[number];

export const moodUpdatePayloadSchema = z
  .object({
    mood: z.enum(MOOD_KEYS).nullable(),
  })
  .strict();

export const moodEntrySchema = z
  .object({
    userId: z.string().min(1),
    mood: z.enum(MOOD_KEYS).nullable(),
    updatedAt: z.iso.datetime(),
  })
  .strict();

export const moodStateSchema = z.object({ moods: z.array(moodEntrySchema) }).strict();

export type MoodUpdatePayload = z.infer<typeof moodUpdatePayloadSchema>;
export type MoodEntry = z.infer<typeof moodEntrySchema>;
export type MoodState = z.infer<typeof moodStateSchema>;
