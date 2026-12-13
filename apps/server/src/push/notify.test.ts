import { randomUUID } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';

import { openDatabase } from '../db/open.js';
import { runMigrations } from '../db/migrate.js';
import { createTestCouple } from '../testing/fixtures.js';
import type { PushMessage, PushOutcome, PushSender } from './fcm.js';
import { notifyPartner, pushBodyFor } from './notify.js';

describe('pushBodyFor', () => {
  it('usa sempre o texto genérico, sem quem enviou, tipo ou conteúdo', () => {
    expect(pushBodyFor()).toBe('Nova mensagem');
  });
});

describe('notifyPartner', () => {
  let db: Database.Database;
  let sent: PushMessage[];
  let outcome: PushOutcome;
  const sender: PushSender = {
    async send(message) {
      sent.push(message);
      return outcome;
    },
  };

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
    createTestCouple(db);
    sent = [];
    outcome = 'sent';
  });

  afterEach(() => {
    db.close();
  });

  /** Dá um aparelho com token para cada pessoa do casal (ids e tokens fictícios). */
  function registerTokens(): { anaDevice: string; joaoDevice: string } {
    const users = db
      .prepare<[], { anaId: string; joaoId: string; coupleId: string }>(
        `SELECT a.id AS anaId, j.id AS joaoId, a.couple_id AS coupleId
         FROM users a JOIN users j ON j.couple_id = a.couple_id AND j.name = 'João'
         WHERE a.name = 'Ana'`,
      )
      .get();
    if (!users) {
      throw new Error('casal de teste não encontrado');
    }
    const anaDevice = randomUUID();
    const joaoDevice = randomUUID();
    const now = new Date().toISOString();
    db.prepare('INSERT INTO devices (id, user_id, created_at) VALUES (?, ?, ?)').run(
      anaDevice,
      users.anaId,
      now,
    );
    db.prepare('INSERT INTO devices (id, user_id, created_at) VALUES (?, ?, ?)').run(
      joaoDevice,
      users.joaoId,
      now,
    );
    db.prepare('INSERT INTO push_tokens (device_id, token, updated_at) VALUES (?, ?, ?)').run(
      anaDevice,
      'token-ana-ficticio',
      now,
    );
    db.prepare('INSERT INTO push_tokens (device_id, token, updated_at) VALUES (?, ?, ?)').run(
      joaoDevice,
      'token-joao-ficticio',
      now,
    );
    return { anaDevice, joaoDevice };
  }

  function coupleOf(): { coupleId: string; anaId: string } {
    const row = db
      .prepare<[], { coupleId: string; anaId: string }>(
        "SELECT couple_id AS coupleId, id AS anaId FROM users WHERE name = 'Ana'",
      )
      .get();
    if (!row) {
      throw new Error('casal de teste não encontrado');
    }
    return row;
  }

  it('avisa só a outra pessoa, no aparelho dela', async () => {
    registerTokens();
    const { coupleId, anaId } = coupleOf();

    await notifyPartner({
      db,
      sender,
      coupleId,
      senderId: anaId,
      senderName: 'Ana',
      kind: 'text',
    });

    expect(sent).toEqual([{ token: 'token-joao-ficticio', title: 'LJ', body: 'Nova mensagem' }]);
  });

  it('apaga o token que o FCM recusou, para não tentar de novo', async () => {
    const { joaoDevice } = registerTokens();
    outcome = 'unregistered';
    const { coupleId, anaId } = coupleOf();

    await notifyPartner({
      db,
      sender,
      coupleId,
      senderId: anaId,
      senderName: 'Ana',
      kind: 'image',
    });

    expect(
      db.prepare('SELECT 1 FROM push_tokens WHERE device_id = ?').get(joaoDevice),
    ).toBeUndefined();
  });

  it('não apaga o token novo quando o aparelho re-registra durante o envio', async () => {
    const { joaoDevice } = registerTokens();
    const { coupleId, anaId } = coupleOf();
    // Enquanto o FCM responde "unregistered" para o token antigo, o app já registrou um novo.
    const racingSender: PushSender = {
      async send() {
        db.prepare('UPDATE push_tokens SET token = ? WHERE device_id = ?').run(
          'token-joao-novo',
          joaoDevice,
        );
        return 'unregistered';
      },
    };

    await notifyPartner({
      db,
      sender: racingSender,
      coupleId,
      senderId: anaId,
      senderName: 'Ana',
      kind: 'text',
    });

    expect(db.prepare('SELECT token FROM push_tokens WHERE device_id = ?').get(joaoDevice)).toEqual(
      { token: 'token-joao-novo' },
    );
  });

  it('falha de envio é registrada sem conteúdo da mensagem', async () => {
    registerTokens();
    outcome = 'failed';
    const { coupleId, anaId } = coupleOf();
    const logged: string[] = [];

    await notifyPartner({
      db,
      sender,
      coupleId,
      senderId: anaId,
      senderName: 'Ana',
      kind: 'text',
      logError: (message) => logged.push(message),
    });

    expect(logged).toEqual(['falha ao enviar notificação push']);
    expect(logged.join(' ')).not.toContain('Ana enviou');
  });
});
