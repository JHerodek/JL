import type Database from 'better-sqlite3';

import { joinPairing, startPairing } from '../auth/pairing.js';

/** Dados fictícios de um casal com duas pessoas, já pareadas (só para testes). */
export interface TestCouple {
  ana: { token: string; name: string };
  joao: { token: string; name: string };
}

export const TEST_NOW = new Date('2026-12-12T12:00:00.000Z');

/** Cria o casal pelo serviço de pareamento, usando um relógio fixo. */
export function createTestCouple(db: Database.Database): TestCouple {
  const clock = { now: () => TEST_NOW };
  const started = startPairing(db, 'Ana', clock);
  const joined = joinPairing(db, { code: started.pairingCode, name: 'João' }, clock);
  return {
    ana: { token: started.token, name: 'Ana' },
    joao: { token: joined.token, name: 'João' },
  };
}
