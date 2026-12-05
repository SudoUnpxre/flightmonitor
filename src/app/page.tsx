import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(61,184,255,0.2),transparent_40%),radial-gradient(circle_at_80%_10%,rgba(31,157,122,0.18),transparent_35%)]" />
      <div className="relative mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
        <p className="fade-up text-sm uppercase tracking-[0.25em] text-[var(--accent-2)]">
          FlightMonitor
        </p>
        <h1 className="fade-up mt-4 max-w-3xl text-5xl font-semibold leading-tight tracking-tight md:text-6xl">
          Monitore passagens 24/7 até achar o preço certo.
        </h1>
        <p className="fade-up muted mt-5 max-w-xl text-lg">
          Cadastre a rota uma vez. O sistema pesquisa, guarda histórico, calcula Deal Score e avisa
          quando vale a pena.
        </p>
        <div className="fade-up mt-8 flex flex-wrap gap-3">
          <Link href="/login" className="btn btn-primary">
            Entrar
          </Link>
          <Link href="/register" className="btn btn-secondary">
            Criar conta
          </Link>
        </div>
      </div>
    </div>
  );
}
