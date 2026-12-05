-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "SearchStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ERROR', 'COMPLETED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CabinClass" AS ENUM ('ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST');

-- CreateEnum
CREATE TYPE "ProviderStatus" AS ENUM ('AVAILABLE', 'UNAVAILABLE', 'NOT_CONFIGURED', 'ERROR', 'DISABLED');

-- CreateEnum
CREATE TYPE "ProviderCategory" AS ENUM ('COMPARADORES_POPULARES', 'SITES_MENOS_CONHECIDOS', 'ALERTAS_E_PROMOCOES', 'AGENCIAS_E_OTAS', 'COMPANHIAS_AEREAS', 'PROGRAMAS_DE_MILHAS', 'FERRAMENTAS_DE_ROTAS', 'INTERNAL');

-- CreateEnum
CREATE TYPE "SearchRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCESS', 'PARTIAL_SUCCESS', 'FAILED', 'TIMEOUT');

-- CreateEnum
CREATE TYPE "ProviderRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCESS', 'FAILED', 'TIMEOUT', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('PRICE_DROP_PERCENTAGE', 'PRICE_BELOW_TARGET', 'NEW_HISTORICAL_LOW', 'PRICE_BELOW_AVERAGE', 'DEAL_SCORE_ABOVE', 'ANY_DROP');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'WEB_PUSH', 'TELEGRAM', 'WHATSAPP', 'DISCORD');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AirportRole" AS ENUM ('ORIGIN', 'DESTINATION', 'ORIGIN_ALTERNATIVE', 'DESTINATION_ALTERNATIVE');

-- CreateEnum
CREATE TYPE "PriceType" AS ENUM ('CASH', 'AWARD');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "searches" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "departureDate" DATE NOT NULL,
    "returnDate" DATE,
    "flexibleDates" BOOLEAN NOT NULL DEFAULT false,
    "flexibleStartDate" DATE,
    "flexibleEndDate" DATE,
    "cabinClass" "CabinClass" NOT NULL DEFAULT 'ECONOMY',
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "infants" INTEGER NOT NULL DEFAULT 0,
    "directOnly" BOOLEAN NOT NULL DEFAULT false,
    "checkedBaggage" BOOLEAN NOT NULL DEFAULT false,
    "maxStops" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'BRL',
    "targetPrice" DECIMAL(12,2),
    "maxPrice" DECIMAL(12,2),
    "preferredAirlines" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excludedAirlines" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "monitoringEnabled" BOOLEAN NOT NULL DEFAULT true,
    "monitoringInterval" INTEGER NOT NULL DEFAULT 30,
    "status" "SearchStatus" NOT NULL DEFAULT 'ACTIVE',
    "searchHash" TEXT NOT NULL,
    "alertCooldownMinutes" INTEGER NOT NULL DEFAULT 120,
    "alertRules" JSONB NOT NULL DEFAULT '{}',
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "currentLowestPrice" DECIMAL(12,2),
    "historicalLowestPrice" DECIMAL(12,2),
    "averagePrice" DECIMAL(12,2),
    "lastDealScore" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "searches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "search_airports" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "iata" TEXT NOT NULL,
    "role" "AirportRole" NOT NULL,

    CONSTRAINT "search_airports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "search_passengers" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "search_passengers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "providers" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ProviderCategory" NOT NULL,
    "url" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "status" "ProviderStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "capabilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "envKey" TEXT,
    "lastHealthAt" TIMESTAMP(3),
    "lastError" TEXT,
    "avgLatencyMs" INTEGER,
    "successRate" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flights" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "airline" TEXT NOT NULL,
    "flightNumber" TEXT,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "departureDateTime" TIMESTAMP(3) NOT NULL,
    "arrivalDateTime" TIMESTAMP(3),
    "returnDepartureDateTime" TIMESTAMP(3),
    "returnArrivalDateTime" TIMESTAMP(3),
    "durationMinutes" INTEGER,
    "stops" INTEGER NOT NULL DEFAULT 0,
    "cabinClass" "CabinClass" NOT NULL DEFAULT 'ECONOMY',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "flights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flight_offers" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "flightId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "providerSlug" TEXT NOT NULL,
    "priceType" "PriceType" NOT NULL DEFAULT 'CASH',
    "basePrice" DECIMAL(12,2),
    "taxes" DECIMAL(12,2),
    "fees" DECIMAL(12,2),
    "baggagePrice" DECIMAL(12,2),
    "totalPrice" DECIMAL(12,2),
    "currency" TEXT NOT NULL DEFAULT 'BRL',
    "awardMiles" INTEGER,
    "awardTaxes" DECIMAL(12,2),
    "baggageIncluded" BOOLEAN,
    "fareClass" TEXT,
    "bookingUrl" TEXT,
    "dealScore" INTEGER,
    "dealClassification" TEXT,
    "rawResponseHash" TEXT,
    "providerRequestId" TEXT,
    "providerResultId" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "sourceCount" INTEGER NOT NULL DEFAULT 1,
    "isBestPrice" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flight_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_history" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "flightId" TEXT,
    "providerId" TEXT,
    "providerSlug" TEXT NOT NULL,
    "priceType" "PriceType" NOT NULL DEFAULT 'CASH',
    "price" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BRL',
    "availability" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "type" "AlertType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "previousPrice" DECIMAL(12,2),
    "currentPrice" DECIMAL(12,2),
    "dropPercent" DOUBLE PRECISION,
    "dealScore" INTEGER,
    "providerSlug" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "searchId" TEXT,
    "alertId" TEXT,
    "channel" "NotificationChannel" NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "payload" JSONB,
    "idempotencyKey" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "search_runs" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "status" "SearchRunStatus" NOT NULL DEFAULT 'QUEUED',
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "providersTotal" INTEGER NOT NULL DEFAULT 0,
    "providersOk" INTEGER NOT NULL DEFAULT 0,
    "providersFailed" INTEGER NOT NULL DEFAULT 0,
    "resultsCount" INTEGER NOT NULL DEFAULT 0,
    "lowestPrice" DECIMAL(12,2),
    "errorMessage" TEXT,
    "triggeredBy" TEXT NOT NULL DEFAULT 'scheduler',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_runs" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "searchRunId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "status" "ProviderRunStatus" NOT NULL DEFAULT 'QUEUED',
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "resultsCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_events" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "level" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_providerAccountId_key" ON "accounts"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_sessionToken_key" ON "sessions"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "verification_tokens"("identifier", "token");

-- CreateIndex
CREATE INDEX "searches_userId_status_idx" ON "searches"("userId", "status");

-- CreateIndex
CREATE INDEX "searches_searchHash_idx" ON "searches"("searchHash");

-- CreateIndex
CREATE INDEX "searches_monitoringEnabled_nextRunAt_idx" ON "searches"("monitoringEnabled", "nextRunAt");

-- CreateIndex
CREATE INDEX "search_airports_searchId_idx" ON "search_airports"("searchId");

-- CreateIndex
CREATE INDEX "search_passengers_searchId_idx" ON "search_passengers"("searchId");

-- CreateIndex
CREATE UNIQUE INDEX "providers_slug_key" ON "providers"("slug");

-- CreateIndex
CREATE INDEX "flights_searchId_idx" ON "flights"("searchId");

-- CreateIndex
CREATE UNIQUE INDEX "flights_searchId_dedupeKey_key" ON "flights"("searchId", "dedupeKey");

-- CreateIndex
CREATE INDEX "flight_offers_searchId_totalPrice_idx" ON "flight_offers"("searchId", "totalPrice");

-- CreateIndex
CREATE INDEX "flight_offers_searchId_collectedAt_idx" ON "flight_offers"("searchId", "collectedAt");

-- CreateIndex
CREATE INDEX "flight_offers_flightId_idx" ON "flight_offers"("flightId");

-- CreateIndex
CREATE INDEX "price_history_searchId_timestamp_idx" ON "price_history"("searchId", "timestamp");

-- CreateIndex
CREATE INDEX "price_history_flightId_timestamp_idx" ON "price_history"("flightId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "alerts_idempotencyKey_key" ON "alerts"("idempotencyKey");

-- CreateIndex
CREATE INDEX "alerts_searchId_triggeredAt_idx" ON "alerts"("searchId", "triggeredAt");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_idempotencyKey_key" ON "notifications"("idempotencyKey");

-- CreateIndex
CREATE INDEX "notifications_userId_createdAt_idx" ON "notifications"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_status_idx" ON "notifications"("status");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_userId_channel_key" ON "notification_preferences"("userId", "channel");

-- CreateIndex
CREATE INDEX "search_runs_searchId_createdAt_idx" ON "search_runs"("searchId", "createdAt");

-- CreateIndex
CREATE INDEX "provider_runs_providerId_createdAt_idx" ON "provider_runs"("providerId", "createdAt");

-- CreateIndex
CREATE INDEX "provider_runs_searchRunId_idx" ON "provider_runs"("searchRunId");

-- CreateIndex
CREATE INDEX "system_events_event_createdAt_idx" ON "system_events"("event", "createdAt");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "searches" ADD CONSTRAINT "searches_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "search_airports" ADD CONSTRAINT "search_airports_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "search_passengers" ADD CONSTRAINT "search_passengers_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flights" ADD CONSTRAINT "flights_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flight_offers" ADD CONSTRAINT "flight_offers_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flight_offers" ADD CONSTRAINT "flight_offers_flightId_fkey" FOREIGN KEY ("flightId") REFERENCES "flights"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flight_offers" ADD CONSTRAINT "flight_offers_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_flightId_fkey" FOREIGN KEY ("flightId") REFERENCES "flights"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "alerts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "search_runs" ADD CONSTRAINT "search_runs_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_runs" ADD CONSTRAINT "provider_runs_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "searches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_runs" ADD CONSTRAINT "provider_runs_searchRunId_fkey" FOREIGN KEY ("searchRunId") REFERENCES "search_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_runs" ADD CONSTRAINT "provider_runs_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_events" ADD CONSTRAINT "system_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
