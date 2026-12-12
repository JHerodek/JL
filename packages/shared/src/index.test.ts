import { describe, expect, it } from 'vitest';

import { APP_NAME, joinPairingRequestSchema, startPairingRequestSchema } from './index.js';

describe('@lj/shared', () => {
  it('exporta o nome do app', () => {
    expect(APP_NAME).toBe('LJ');
  });

  it('aceita nome e código válidos no pareamento', () => {
    expect(startPairingRequestSchema.safeParse({ name: 'Ana' }).success).toBe(true);
    expect(joinPairingRequestSchema.safeParse({ code: '042917', name: 'João' }).success).toBe(true);
  });

  it('recusa código fora do formato de 6 dígitos e nome vazio', () => {
    expect(joinPairingRequestSchema.safeParse({ code: '12345', name: 'Ana' }).success).toBe(false);
    expect(joinPairingRequestSchema.safeParse({ code: 'abcdef', name: 'Ana' }).success).toBe(false);
    expect(startPairingRequestSchema.safeParse({ name: '   ' }).success).toBe(false);
  });
});
