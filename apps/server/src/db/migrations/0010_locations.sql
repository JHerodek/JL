-- Última posição de cada pessoa do casal (F5-T02). Sem histórico: cada envio sobrescreve a linha
-- da pessoa (decisão registrada no plano; privacy.md).
CREATE TABLE locations (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  couple_id TEXT NOT NULL REFERENCES couples(id),
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_m REAL,
  taken_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX locations_couple ON locations(couple_id);
