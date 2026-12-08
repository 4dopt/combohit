import Link from "next/link";
import { PaperBoatIcon } from "@/components/icons/paper-boat-icon";
import { BRAND } from "@/lib/brand";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-zinc-50/70 flex flex-col justify-between">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-950"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-950 text-teal-400">
              <PaperBoatIcon className="h-4 w-4" />
            </span>
            <span>{BRAND.name}</span>
          </Link>
          <span className="text-xs text-zinc-500 font-mono">
            {BRAND.portalHost}
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>

      <footer className="border-t border-zinc-200 bg-white py-4 text-center text-xs text-zinc-500">
        &copy; {new Date().getFullYear()} {BRAND.name}. Isolated Managed Cloud,
        PostgreSQL &amp; Business Mail.
      </footer>
    </div>
  );
}
