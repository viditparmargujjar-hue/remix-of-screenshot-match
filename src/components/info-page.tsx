import type { ReactNode } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";

export function InfoPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-studio-canvas text-studio-ink">
      <header className="border-b border-studio-line bg-studio-paper">
        <div className="mx-auto flex h-[68px] max-w-5xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3 font-semibold text-studio-ink">
            <span className="brand-mark"><Sparkles className="size-[19px]" /></span>
            <span>AI Watermark Remover</span>
          </Link>
          <Button asChild type="button" variant="outline" className="h-9 rounded-xl border-studio-line text-xs font-semibold">
            <Link to="/"><ArrowLeft className="size-3.5" /> Back to workspace</Link>
          </Button>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
        <p className="eyebrow mb-3">{eyebrow}</p>
        <h1 className="max-w-3xl font-serif text-[38px] leading-tight text-studio-ink sm:text-[46px]">{title}</h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-studio-muted">{intro}</p>
        <div className="mt-10 max-w-3xl space-y-8 border-t border-studio-line pt-8">{children}</div>
      </div>
      <footer className="border-t border-studio-line bg-studio-paper">
        <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-3 px-5 py-4 text-[11px] text-studio-muted sm:px-8">
          <span>Use only images you own or have permission to edit.</span>
          <nav className="flex gap-4" aria-label="Legal and contact links">
            <Link to="/contact" className="hover:text-studio-ink">Contact</Link>
            <Link to="/privacy" className="hover:text-studio-ink">Privacy</Link>
            <Link to="/terms" className="hover:text-studio-ink">Terms</Link>
            <Link to="/settings" className="hover:text-studio-ink">Settings</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}

export function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-studio-line pb-6 last:border-0">
      <h2 className="text-sm font-semibold text-studio-ink">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-6 text-studio-muted">{children}</div>
    </section>
  );
}