# FlightMonitor — Go-live / Produção

## Pré-requisitos

1. PostgreSQL gerenciado (Prisma Postgres, Neon, Render Postgres, etc.)
2. Redis persistente (obrigatório para BullMQ + worker heartbeat)
3. Dois processos: **web** (`npm run start`) e **worker** (`npm run worker`)
4. Segredos fortes (`AUTH_SECRET` ≥ 32 chars)

## Variáveis mínimas

```bash
NODE_ENV=production
DATABASE_URL=...
REDIS_URL=...
AUTH_SECRET=...          # forte, único
AUTH_URL=https://seu-dominio
NEXTAUTH_URL=https://seu-dominio
APP_URL=https://seu-dominio

PROVIDER_MODE=mock
# Após validar Duffel:
# DUFFEL_ENABLED=true
# DUFFEL_API_TOKEN=...
# DUFFEL_ENVIRONMENT=live   # ou test
# PROVIDERS_ENABLED=mock,duffel

DEBUG=false
DEBUG_NOTIFICATION_MODE=false
DUFFEL_USE_FIXTURE=false
LOG_LEVEL=info

MONITORING_MIN_INTERVAL_MINUTES=30   # recomendado com Duffel live
DUFFEL_RATE_LIMIT=10
DUFFEL_TIMEOUT_MS=45000
```

SMTP opcional para e-mail real (`SMTP_*`).

## Checklist antes do go-live

```bash
npm run production:check
npm test
npm run typecheck
npm run lint
npm run build
npx prisma migrate deploy
npm run db:seed          # providers + admin demo (troque a senha demo em produção)
```

Com token Duffel:

```bash
DUFFEL_ENABLED=true DUFFEL_API_TOKEN=... npm run debug:duffel
```

Só depois ative monitoramento contínuo (intervalo ≥ 30 min recomendado).

## Deploy (Docker Compose)

```bash
docker compose up -d postgres redis
# configure .env de produção
docker compose up -d --build app worker
```

- App escuta `0.0.0.0:$PORT`
- Worker deve rodar como serviço separado (não use filesystem efêmero para estado)

## Deploy (Render)

Use [`render.yaml`](../render.yaml):

- Web Service → `npm run start`
- Background Worker → `npm run worker`
- Redis + Postgres managed
- Defina secrets no dashboard (nunca no git)

## Segurança

- Nunca commitar `DUFFEL_API_TOKEN` / `AUTH_SECRET` / SMTP
- `DUFFEL_USE_FIXTURE` e `DEBUG=true` são bloqueados/alertados em produção
- Intervalo de monitoramento é clampado (mínimo 5 min; 30 min com Duffel live)
- Health: `GET /api/health` → `production.ready` / `waitingForDuffelToken`

## Após o primeiro deploy

1. Login admin (altere a senha demo)
2. `/admin/providers` → Duffel `CONFIGURED`/`AVAILABLE` sem token visível
3. Criar 1 busca GYN→GRU, rodar manualmente
4. Confirmar ofertas + `expiresAt` + Deal Score
5. Só então ligar monitoramento
