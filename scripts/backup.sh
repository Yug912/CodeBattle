#!/bin/sh
# Back up the CodeBattle database from the production stack into ./backups (gzip archive).
# Restore:  docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T mongo \
#             mongorestore --archive --gzip --drop < backups/<file>
set -eu
cd "$(dirname "$0")/.."
mkdir -p backups
file="backups/codebattle-$(date -u +%Y%m%d-%H%M%S).archive.gz"
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T mongo mongodump --archive --gzip --db codebattle > "$file"
echo "Saved $file ($(du -h "$file" | cut -f1))"
