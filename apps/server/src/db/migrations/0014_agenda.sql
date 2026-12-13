-- Agenda do casal (F6-T04): compromissos com o minuto do lembrete. Os dois celulares leem a mesma
-- lista e agendam o lembrete local de cada um.
CREATE TABLE appointments (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  title TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  remind_before_min INTEGER NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX appointments_couple_starts ON appointments(couple_id, starts_at);
