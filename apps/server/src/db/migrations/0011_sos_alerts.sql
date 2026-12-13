-- Alertas de SOS (F5-T04). Um alerta ativo por pessoa: disparo repetido reaproveita o ativo.
-- Guarda só a posição mais recente do alerta; não há histórico de trajeto (privacy.md).
CREATE TABLE sos_alerts (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('active', 'resolved')),
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy_m REAL,
  taken_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE UNIQUE INDEX sos_one_active_per_user ON sos_alerts(user_id) WHERE status = 'active';
CREATE INDEX sos_alerts_couple ON sos_alerts(couple_id);
