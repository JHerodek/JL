-- Mensagens de texto do casal. `seq` dá a ordem de chegada e serve de cursor (`after`).
-- O id é gerado no aparelho; o UNIQUE torna o reenvio idempotente.
CREATE TABLE messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  sender_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT
);

CREATE INDEX messages_couple_seq ON messages(couple_id, seq);
