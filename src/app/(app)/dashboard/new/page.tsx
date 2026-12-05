"use client";

import { FormEvent, useState } from "react";

export default function NewSearchPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);

    const payload = {
      origin: String(form.get("origin")),
      destination: String(form.get("destination")),
      departureDate: String(form.get("departureDate")),
      returnDate: String(form.get("returnDate") || "") || null,
      adults: Number(form.get("adults") || 1),
      children: Number(form.get("children") || 0),
      infants: Number(form.get("infants") || 0),
      cabinClass: String(form.get("cabinClass") || "ECONOMY"),
      directOnly: form.get("directOnly") === "on",
      checkedBaggage: form.get("checkedBaggage") === "on",
      currency: "BRL",
      targetPrice: form.get("targetPrice")
        ? Number(form.get("targetPrice"))
        : null,
      maxPrice: form.get("maxPrice") ? Number(form.get("maxPrice")) : null,
      monitoringEnabled: form.get("monitoringEnabled") === "on",
      monitoringInterval: Number(form.get("monitoringInterval") || 30),
      originAlternatives: String(form.get("originAlternatives") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      destinationAlternatives: String(form.get("destinationAlternatives") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      alertRules: {
        dropPercent10: form.get("dropPercent10") === "on",
        dropPercent20: form.get("dropPercent20") === "on",
        newHistoricalLow: form.get("newHistoricalLow") === "on",
        belowTarget: form.get("belowTarget") === "on",
        dealScoreAbove90: form.get("dealScoreAbove90") === "on",
        anyDrop: form.get("anyDrop") === "on",
      },
    };

    const res = await fetch("/api/searches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Falha ao criar busca");
      return;
    }
    const data = await res.json();
    // Hard navigation: garante ver ofertas após busca inline no create
    window.location.assign(`/dashboard/search/${data.search.id}`);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl font-semibold">Nova busca</h1>
      <p className="muted">Cadastre a rota e deixe o monitoramento trabalhar.</p>
      <form onSubmit={onSubmit} className="card grid gap-4 md:grid-cols-2">
        <div className="field">
          <label htmlFor="origin">Origem (IATA)</label>
          <input id="origin" name="origin" defaultValue="GYN" required maxLength={3} />
        </div>
        <div className="field">
          <label htmlFor="destination">Destino (IATA)</label>
          <input id="destination" name="destination" defaultValue="GRU" required maxLength={3} />
        </div>
        <div className="field">
          <label htmlFor="departureDate">Data ida</label>
          <input id="departureDate" name="departureDate" type="date" defaultValue="2027-02-10" required />
        </div>
        <div className="field">
          <label htmlFor="returnDate">Data volta</label>
          <input id="returnDate" name="returnDate" type="date" defaultValue="2027-02-20" />
        </div>
        <div className="field">
          <label htmlFor="adults">Adultos</label>
          <input id="adults" name="adults" type="number" min={1} max={9} defaultValue={1} />
        </div>
        <div className="field">
          <label htmlFor="cabinClass">Classe</label>
          <select id="cabinClass" name="cabinClass" defaultValue="ECONOMY">
            <option value="ECONOMY">Econômica</option>
            <option value="PREMIUM_ECONOMY">Premium Economy</option>
            <option value="BUSINESS">Executiva</option>
            <option value="FIRST">Primeira</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="targetPrice">Preço alvo (R$)</label>
          <input id="targetPrice" name="targetPrice" type="number" step="0.01" defaultValue={1000} />
        </div>
        <div className="field">
          <label htmlFor="maxPrice">Preço máximo (R$)</label>
          <input id="maxPrice" name="maxPrice" type="number" step="0.01" defaultValue={1200} />
        </div>
        <div className="field">
          <label htmlFor="monitoringInterval">Intervalo</label>
          <select id="monitoringInterval" name="monitoringInterval" defaultValue="30">
            <option value="15">15 min</option>
            <option value="30">30 min</option>
            <option value="60">1 hora</option>
            <option value="180">3 horas</option>
            <option value="360">6 horas</option>
            <option value="720">12 horas</option>
            <option value="1440">24 horas</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="originAlternatives">Origens alternativas</label>
          <input id="originAlternatives" name="originAlternatives" placeholder="BSB,UDI" />
        </div>
        <div className="field md:col-span-2">
          <label htmlFor="destinationAlternatives">Destinos alternativos</label>
          <input id="destinationAlternatives" name="destinationAlternatives" placeholder="CGH,VCP" />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input name="directOnly" type="checkbox" /> Somente voos diretos
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input name="checkedBaggage" type="checkbox" /> Com bagagem
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input name="monitoringEnabled" type="checkbox" defaultChecked /> Monitoramento ativo
        </label>

        <div className="md:col-span-2">
          <p className="mb-2 text-sm font-medium">Alertas</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm">
              <input name="anyDrop" type="checkbox" /> Qualquer queda
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input name="dropPercent10" type="checkbox" defaultChecked /> Queda &gt; 10%
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input name="dropPercent20" type="checkbox" defaultChecked /> Queda &gt; 20%
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input name="newHistoricalLow" type="checkbox" defaultChecked /> Novo menor preço
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input name="belowTarget" type="checkbox" defaultChecked /> Abaixo do preço alvo
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input name="dealScoreAbove90" type="checkbox" defaultChecked /> Deal Score ≥ 90
            </label>
          </div>
        </div>

        {error ? <p className="md:col-span-2 text-sm text-[var(--danger)]">{error}</p> : null}
        <button className="btn btn-primary md:col-span-2" disabled={loading} type="submit">
          {loading ? "Criando e pesquisando..." : "Criar e pesquisar"}
        </button>
      </form>
    </div>
  );
}
