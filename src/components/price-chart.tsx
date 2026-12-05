"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
} from "recharts";

type Point = { timestamp: string; price: number };

export function PriceChart({
  data,
  average,
  min,
  max,
}: {
  data: Point[];
  average?: number | null;
  min?: number | null;
  max?: number | null;
}) {
  const chartData = data.map((d) => ({
    t: new Date(d.timestamp).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }),
    price: d.price,
  }));

  if (chartData.length === 0) {
    return <p className="muted">Sem histórico ainda. Execute uma busca para começar.</p>;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData}>
          <CartesianGrid stroke="#243149" strokeDasharray="3 3" />
          <XAxis dataKey="t" stroke="#93a0b8" tick={{ fontSize: 11 }} />
          <YAxis stroke="#93a0b8" tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
          <Tooltip
            contentStyle={{
              background: "#121a2b",
              border: "1px solid #243149",
              borderRadius: 12,
            }}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="price"
            name="Preço"
            stroke="#3db8ff"
            strokeWidth={2}
            dot={false}
          />
          {average != null ? (
            <ReferenceLine y={average} stroke="#e3b341" strokeDasharray="4 4" label="Média" />
          ) : null}
          {min != null ? (
            <ReferenceLine y={min} stroke="#3ecf8e" strokeDasharray="2 4" label="Mín" />
          ) : null}
          {max != null ? (
            <ReferenceLine y={max} stroke="#ef6b6b" strokeDasharray="2 4" label="Máx" />
          ) : null}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
