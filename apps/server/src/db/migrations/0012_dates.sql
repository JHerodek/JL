-- Datas do casal (F6-T01): o dia de início (uma por casal) e as datas especiais, que se repetem
-- todo ano. Os dois celulares leem a mesma lista (não é configuração local do aparelho).
CREATE TABLE couple_start_dates (
  couple_id TEXT PRIMARY KEY REFERENCES couples(id),
  started_on TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE special_dates (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  label TEXT NOT NULL,
  on_date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX special_dates_couple ON special_dates(couple_id);
