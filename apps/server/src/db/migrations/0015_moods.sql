-- Humor do dia (F6-T03): a última escolha de cada pessoa do casal. Sem histórico.
CREATE TABLE moods (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  couple_id TEXT NOT NULL REFERENCES couples(id),
  mood TEXT CHECK (mood IN ('happy', 'calm', 'tired', 'sad', 'excited', 'stressed')),
  updated_at TEXT NOT NULL
);

CREATE INDEX moods_couple ON moods(couple_id);
