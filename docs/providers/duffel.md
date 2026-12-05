# Duffel Flights API

Integração oficial do FlightMonitor com a [Duffel Flights API](https://duffel.com/docs/api/offer-requests) (versão `v2`).

## Configuração

| Variável | Descrição | Default |
|----------|-----------|---------|
| `DUFFEL_ENABLED` | Liga o provider (`true`/`false`) | `false` |
| `DUFFEL_API_TOKEN` | Access token Bearer (dashboard Duffel) | vazio |
| `DUFFEL_ENVIRONMENT` | `test` ou `live` (informativo; o modo vem do token) | `test` |
| `DUFFEL_TIMEOUT_MS` | Timeout HTTP local | `45000` |
| `DUFFEL_CONCURRENCY` | Concorrência sugerida | `1` |
| `DUFFEL_RATE_LIMIT` | Limite local req/60s (live search Duffel ≈ 10/60s) | `10` |
| `DUFFEL_USE_FIXTURE` | Offline fixture DEBUG (sem rede) | `false` |
| `PROVIDERS_ENABLED` | Ex.: `mock,duffel` | — |

Nunca coloque o token no código, frontend, logs ou mensagens de erro.

## Autenticação

```
Authorization: Bearer <DUFFEL_API_TOKEN>
Duffel-Version: v2
Accept: application/json
Content-Type: application/json
```

Endpoint de busca:

`POST https://api.duffel.com/air/offer_requests?return_offers=true&supplier_timeout=<ms>`

## Busca

Mapeamento `FlightSearchRequest` → body Duffel:

- **slices**: 1 (só ida) ou 2 (ida e volta). Sem `returnDate`, não envia volta.
- **passengers**: adultos `{ type: "adult" }`; menores usam `{ age }` (child=8, infant=1 quando só há contagem).
- **cabin_class**: `economy` | `premium_economy` | `business` | `first`
- **max_connections**: `0` se `directOnly`; senão `maxStops` se informado

Campos **não** enviados (não suportados nesta integração): currency no request, baggage filter, flexibleDates, booking URL inventada.

## Normalização

`Offer → slices[] → segments[]` → `NormalizedFlightResult`:

- `stops` = `segments.length - 1` (máximo entre slices)
- `price` = `base_amount`; `taxes` = `tax_amount`; `totalPrice` = `total_amount`; `fees` = `null` (não há campo fees na offer de search)
- `baggageIncluded` = `true/false` só se houver `passengers[].baggages`; senão `null`
- `bookingUrl` = `null` (compra via Orders API, sem deep-link de search)
- `expiresAt` = `expires_at`
- `operatingCarrier` = `operating_carrier.name`

## Erros

| HTTP | Tratamento |
|------|------------|
| 400/422 | `NonRetryableProviderError` |
| 401/403 | `NonRetryableProviderError` (sem retry infinito) |
| 429 | `RetryableProviderError` |
| 5xx | `RetryableProviderError` |
| timeout/rede | `RetryableProviderError` / timeout do executor |

## Rate limit

Limiter local Redis (`duffel:ratelimit:window`) + respeito a 429 da Duffel. Monitoramento real: intervalo mínimo recomendado **5 minutos**.

## Debug

```bash
npm run debug:duffel            # config + auth + 1 busca (se token)
npm run debug:duffel-pipeline   # fixture → orchestrator → DB → score → alerts → 1 job
```

Com `DUFFEL_ENABLED=false` o app sobe normalmente; status `NOT_CONFIGURED`.

## Testes

- `tests/duffel-mapper.test.ts` — request/response offline
- `tests/duffel-errors.test.ts` — mapeamento HTTP
- Fixture: `src/providers/duffel/fixtures/offer-request.json`

## Limitações

- Sem booking URL na fase de search
- Idades default para child/infant quando o modelo só tem contagens
- Sem award / price alerts nativos da Duffel como capability
- Token test vs live depende do token criado no dashboard Duffel
