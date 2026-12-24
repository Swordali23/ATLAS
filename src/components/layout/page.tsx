import * as React from "react";

/** Cadre commun : titre, actions, contenu. */
export function Page({ title, intro, actions, children }: { title: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-8 lg:pb-12 lg:pt-9">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><h1 className="display text-3xl font-semibold leading-tight">{title}</h1>{intro && <p className="mt-0.5 text-muted">{intro}</p>}</div>
        {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
      </header>
      <div className="space-y-5">{children}</div>
    </div>
  );
}
