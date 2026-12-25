"use client";

import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/client";
import { Notice } from "./basics";
import { Button } from "./button";

/** Rend la main à l'élément d'où la fenêtre a été ouverte. */
export function Content(p: React.ComponentProps<typeof D.Content>) {
  const [opener] = React.useState(() => document.activeElement);
  return <D.Content {...p} onCloseAutoFocus={(e) => { e.preventDefault(); const back = opener?.isConnected && opener !== document.body ? opener : document.getElementById("contenu"); (back as HTMLElement | null)?.focus({ preventScroll: true }); }} />;
}

/** Fenêtre centrée sur ordinateur, panneau qui monte du bas sur téléphone. */
export function Dialog({ open, onOpenChange, title, description, children, className, keepOpen, onEscape }: { onEscape?: () => void; open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; className?: string; keepOpen?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 animate-fade bg-overlay backdrop-blur-[2px]" />
        <Content
          // Sans champ à remplir d’emblée, la fenêtre prend la main : pas la croix de fermeture.
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          onInteractOutside={(e) => { if (keepOpen) e.preventDefault(); }} onEscapeKeyDown={(e) => { if (keepOpen) { e.preventDefault(); onEscape?.(); } }} {...(!description && { "aria-describedby": undefined })} className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] animate-sheet flex-col rounded-t-2xl bg-surface shadow-pop outline-none",
          "sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[88dvh] sm:w-[calc(100%-2rem)] sm:max-w-lg sm:animate-in sm:rounded-2xl", className)}>
          <div className="flex items-start justify-between gap-4 px-5 pb-1 pt-5 sm:px-6">
            <div><D.Title className="text-xl font-semibold">{title}</D.Title>{description && <D.Description className="mt-0.5 text-sm text-muted">{description}</D.Description>}</div>
            <D.Close asChild><Button variant="ghost" size="icon-sm" className="-mr-2 -mt-1" aria-label="Fermer"><X /></Button></D.Close>
          </div>
          {children}
        </Content>
      </D.Portal>
    </D.Root>
  );
}

export const DialogBody = ({ className, ...p }: React.ComponentProps<"div">) => <div className={cn("flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6", className)} {...p} />;
export const DialogFooter = ({ className, ...p }: React.ComponentProps<"div">) => <div className={cn("flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6", className)} {...p} />;

/** Formulaire dans une fenêtre : envoi, attente, erreur affichée au même endroit. */
export function FormDialog({ open, onOpenChange, title, description, submitLabel, onSubmit, children, onDelete, deleteLabel = "Supprimer", canSubmit = true, className }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; submitLabel: string; onSubmit: () => Promise<unknown>;
  children: React.ReactNode; onDelete?: () => void; deleteLabel?: string; canSubmit?: boolean; className?: string;
}) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const confirm = useConfirm();
  // Une saisie commencée ne se perd pas d'un clic à côté, ni avec Échap.
  const [touched, setTouched] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (pending || !canSubmit) return;
    setPending(true); setError(null);
    try { await onSubmit(); onOpenChange(false); } catch (err) { setError(errorMessage(err)); } finally { setPending(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setError(null); onOpenChange(v); }} title={title} description={description} className={className} keepOpen={touched || pending}
      onEscape={() => { if (!pending) confirm({ title: "Fermer sans enregistrer ?", text: "Ce que vous avez saisi sera perdu.", action: "Fermer", run: async () => onOpenChange(false) }); }}>
      <form onChange={() => setTouched(true)} onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
        <DialogBody>{children}{error && <Notice tone="bad"><span role="alert">{error}</span></Notice>}</DialogBody>
        <DialogFooter>
          {onDelete && <Button variant="ghost" className="mr-auto text-bad hover:bg-bad-soft hover:text-bad" onClick={onDelete}>{deleteLabel}</Button>}
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button type="submit" pending={pending} disabled={!canSubmit}>{submitLabel}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

// ─── Confirmation ────────────────────────────────────────────────────────────

interface Ask { title: string; text: React.ReactNode; action: string; run: () => Promise<unknown> }
const ConfirmContext = React.createContext<(a: Ask) => void>(() => {});
export const useConfirm = () => React.useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = React.useState<Ask | null>(null);
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const show = React.useCallback((a: Ask) => { setAsk(a); setError(null); setOpen(true); }, []);
  const run = async () => {
    if (!ask) return;
    setPending(true); setError(null);
    try { await ask.run(); setOpen(false); } catch (e) { setError(errorMessage(e)); } finally { setPending(false); }
  };
  return (
    <ConfirmContext.Provider value={show}>
      {children}
      <Dialog open={open} onOpenChange={setOpen} title={ask?.title ?? ""} className="sm:max-w-md">
        <DialogBody><div className="text-muted">{ask?.text}</div>{error && <Notice tone="bad"><span role="alert">{error}</span></Notice>}</DialogBody>
        <DialogFooter><Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button><Button variant="danger" pending={pending} onClick={run}>{ask?.action}</Button></DialogFooter>
      </Dialog>
    </ConfirmContext.Provider>
  );
}
