-- Mensagens da área +18. O servidor guarda só o envelope cifrado (JSON), nunca o texto puro.
-- Mesmo formato de `messages`: seq dá a ordem e serve de cursor; o id vem do aparelho.
CREATE TABLE vault_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  sender_id TEXT NOT NULL REFERENCES users(id),
  envelope TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX vault_messages_couple_seq ON vault_messages(couple_id, seq);
