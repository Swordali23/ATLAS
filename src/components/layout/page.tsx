import * as React from "react";
import { cn } from "@/lib/utils";

/** Cadre commun : titre, actions, contenu. */
export function Page({ title, intro, actions, children, wide }: { title: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("mx-auto w-full px-4 pb-28 pt-6 sm:px-8 lg:pb-12 lg:pt-9", wide ? "max-w-7xl" : "max-w-6xl")}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><h1 className="display text-3xl font-semibold leading-tight">{title}</h1>{intro && <p className="mt-0.5 text-muted">{intro}</p>}</div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="space-y-5">{children}</div>
    </div>
  );
}
