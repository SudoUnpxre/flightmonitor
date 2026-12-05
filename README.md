# FlightMonitor

Plataforma de **monitoramento inteligente de preços de passagens aéreas** (busca + histórico + Deal Score + alertas 24/7).

## Stack

- Next.js 16 + React + TypeScript + Tailwind
- Prisma 7 + PostgreSQL
- Redis + BullMQ (workers separados)
- Auth.js (credentials)
- Zod, Vitest, Docker Compose

## Subir o ambiente

### 1) Infra

```bash
# Preferencial: Docker Desktop ligado
docker compose up -d postgres redis

# Ou use um DATABASE_URL externo (Prisma Postgres / Neon / etc.)
cp .env.example .env
```

### 2) App

```bash
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

Em outro terminal (com Redis online):

```bash
npm run worker
```

### Conta demo

- Email: `demo@flightmonitor.local`
- Senha: `Monitor@123`

## Providers

Fontes em [`Lista.json`](Lista.json). Em `PROVIDER_MODE=mock` só o **MockFlightProvider** pesquisa. Demais adapters ficam `NOT_CONFIGURED` até haver API/credenciais legítimas — sem scraping/CAPTCHA bypass.

### Duffel (primeiro provider real)

Documentação: [`docs/providers/duffel.md`](docs/providers/duffel.md)

```bash
# .env
DUFFEL_ENABLED=true
DUFFEL_API_TOKEN=seu_token   # nunca commitar
# PROVIDERS_ENABLED=mock,duffel

npm run debug:duffel
npm run debug:duffel-pipeline   # fixture offline → orchestrator/DB
```

Com `DUFFEL_ENABLED=false` a aplicação sobe normalmente; Duffel aparece como `NOT_CONFIGURED`.

## Produção

Guia completo: [`docs/PRODUCTION.md`](docs/PRODUCTION.md)

```bash
npm run production:check
npm run build
# web + worker separados; Redis obrigatório
```

Blueprint Render: [`render.yaml`](render.yaml)

## Scripts

| Script | Descrição |
|--------|-----------|
| `npm run dev` | App web |
| `npm run worker` | Workers BullMQ |
| `npm test` | Testes unitários |
| `npm run db:seed` | Providers + usuário demo |
| `npm run debug:duffel` | Teste controlado Duffel (auth + 1 busca) |
| `npm run debug:duffel-pipeline` | Pipeline fixture Duffel → DB/alerts |
| `npm run production:check` | Checklist de prontidão (secrets/Duffel) |

## API principal

- `POST/GET /api/searches`
- `GET/PATCH/DELETE /api/searches/:id`
- `POST /api/searches/:id/run|pause|resume`
- `GET /api/searches/:id/offers|history|alerts`
- `GET /api/providers`
- `GET /api/health`
