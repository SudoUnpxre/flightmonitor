"use client";

import { useState } from "react";

export function SearchActions({
  searchId,
  monitoringEnabled,
}: {
  searchId: string;
  monitoringEnabled: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function runNow() {
    setBusy(true);
    setMessage("Pesquisando...");
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 55_000);
      const res = await fetch(`/api/searches/${searchId}/run`, {
        method: "POST",
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timeout);

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage(
          typeof data.error === "string"
            ? data.error
            : "Falha ao executar busca",
        );
        return;
      }

      const data = await res.json();
      if (data.queued) {
        setMessage("Busca enfileirada — aguarde alguns segundos e atualize");
        return;
      }

      setMessage("Busca concluída — atualizando...");
      // Hard reload: router.refresh() no free tier às vezes não mostra ofertas novas
      window.location.assign(`/dashboard/search/${searchId}?t=${Date.now()}`);
    } catch (err) {
      const aborted = err instanceof Error && err.name === "AbortError";
      setMessage(
        aborted
          ? "A busca demorou demais. Atualize a página e tente de novo."
          : "Erro de rede ao pesquisar",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleMonitoring() {
    setBusy(true);
    try {
      const endpoint = monitoringEnabled ? "pause" : "resume";
      await fetch(`/api/searches/${searchId}/${endpoint}`, {
        method: "POST",
        cache: "no-store",
      });
      window.location.assign(`/dashboard/search/${searchId}?t=${Date.now()}`);
    } catch {
      setMessage("Não foi possível alterar o monitoramento");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={busy} onClick={runNow} type="button">
          Pesquisar agora
        </button>
        <button className="btn btn-secondary" disabled={busy} onClick={toggleMonitoring} type="button">
          {monitoringEnabled ? "Pausar" : "Retomar"}
        </button>
      </div>
      {message ? <p className="muted pulse-soft text-xs">{message}</p> : null}
    </div>
  );
}
