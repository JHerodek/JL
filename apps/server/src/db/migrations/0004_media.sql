-- Metadados de mídia do casal (foto, áudio e vídeo). O arquivo fica em disco, fora do banco,
-- com o id como nome: o nome original nunca é usado. O id é gerado pelo servidor.
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  uploader_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('image', 'audio', 'video')),
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX media_couple ON media(couple_id);
