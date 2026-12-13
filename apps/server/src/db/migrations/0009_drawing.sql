-- Traços do desenho ao vivo. O desenho atual é o conjunto de traços do casal; "limpar" apaga
-- as linhas. Cada traço guarda o JSON de cor, espessura e pontos. seq dá a ordem de desenho.
CREATE TABLE drawing_strokes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  sender_id TEXT NOT NULL REFERENCES users(id),
  stroke TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX drawing_strokes_couple_seq ON drawing_strokes(couple_id, seq);
