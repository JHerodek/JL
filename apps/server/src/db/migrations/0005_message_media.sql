-- Mensagem pode levar uma mídia (foto). Uma mídia pertence a no máximo uma mensagem.
ALTER TABLE messages ADD COLUMN media_id TEXT REFERENCES media(id);

CREATE UNIQUE INDEX messages_media_id ON messages(media_id) WHERE media_id IS NOT NULL;
