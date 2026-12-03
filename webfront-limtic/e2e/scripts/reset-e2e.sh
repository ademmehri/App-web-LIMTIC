#!/usr/bin/env bash
# Remet à zéro l'environnement de test e2e : base limtic_e2e recréée (avec pgvector), fichiers
# téléversés effacés, back relancé avec les données de démonstration.
# Ne touche JAMAIS à la base de travail (research_db).
#
# Usage (Git Bash, depuis la racine du dépôt) :
#   PSQL="/d/Program Files/PostgreSQL18/bin/psql" webfront-limtic/e2e/scripts/reset-e2e.sh [build]
# Prérequis : backendweb-limtic/.env.e2e (copie de .env.example, base limtic_e2e).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
BACK="$ROOT/backendweb-limtic"
PSQL="${PSQL:-psql}"
DB=limtic_e2e

set -a; source "$BACK/.env.e2e"; set +a
case "$DB_URL" in *"/$DB"*) ;; *) echo "DB_URL ne pointe pas sur $DB : arrêt." >&2; exit 1 ;; esac

# Arrêt du back sur :8080 (Windows ou Unix)
if command -v powershell >/dev/null 2>&1; then
  powershell -NoProfile -c "Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id \$_.OwningProcess -Force }" || true
else
  (lsof -ti tcp:8080 | xargs -r kill) || true
fi
sleep 2

export PGPASSWORD="$DB_PASSWORD"
"$PSQL" -U "${DB_USERNAME:-postgres}" -h localhost -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS $DB WITH (FORCE)" -c "CREATE DATABASE $DB"
"$PSQL" -U "${DB_USERNAME:-postgres}" -h localhost -d "$DB" -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS vector"
rm -rf "$BACK/.e2e/uploads"
mkdir -p "$BACK/.e2e"

cd "$BACK"
if [ "${1:-}" = "build" ]; then ./mvnw -q -DskipTests package; fi
APP_DEMO_CHARGER_DONNEES=true nohup java -jar target/ProjetWeb-0.0.1-SNAPSHOT.jar > .e2e/back.log 2>&1 &
for _ in $(seq 1 150); do
  grep -qE "Started ProjetWebApplication|Application run failed" .e2e/back.log 2>/dev/null && break
  sleep 1
done
grep -E "Started ProjetWebApplication|Application run failed" .e2e/back.log
rm -f "$ROOT/webfront-limtic/e2e/.state.json"
