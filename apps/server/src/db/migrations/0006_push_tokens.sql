-- Token de push (FCM) de cada aparelho. Um aparelho tem no máximo um token; o token é único.
CREATE TABLE push_tokens (
  device_id TEXT PRIMARY KEY REFERENCES devices(id),
  token TEXT NOT NULL UNIQUE,
  updated_at TEXT NOT NULL
);
