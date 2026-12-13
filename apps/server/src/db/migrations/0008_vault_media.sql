-- Mídia cifrada da área +18. O servidor guarda só bytes opacos (o nonce e o tipo ficam
-- dentro do texto cifrado da mensagem), em pasta separada da mídia comum.
CREATE TABLE vault_media (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL REFERENCES couples(id),
  uploader_id TEXT NOT NULL REFERENCES users(id),
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX vault_media_couple ON vault_media(couple_id);
