#!/bin/sh
# Boot do ensaio: cria klieen_app e sobe o Next. O CMD do Dockerfile (produção no master) não chama isto.
# migrate/bootstrap no entrypoint antes do start.
set -eu

DATA_DIR="${KLIEEN_DATA_DIR:-/app/data}"
mkdir -p "$DATA_DIR" \
  "$DATA_DIR/business-assets" \
  "$DATA_DIR/patient-records" \
  "$DATA_DIR/support-attachments" \
  2>/dev/null || echo "docker-entrypoint: aviso — sem escrita em $DATA_DIR (verifique ownership do volume para o usuário node)"

node /app/scripts/bootstrap-db.mjs
exec npm run start
