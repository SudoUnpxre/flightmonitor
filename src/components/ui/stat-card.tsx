import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "good" | "bad";
}) {
  return (
    <div className={cn("card fade-up", tone === "good" && "border-[rgba(62,207,142,0.35)]")}>
      <p className="muted text-sm">{label}</p>
      <p
        className={cn(
          "mt-2 text-2xl font-semibold tracking-tight",
          tone === "good" && "text-[var(--success)]",
          tone === "bad" && "text-[var(--danger)]",
        )}
      >
        {value}
      </p>
      {hint ? <p className="muted mt-1 text-xs">{hint}</p> : null}
    </div>
  );
}
