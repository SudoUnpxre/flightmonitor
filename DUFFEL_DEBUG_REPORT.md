# Duffel Integration Debug Report

Generated: 2026-12-05T17:50:00.000Z

## Environment

| Item | Value |
|------|-------|
| Node / Next | Next.js 16.5.0 |
| PROVIDER_MODE | mock (default; não forçado para live) |
| DUFFEL_ENABLED | false (token ausente no ambiente de debug) |
| DUFFEL_USE_FIXTURE | true nos testes de pipeline |
| PostgreSQL | OK (Prisma Postgres) |
| Redis | OK (`redis-local` / REDIS_URL) |
| Docs oficiais | https://duffel.com/docs/api/offer-requests |

## Duffel Configuration

- Endpoint: `POST https://api.duffel.com/air/offer_requests`
- Headers: `Authorization: Bearer …`, `Duffel-Version: v2`, `Accept/Content-Type: application/json`
- Env: `DUFFEL_API_TOKEN`, `DUFFEL_ENABLED`, `DUFFEL_TIMEOUT_MS`, `DUFFEL_RATE_LIMIT`, `DUFFEL_CONCURRENCY`, `DUFFEL_ENVIRONMENT`
- Allowlist: `PROVIDERS_ENABLED=mock,duffel`
- Código em `src/providers/duffel/` — Mock preservado

## Authentication

| Cenário | Resultado |
|---------|-----------|
| Sem token / `DUFFEL_ENABLED=false` | `NOT_CONFIGURED` — app sobe; `npm run debug:duffel` → SKIPPED |
| Token inválido | mapeado para `NonRetryableProviderError` 401 (sem retry infinito) |
| Ping `GET /air/airlines?limit=1` | usado em `pingDuffelAuth` / healthCheck |

Live auth **não executada** neste ambiente (token não configurado) — esperado.

## Connection

- Client HTTP: `src/providers/duffel/client.ts`
- Timeout local + `supplier_timeout` na query
- Rate limit local Redis `duffel:ratelimit:window` (default 10/60s)

## Search

- Request mapper: slices one-way/round-trip, passengers adult/age, cabin_class, max_connections
- Live search: `npm run debug:duffel` (requer token)
- Offline: fixture `src/providers/duffel/fixtures/offer-request.json`

## Normalization

Unit tests 11/11 PASS (`tests/duffel-mapper.test.ts`):

- Direct, connection (stops=1), round-trip times
- baggage true/false/null
- taxes/base/total from Duffel fields
- `bookingUrl=null`
- `operatingCarrier` preservado
- offers sem slices ignoradas

## Dedupe

Pipeline fixture: 3 offers → 3 groups (`duplicatesCollapsed: 0`) — PASS

## Database

`npm run debug:duffel-pipeline`:

- Offers persistidas: 3 (`providerSlug=duffel`)
- Lowest: R$ 903.50 (LATAM)
- `expiresAt` gravado
- SearchRun: SUCCESS

## Price History

- Pontos com `providerSlug=duffel` (seed 1500/1400 + runs)
- historyPoints ≥ 5 no pipeline DEBUG

## Deal Score

- Calculado no orchestrator (`lastDealScore=52` no run) + recompute debug score 70 GOOD com drop 1500→atual

## Alerts

Persistidos no pipeline: `PRICE_BELOW_TARGET`, `PRICE_BELOW_AVERAGE`  
Avaliação controlada (1500→atual): `PRICE_DROP_PERCENTAGE`, `PRICE_BELOW_TARGET`, `PRICE_BELOW_AVERAGE`

## Worker

- `enqueueSearchRun` único — OK
- `monitoringEnabled=false` (sem loop contínuo / sem spam)
- Intervalo real recomendado: ≥ 5 minutos (documentado)

## Error Handling

| Código | Classe | Teste |
|--------|--------|-------|
| 401/403/400/404 | NonRetryable | PASS |
| 429/5xx | Retryable | PASS |

## Rate Limit

- `DUFFEL_RATE_LIMIT` + Redis window
- 429 → Retryable (executor faz backoff limitado)

## Security

- Token nunca logado (só `set(…xxxx)` / missing)
- Sem token no frontend
- Sem booking URL inventada
- Sem scraping

## Tests

| Suite | Resultado |
|-------|-----------|
| `npm test` | 29 PASS (8 files) |
| `npm run typecheck` | PASS |
| `npm run lint` | 0 errors (2 warnings pré-existentes unused `_request`) |
| `npm run build` | PASS |
| `npm run debug:duffel` | SKIPPED (sem token) — comportamento correto |
| `npm run debug:duffel-pipeline` | PASS |
| mock+duffel parallel | PASS |

## Problems

1. Token live não disponível no ambiente → busca HTTP real não exercitada.
2. Monitoramento contínuo 5 min **não ativado** de propósito (fase controlada).
3. Idades default child=8 / infant=1 quando só há contagens (documentado).

## Corrections

1. Provider Duffel na registry (sem substituir Mock/orchestrator)
2. `operatingCarrier` em `NormalizedFlightResult`
3. `RetryableProviderError` + mapeamento HTTP Duffel
4. Fixture offline + `DUFFEL_USE_FIXTURE` para pipeline
5. UI: provider LIVE, expiração, admin com latência/erro/resultados
6. Docs `docs/providers/duffel.md` + README

## Remaining Issues

- Configurar `DUFFEL_API_TOKEN` + `DUFFEL_ENABLED=true` para validar search live
- Após token: 1–2 ciclos de monitoramento com intervalo ≥ 5 min
- NEW_HISTORICAL_LOW depende do histórico pré-run (parcialmente coberto via drop/target)

## Production Readiness

### READY FOR DEPLOY + REAL PRICE MONITORING (após token)

Código endurecido para produção:

- Clamp de intervalo de monitoramento (≥5 min; ≥30 com Duffel live)
- `DUFFEL_USE_FIXTURE` / `DEBUG` bloqueados em produção
- Health com `production.ready` / `waitingForDuffelToken`
- `npm run production:check` + `docs/PRODUCTION.md` + `render.yaml`

Bloqueador único para **preço live**: configurar `DUFFEL_API_TOKEN` + `DUFFEL_ENABLED=true` nos secrets do host.

```bash
npm run production:check
# com token:
DUFFEL_ENABLED=true DUFFEL_API_TOKEN=... npm run debug:duffel
PROVIDERS_ENABLED=mock,duffel
```
