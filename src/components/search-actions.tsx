"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SearchActions({
  searchId,
  monitoringEnabled,
}: {
  searchId: string;
  monitoringEnabled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function runNow() {
    setBusy(true);
    setMessage("Pesquisando...");
    const res = await fetch(`/api/searches/${searchId}/run`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      setMessage("Falha ao executar busca");
      return;
    }
    const data = await res.json();
    setMessage(
      data.queued
        ? "Busca enfileirada — aguarde o worker"
        : data.inline
          ? "Busca concluída (execução imediata)"
          : "Busca concluída",
    );
    router.refresh();
  }

  async function toggleMonitoring() {
    setBusy(true);
    const endpoint = monitoringEnabled ? "pause" : "resume";
    await fetch(`/api/searches/${searchId}/${endpoint}`, { method: "POST" });
    setBusy(false);
    router.refresh();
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
