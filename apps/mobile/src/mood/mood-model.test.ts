import { applyMoodEntry, applyMoodState, myMood, partnerMood } from './mood-model';

const ana = { userId: 'ana', mood: 'calm', updatedAt: '2026-12-13T10:00:00.000Z' };
const joao = { userId: 'joao', mood: 'tired', updatedAt: '2026-12-13T10:01:00.000Z' };

describe('humor do dia no app', () => {
  it('o estado inicial traz o humor dos dois', () => {
    const state = applyMoodState({ moods: [ana, joao] });

    expect(myMood(state, 'ana')).toBe('calm');
    expect(partnerMood(state, 'ana')).toBe('tired');
  });

  it('uma escolha nova substitui a anterior; a mais antiga não volta', () => {
    const state = applyMoodState({ moods: [ana] });
    const changed = applyMoodEntry(state, {
      ...ana,
      mood: 'happy',
      updatedAt: '2026-12-13T11:00:00.000Z',
    });
    const stale = applyMoodEntry(changed, {
      ...ana,
      mood: 'sad',
      updatedAt: '2026-12-13T09:00:00.000Z',
    });

    expect(myMood(changed, 'ana')).toBe('happy');
    expect(myMood(stale, 'ana')).toBe('happy');
  });

  it('limpar o humor (null) aparece como sem humor escolhido', () => {
    const state = applyMoodEntry(applyMoodState({ moods: [ana] }), {
      ...ana,
      mood: null,
      updatedAt: '2026-12-13T12:00:00.000Z',
    });

    expect(myMood(state, 'ana')).toBeNull();
  });

  it('payload fora do formato é ignorado', () => {
    const state = applyMoodState({ moods: [ana] });

    expect(applyMoodEntry(state, { userId: 'joao', mood: 'furioso' })).toBe(state);
    expect(applyMoodState({ moods: 'nada' })).toEqual({});
  });

  it('parceiro sem humor escolhido aparece como null', () => {
    expect(partnerMood(applyMoodState({ moods: [ana] }), 'ana')).toBeNull();
  });
});
