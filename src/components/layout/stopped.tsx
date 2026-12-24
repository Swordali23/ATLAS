"use client";

import * as D from "@radix-ui/react-dialog";
import { LoaderCircle, Power } from "lucide-react";
import * as React from "react";
import { Content } from "@/components/ui/dialog";
import { refresh } from "@/lib/client";

const answers = () => fetch("/api/health", { cache: "no-store" }).then(() => true, () => false);

/** La fenêtre de lancement a été fermée : on le dit avant qu'un clic ne mène à la page d'erreur du navigateur. */
export function StoppedNotice() {
  const [stopped, setStopped] = React.useState(false);
  React.useEffect(() => {
    let alive = true, busy = false, down = false, timer = 0;
    const check = async () => {
      if (busy || document.hidden) return;
      busy = true; window.clearTimeout(timer);
      let ok = await answers();
      // Une seule absence de réponse arrive aussi au réveil de l'ordinateur.
      if (!ok && !down) { await new Promise((r) => setTimeout(r, 500)); ok = await answers(); }
      busy = false;
      if (!alive) return;
      if (ok && down) void refresh();
      down = !ok; setStopped(down);
      timer = window.setTimeout(check, down ? 1500 : 4000);
    };
    void check();
    document.addEventListener("visibilitychange", check); window.addEventListener("focus", check);
    return () => { alive = false; window.clearTimeout(timer); document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, []);
  return (
    <D.Root open={stopped}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[60] animate-fade bg-overlay backdrop-blur-[2px]" />
        <Content onEscapeKeyDown={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()} className="fixed inset-x-4 top-1/2 z-[60] mx-auto max-w-md -translate-y-1/2 rounded-2xl bg-surface p-6 shadow-pop outline-none">
          <Power className="size-7 text-primary" />
          <D.Title className="mt-3 text-xl font-semibold">Atlas est arrêté</D.Title>
          <D.Description className="mt-1 text-muted">Sa fenêtre de lancement a été fermée. Tout ce que vous aviez enregistré est conservé.</D.Description>
          <p className="mt-3">Pour continuer, double-cliquez de nouveau sur <strong className="font-semibold">Atlas</strong> dans son dossier. Cette page reprendra toute seule là où vous en étiez.</p>
          <p className="mt-4 flex items-center gap-2 text-sm text-muted" role="status"><LoaderCircle className="size-4 animate-spin" />En attente d’Atlas</p>
        </Content>
      </D.Portal>
    </D.Root>
  );
}
