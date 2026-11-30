# Finora — Database Backup & Recovery Guide

## 1. Local Docker PostgreSQL Backup

Create a consistent logical backup (`pg_dump`) without stopping the database:

```bash
mkdir -p backups
docker compose exec -T postgres pg_dump -U finora -d finora_dev --format=custom > backups/finora_$(date +%Y%m%d_%H%M%S).dump
```

Or plain SQL:

```bash
docker compose exec -T postgres pg_dump -U finora -d finora_dev > backups/finora_$(date +%Y%m%d_%H%M%S).sql
```

## 2. Restore from Backup

Verify the target database before restoring. To restore into a clean database:

```bash
docker compose exec -T postgres pg_restore -U finora -d finora_dev --clean --if-exists < backups/finora_YYYYMMDD_HHMMSS.dump
```

## 3. Migration Safety Rules

- Never run `DROP`, `TRUNCATE`, or `docker compose down -v` against a database containing investor data.
- Always generate additive Drizzle migrations (`npm run db:generate -w apps/api`) and inspect the SQL in `apps/api/drizzle/` before running `npm run db:migrate -w apps/api`.
- Re-run `npm run db:seed -w apps/api` only for initial demo setup (it is idempotent and skips existing records).
