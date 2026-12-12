#!/usr/bin/env bash
# Backup do LJ: copia o SQLite (pela API de backup do better-sqlite3, consistente com o servidor
# rodando) e a mídia, se existir, para uma pasta com a data. Mantém só os últimos N backups.
# Rode na máquina do servidor, dentro de deploy/. Depois, copie a pasta para FORA da máquina.
#   KEEP_BACKUPS=14 BACKUP_DIR=./backups ./backup.sh
set -euo pipefail

cd "$(dirname "$0")"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${KEEP_BACKUPS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
DEST="${BACKUP_DIR}/${STAMP}"
COMPOSE=(docker compose -f docker-compose.yml)

mkdir -p "$DEST"

"${COMPOSE[@]}" exec -T server node -e '
  const Database = require("better-sqlite3");
  const db = new Database(process.env.DATABASE_PATH, { readonly: true, fileMustExist: true });
  db.backup("/tmp/lj-backup.db").then(() => db.close()).catch((error) => {
    console.error("falha no backup do SQLite:", error.message);
    process.exit(1);
  });
'
"${COMPOSE[@]}" cp server:/tmp/lj-backup.db "${DEST}/lj.db"
"${COMPOSE[@]}" exec -T server rm -f /tmp/lj-backup.db

# Mídia: se existir /data/media no volume, vai junto (a F2 confirma esse caminho).
if "${COMPOSE[@]}" exec -T server sh -c 'test -d /data/media'; then
  "${COMPOSE[@]}" exec -T server sh -c 'tar -C /data -cf - media' | gzip > "${DEST}/media.tar.gz"
fi

# Mantém só os KEEP backups mais recentes.
ls -1dt "${BACKUP_DIR}"/*/ 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -rf --

echo "Backup gravado em ${DEST}"
ls -lh "${DEST}"
