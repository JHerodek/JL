-- Base do banco. As tabelas de domínio (usuários, mensagens, etc.) entram nas tarefas seguintes.
CREATE TABLE app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
