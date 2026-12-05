import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";

export type TestStatus = "PASS" | "FAIL" | "WARNING" | "NOT_TESTED";

export interface TestResult {
  id: string;
  name: string;
  status: TestStatus;
  command?: string;
  evidence?: string;
  error?: string;
  file?: string;
  cause?: string;
  fix?: string;
  retest?: string;
}

const results: TestResult[] = [];
const STORE_DIR = path.join(process.cwd(), "scripts", "debug", ".out");
const STORE_FILE = path.join(STORE_DIR, "results.jsonl");

function ensureStore() {
  if (!existsSync(STORE_DIR)) mkdirSync(STORE_DIR, { recursive: true });
}

export function clearStore() {
  ensureStore();
  writeFileSync(STORE_FILE, "", "utf8");
  results.length = 0;
}

export function record(result: TestResult) {
  results.push(result);
  ensureStore();
  appendFileSync(STORE_FILE, `${JSON.stringify(result)}\n`, "utf8");
  const icon =
    result.status === "PASS"
      ? "PASS"
      : result.status === "FAIL"
        ? "FAIL"
        : result.status === "WARNING"
          ? "WARN"
          : "SKIP";
  console.log(`\n=== [${icon}] ${result.name} ===`);
  if (result.command) console.log(`command: ${result.command}`);
  if (result.evidence) console.log(`evidence: ${result.evidence}`);
  if (result.error) console.log(`error: ${result.error}`);
  if (result.cause) console.log(`cause: ${result.cause}`);
  if (result.fix) console.log(`fix: ${result.fix}`);
  if (result.retest) console.log(`retest: ${result.retest}`);
}

export function loadStore(): TestResult[] {
  ensureStore();
  if (!existsSync(STORE_FILE)) return [];
  return readFileSync(STORE_FILE, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as TestResult);
}

export function getResults() {
  const fromFile = loadStore();
  // merge unique by id keeping last
  const map = new Map<string, TestResult>();
  for (const r of [...fromFile, ...results]) map.set(r.id, r);
  return [...map.values()];
}

export function summarize(list?: TestResult[]) {
  const data = list ?? getResults();
  return {
    total: data.length,
    PASS: data.filter((r) => r.status === "PASS").length,
    FAIL: data.filter((r) => r.status === "FAIL").length,
    WARNING: data.filter((r) => r.status === "WARNING").length,
    NOT_TESTED: data.filter((r) => r.status === "NOT_TESTED").length,
  };
}

export function resetResults() {
  clearStore();
}
