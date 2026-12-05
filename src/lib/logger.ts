type LogLevel = "debug" | "info" | "warn" | "error";

export type LogContext = {
  stage?: string;
  requestId?: string;
  searchId?: string;
  searchRunId?: string;
  jobId?: string;
  providerRunId?: string;
  provider?: string;
  [key: string]: unknown;
};

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEYS = [
  "password",
  "passwordHash",
  "token",
  "secret",
  "apiKey",
  "authorization",
  "access_token",
  "refresh_token",
  "DATABASE_URL",
  "AUTH_SECRET",
];

function currentMinLevel(): LogLevel {
  const raw = (process.env.LOG_LEVEL ?? (process.env.DEBUG === "true" ? "debug" : "info")).toLowerCase();
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") return raw;
  return "info";
}

function shouldLog(level: LogLevel): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER[currentMinLevel()];
}

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitize);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      if (SENSITIVE_KEYS.some((s) => key.toLowerCase().includes(s.toLowerCase()))) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitize(nested);
      }
    }
    return out;
  }
  return value;
}

function write(level: LogLevel, event: string, payload?: LogContext) {
  if (!shouldLog(level)) return;

  const stage = payload?.stage ? String(payload.stage).toUpperCase() : undefined;
  const entry = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...(stage ? { stage } : {}),
    ...(payload ? (sanitize(payload) as Record<string, unknown>) : {}),
  };

  const prefix = stage ? `[${stage}]` : "[LOG]";
  const line = `${prefix} ${JSON.stringify(entry)}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (event: string, payload?: LogContext) => write("debug", event, payload),
  info: (event: string, payload?: LogContext) => write("info", event, payload),
  warn: (event: string, payload?: LogContext) => write("warn", event, payload),
  error: (event: string, payload?: LogContext) => write("error", event, payload),
};
