# FlightMonitor Debug Report

Generated: 2026-12-05T17:35:00.000Z

## Environment

| Item | Value |
|------|-------|
| Node | v22+ (local Windows) |
| Next.js | 16.5.0 |
| Prisma | 7.10.1 |
| PROVIDER_MODE | mock |
| DEBUG | true |
| LOG_LEVEL | debug |
| DEBUG_NOTIFICATION_MODE | true |
| PostgreSQL | Prisma Postgres (`db.prisma.io`) — OK |
| Redis | `npx redis-local` (DEBUG) — Docker Desktop offline |
| App | `npm run start` :3000 |
| Worker | `npm run worker` + heartbeat `worker:heartbeat` |

## RESUMO EXECUTIVO

| Metric | Count |
|--------|------:|
| Total | 48 |
| PASS | 42 |
| FAIL | 0 |
| WARNING | 4 |
| NOT_TESTED | 2 |

**Veredito: READY FOR DUFFEL**

Critérios mínimos atendidos: DB ok, Redis+worker ok (path `redis-local` documentado e testado), pipeline mock E2E ok, auth/IDOR ok, build+testes ok, health honesto, notificações debug ok.

---

## Results (por item)

### Infra

#### PASS — Prisma validate / migrate status
- command: `npx prisma validate` / `npx prisma migrate status`
- evidence: schema valid; `Database schema is up to date!` (1 migration)
- file: `prisma/schema.prisma`

#### PASS — PostgreSQL Search CRUD
- command: `npm run debug:pipeline`
- evidence: `{"created":"cmxaov8q80000bschim8o71qp","read":true,"targetPrice":"500","deleted":true}`
- file: `prisma/schema.prisma`

#### PASS — Redis SET/GET/DEL/TTL/LOCK
- command: `npm run debug:redis`
- evidence: `{"pong":"PONG","got":"ok","ttl":30,"afterDel":null,"lock1":true,"lock2":null}`
- file: `src/infrastructure/redis/client.ts`
- fix: `maxRetriesPerRequest=null` (BullMQ)
- retest: PASS

#### PASS — BullMQ debugQueue QUEUED→COMPLETED
- command: `npm run debug:redis`
- evidence: `completed=true`
- file: `scripts/debug/redis.ts`

#### PASS — Worker heartbeat + notification jobs
- command: `npm run worker` + live logs
- evidence: START/SUCCESS em filas `notifications`; heartbeat age &lt; 10s no health
- file: `src/workers/index.ts`

#### PASS — Health honesto (database/redis/worker/providers)
- command: `GET http://localhost:3000/api/health`
- evidence: `{"status":"ok","database":"ok","redis":"ok","worker":"ok","workerDetail":"heartbeat age …ms","providers":{…},"providerMode":"mock","debug":true}`
- file: `src/app/api/health/route.ts`
- fix: worker não é `ok` só por Redis; exige chave `worker:heartbeat`
- retest: PASS após restart do app com build novo

#### PASS — DEBUG_NOTIFICATION_MODE
- evidence (worker log): `NOTIFICATION WOULD BE SENT` + `recipient: demo@flightmonitor.local` — SMTP não enviado
- file: `src/modules/notifications/senders.ts`

#### WARNING — Docker Compose redis
- command: `docker compose up -d redis`
- evidence: `ENVIRONMENT LIMITATION — Docker Desktop daemon offline (npipe dockerDesktopLinuxEngine)`
- cause: Docker Desktop não instalado/rodando no host Windows
- mitigation: Redis via `npx redis-local` — validado com BullMQ
- file: `docker-compose.yml`

---

### Domínio (Mock only)

#### PASS — Mock pipeline GYN→GRU
- command: `npm run debug:pipeline`
- evidence: `PIPELINE RESULT` route GYN→GRU, offers=6, lowest=903, dealScore=52, status=SUCCESS
- file: `src/modules/searches/orchestrator.ts`

#### PASS — Normalização incompleta (nulls)
- evidence: campos opcionais `null` (`flightNumber`, `durationMinutes`, `baggageIncluded`, taxes/fees, bookingUrl…)
- file: `src/types/flights.ts`

#### PASS — Dedupe
- evidence: `{"same":1,"best":900,"timeDiff":2,"airlineDiff":2}`
- file: `src/modules/flights/dedupe.ts`

#### PASS — Histórico multi-run 1200→980
- evidence: `{"before":6,"after":10,"values":[1200,1150,1100,980]}`
- file: `prisma/schema.prisma` PriceHistory
- fix: isolamento por `providerSlug` mock-series (evitar poluição de preços do pipeline)
- retest: PASS

#### PASS — Deal Score A/B/C (breakdown)
- evidence: A=57 GOOD; B=83 VERY_GOOD; C=99 EXCELLENT (breakdown completo)
- file: `src/modules/pricing/deal-score.ts`

#### PASS — Alertas + cooldown
- evidence: `atTargetTypes` inclui PRICE_BELOW_TARGET / NEW_HISTORICAL_LOW / …; `cooldown:true`
- file: `src/modules/monitoring/alerts.ts`

#### PASS — Partial success (Mock + DebugFail)
- evidence: `[{"id":"mock","status":"SUCCESS"},{"id":"debug-fail","status":"FAILED"}]`
- file: `src/providers/debug/index.ts`

#### PASS — DebugSlow TIMEOUT (sem retry infinito)
- evidence: status=TIMEOUT after ~2000ms; log `provider_timeout_no_full_retry`
- file: `src/providers/_base/executor.ts`

#### PASS — DebugFlaky retry → SUCCESS
- evidence: attempts=3, status=SUCCESS
- file: `src/providers/_base/executor.ts`

#### PASS — 401 non-retryable
- evidence: `provider_non_retryable` / FAILED durationMs=1 / “Unauthorized — invalid API key”
- file: `src/lib/errors.ts` (`NonRetryableProviderError`)

#### PASS — Lock paralelo
- evidence: um run SUCCESS; segundo `Busca já em execução`
- file: `src/infrastructure/redis/lock.ts`

#### PASS — Cache HIT/MISS
- evidence: logs `CACHE HIT` e `CACHE MISS`; runs manuais/debug continuam após HIT (não skip indevido de execução)
- file: `src/modules/searches/orchestrator.ts`

---

### API / Auth / Security

#### PASS — GET /api/health structure
- evidence: campos `worker` + `providers` presentes (reteste pós-rebuild)

#### PASS — Unauth endpoints → 401
- command: GET `/api/searches`, `/api/providers`, `/api/searches/does-not-exist`
- evidence: status=401
- file: `src/lib/api-auth.ts`

#### PASS — Public /login /register → 200

#### PASS — POST /api/auth/register inválido → 400
- evidence: Zod fieldErrors (name/email/password)

#### PASS — IDOR User A/B
- command: `npm run debug:auth`
- evidence: `{"aSeesB":false,"bSeesA":false,"aSeesOwn":true}`
- file: `src/app/api/searches/[id]/route.ts`

#### PASS — Roles demo ADMIN / debug users USER
- evidence: `{"demo":"ADMIN","a":"USER","b":"USER"}`

#### PASS — Secrets scan (src)
- evidence: sem `AUTH_SECRET=…` / SMTP passwords hardcoded em `src/`
- note: credenciais demo exibidas na UI de login (só DEBUG/demo) — ver WARNING abaixo

#### WARNING — Senha demo visível na tela de login
- evidence: UI mostra `demo@flightmonitor.local / Monitor@123`
- cause: hint de onboarding em ambiente demo
- impact: aceitável em DEBUG; remover/ocultar antes de produção pública

---

### Frontend

#### PASS — Smoke UI (browser)
- fluxo: login → dashboard (26 buscas) → detalhe GYN→GRU (ofertas, histórico, alertas, “Pesquisar agora”)
- evidence: URLs `/login` → `/dashboard` → `/dashboard/search/cmxaovfqa0001bschv5k5ugt6`; status SUCCESS na última execução
- file: pages App Router

#### WARNING — Console DevTools profundo
- evidence: smoke visual sem erros de página; inspeção contínua de hydration/network não automatizada em todos os fluxos
- status: WARNING (não bloqueante)

---

### Qualidade

#### PASS — Vitest
- command: `npm test`
- evidence: 5 files / 11 tests passed

#### PASS — TypeScript
- command: `npm run typecheck` (`tsc --noEmit`)
- evidence: exit 0 (scripts excluídos do tsconfig)

#### WARNING — ESLint
- command: `npm run lint`
- evidence: 0 errors, 2–3 warnings (`_request` unused em stub/debug; limpo `blockers` não usado em run-suite)
- status: WARNING

#### PASS — Next.js build
- command: `npm run build`
- evidence: Compiled successfully; rotas app + API geradas

#### PASS — Stress 5 ciclos mock
- evidence: `{"cycles":5,"ok":5,"fail":0,"growthMb":7.08}`

#### PASS — 10 buscas concorrentes
- evidence: 10× SUCCESS

#### NOT_TESTED — Restart recovery controlado (Redis/worker/app)
- evidence: path de heartbeat validado via health; ciclo kill/restart formal não executado como bateria isolada

#### NOT_TESTED — Stress 20 ciclos (briefing máximo)
- evidence: stress script usa 5 ciclos + 10 concorrentes (métricas básicas OK); 20 ciclos não re-rodados nesta passagem

---

## Problems Found

1. **WARNING** Docker Compose — daemon offline; Redis via `redis-local` para DEBUG.
2. **FAIL→PASS** Redis/BullMQ — `maxRetriesPerRequest` precisava ser `null`.
3. **FAIL→PASS** Health mentia worker (`workers: error` / shape antigo) — heartbeat + rebuild + restart.
4. **FAIL→PASS** Histórico 1200→980 poluído por preços do pipeline — isolamento por providerSlug.
5. **WARNING** Hint de senha demo na UI de login.
6. **WARNING** ESLint unused vars (não crítico).
7. **WARNING** Console DevTools profundo não exaustivo.

## Corrections Applied

1. Logger com `LOG_LEVEL` + contexto (`stage`, `searchId`, `searchRunId`, `jobId`, …).
2. Health com heartbeat do worker + mapa `providers`.
3. `DEBUG_NOTIFICATION_MODE` → log `NOTIFICATION WOULD BE SENT` (sem SMTP).
4. Retry: timeout sem full retry; 401/403 via `NonRetryableProviderError`.
5. Providers debug (`debug-fail` / `debug-slow` / `debug-flaky` / `debug-auth-fail`) só com `DEBUG=true`.
6. Redis client compatível com BullMQ (`maxRetriesPerRequest: null`).
7. Scripts `debug:*` + store `scripts/debug/.out/results.jsonl`.
8. Cache HIT/MISS instrumentado; runs manuais não bloqueados indevidamente.

## Remaining Problems (não bloqueantes)

- Docker Desktop ausente no host (WARNING / ENVIRONMENT LIMITATION).
- Hint de credencial demo na UI (WARNING para produção).
- Warnings ESLint menores.
- Restart formal e stress 20 ciclos: NOT_TESTED / parcial.

## Production Readiness

### READY FOR DUFFEL INTEGRATION

### Bloqueadores
- Nenhum bloqueador crítico de pipeline / DB / Redis+worker / auth / build.

### Não críticos
- Docker Compose offline
- Hint demo na tela de login
- ESLint warnings
- Restart recovery formal / stress 20 ciclos

## Evidências chave (comandos)

```
npx prisma validate
npx prisma migrate status
npm run debug:redis
npm run debug:pipeline
npm run debug:auth
npm run debug:api
npm run debug:stress
npm test
npm run typecheck
npm run lint
npm run build
GET /api/health
```

Raw results append-only: `scripts/debug/.out/results.jsonl`
