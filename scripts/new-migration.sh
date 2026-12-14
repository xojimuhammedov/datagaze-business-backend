#!/usr/bin/env bash
# Creates a migration from the schema diff without prompting.
# `prisma migrate dev --create-only` stops on data-loss warnings when run non-interactively.
# Usage: npm run db:migration:new -- <name>   then review the SQL and run `npm run db:deploy`.
set -euo pipefail
name="${1:?usage: npm run db:migration:new -- <name>}"
dir="prisma/migrations/$(date -u +%Y%m%d%H%M%S)_${name}"
sql="$(npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script 2>/dev/null | grep -v '^Loaded Prisma')"
if [ -z "$(printf '%s' "$sql" | grep -v '^--' | tr -d '[:space:]')" ]; then
  echo "No schema changes against the database." >&2; exit 1
fi
mkdir -p "$dir"
printf '%s\n' "$sql" > "$dir/migration.sql"
echo "$dir/migration.sql"
