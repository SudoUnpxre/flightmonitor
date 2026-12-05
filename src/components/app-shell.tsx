import Link from "next/link";
import { auth, signOut } from "@/lib/auth";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const session = await auth();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[rgba(11,18,32,0.85)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/dashboard" className="text-lg font-semibold tracking-tight">
            Flight<span className="text-[var(--accent)]">Monitor</span>
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            <Link className="muted hover:text-white" href="/dashboard">
              Dashboard
            </Link>
            <Link className="muted hover:text-white" href="/dashboard/melhores">
              Melhores preços
            </Link>
            <Link className="muted hover:text-white" href="/dashboard/new">
              Nova busca
            </Link>
            <Link className="muted hover:text-white" href="/admin">
              Admin
            </Link>
            {session?.user ? (
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/login" });
                }}
              >
                <button className="btn btn-secondary py-2 text-xs" type="submit">
                  Sair
                </button>
              </form>
            ) : (
              <Link className="btn btn-primary py-2 text-xs" href="/login">
                Entrar
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
