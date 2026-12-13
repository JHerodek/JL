-- Listas do casal (F6-T02). Apagar marca `removed` (tombstone) para o outro celular saber
-- da remoção. `updated_at` é o horário do servidor: a última escrita vence.
CREATE TABLE list_items (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  list TEXT NOT NULL CHECK (list IN ('shopping', 'tasks')),
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  removed INTEGER NOT NULL DEFAULT 0 CHECK (removed IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id)
);

CREATE INDEX list_items_couple_list ON list_items(couple_id, list);
