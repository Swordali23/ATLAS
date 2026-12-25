"use client";

import { CircleCheck, Pencil, Plus, Target } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { IconTile } from "@/components/icon";
import { IconColorPicker } from "@/components/budget/category-dialog";
import { Page } from "@/components/layout/page";
import { Money, useMoney } from "@/components/privacy";
import { Card, Empty, ErrorState, Meter, Skeleton } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/menu";
import { FormDialog, useConfirm } from "@/components/ui/dialog";
import { AmountInput, Field, fromNumber, Input, Select, toNumber } from "@/components/ui/fields";
import { errorMessage, save, useApi } from "@/lib/client";
import { addMonths, currentMonth, formatDay, formatMonth, today } from "@/lib/dates";
import { monthlyNeed } from "@/lib/goals";
import { formatPercent, round2, sum } from "@/lib/money";
import { monthsToGoal } from "@/lib/projection";
import type { AccountDto } from "@/lib/server/wealth";

interface Goal { id: string; name: string; targetAmount: number; currentAmount: number; current: number; after: string[]; deadline: string | null; color: string; icon: string; accountId: string | null; account: { name: string } | null }
interface Goals { items: Goal[]; monthlySavings: number }
interface Draft { name: string; icon: string; color: string; amount?: number }
const IDEAS: Draft[] = [{ name: "Épargne de précaution", icon: "umbrella", color: "blue" }, { name: "Vacances", icon: "plane", color: "aqua" }, { name: "Apport immobilier", icon: "home", color: "magenta" }, { name: "Voiture", icon: "car", color: "orange" }];

export function GoalsPage() {
  const { data, error, mutate } = useApi<Goals>("/api/goals");
  const [dialog, setDialog] = React.useState<{ goal: Goal | null; draft?: Draft } | null>(null);
  const m = useMoney();
  const dated = data?.items.filter((g) => monthlyNeed(g, today()) > 0) ?? [], need = sum(dated.map((g) => monthlyNeed(g, today()))), monthly = data?.monthlySavings ?? 0;
  const intro = [monthly > 0 && `Vous dégagez en moyenne ${m.round(monthly)} par mois.`, dated.length > 1 && `Vos ${dated.length} objectifs datés en demandent ${m.round(need)}${need > monthly && monthly > 0 ? ` : il manque ${m.round(need - monthly)} pour tout tenir` : ""}.`].filter(Boolean).join(" ");
  return (
    <Page title="Objectifs" intro={data?.items.length ? intro || undefined : undefined} actions={!!data?.items.length && <Button onClick={() => setDialog({ goal: null })}><Plus />Nouvel objectif</Button>}>
      {error && !data ? <Card><ErrorState error={error} retry={() => mutate()} /></Card> : !data ? <Skeleton className="h-72 rounded-2xl" /> : !data.items.length ? (
        <Card><Empty icon={Target} title="Pour quoi mettez-vous de côté ?" action={<><Button onClick={() => setDialog({ goal: null })}><Plus />Créer un objectif</Button>{IDEAS.map((i) => <Button key={i.name} variant="secondary" onClick={() => setDialog({ goal: null, draft: i })}>{i.name}</Button>)}</>}>Donnez un montant et une date : Atlas calcule combien mettre de côté chaque mois.</Empty></Card>
      ) : <div className="grid gap-5 md:grid-cols-2">{data.items.map((g) => <GoalCard key={g.id} g={g} monthly={monthly} free={monthly - need} onEdit={() => setDialog({ goal: g })} />)}</div>}
      {dialog && <GoalDialog key={dialog.goal?.id ?? dialog.draft?.name} goal={dialog.goal} draft={dialog.draft} onOpenChange={() => setDialog(null)} />}
    </Page>
  );
}

function GoalCard({ g, monthly, free, onEdit }: { g: Goal; monthly: number; free: number; onEdit: () => void }) {
  const m = useMoney();
  const done = g.current >= g.targetAmount, left = g.targetAmount - g.current, progress = Math.min(1, g.current / g.targetAmount);
  const late = !!g.deadline && g.deadline < today();
  // Sans date : ce qui reste une fois les objectifs datés servis.
  const n = monthsToGoal(g.current, g.targetAmount, free), need = g.deadline ? monthlyNeed(g, today()) : null;
  return (
    <Card className="p-5"><div className="flex items-start gap-3"><IconTile size="lg" icon={g.icon} color={g.color} /><div className="min-w-0 flex-1"><h2 className="line-clamp-2 text-lg font-semibold leading-snug">{g.name}</h2><p className="text-sm text-muted">{g.deadline ? `Pour le ${formatDay(g.deadline)}` : "Sans date limite"}{g.account && `, suivi sur ${g.account.name}`}{g.after.length > 0 && `, après «\u00a0${g.after.join("\u00a0», «\u00a0")}\u00a0»`}</p></div>{!g.account && !done && <AddMoney g={g} />}<Button variant="ghost" size="icon-sm" aria-label={`Modifier ${g.name}`} onClick={onEdit}><Pencil /></Button></div>
      <p className="mt-4 flex items-baseline justify-between gap-3"><span><Money value={g.current} round className="display text-3xl font-semibold" /> <span className="text-muted">sur {m.round(g.targetAmount)}</span></span><strong className="num font-semibold">{formatPercent(progress, { digits: 0 })}</strong></p>
      <Meter className="mt-2 h-3" label={`${g.name} : progression`} value={g.current} max={g.targetAmount} color={`var(--c-${g.color})`} />
      <p className="mt-3 text-muted">{done ? <span className="flex items-center gap-2 font-medium text-good"><CircleCheck className="size-5" />Objectif atteint</span> : late ? `La date est passée, il manque ${m.round(left)}.` : need !== null ? <>Mettez <strong className="font-semibold text-ink">{m.round(need)} par mois</strong> de côté pour y arriver à temps.{monthly > 0 && need > monthly && " C’est plus que ce que vous dégagez en ce moment."}</> : n !== null && n <= 600 ? <>{free < monthly ? "Avec ce qui reste après vos objectifs datés" : "Si vous y consacrez toute votre épargne"}, atteint en <strong className="font-semibold text-ink">{formatMonth(addMonths(currentMonth(), n)).toLowerCase()}</strong>.</> : <>Il reste {m.round(left)} à mettre de côté.</>}</p>
    </Card>
  );
}

/** Mettre de l'argent de côté sans rouvrir l'objectif ni refaire l'addition. */
function AddMoney({ g }: { g: Goal }) {
  const m = useMoney();
  const [open, setOpen] = React.useState(false), [value, setValue] = React.useState(""), [pending, setPending] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = toNumber(value);
    if (!n) return void toast.error("Indiquez un montant.");
    const total = round2(g.currentAmount + n);
    if (total < 0) return void toast.error(`Vous ne pouvez pas retirer plus de ${m.full(g.currentAmount)}.`);
    setPending(true);
    try { await save("PATCH", `/api/goals/${g.id}`, { currentAmount: total }); setOpen(false); toast.success(total >= g.targetAmount ? `${g.name} : objectif atteint` : `${g.name} : ${m.round(total)} de côté`); }
    catch (err) { toast.error(errorMessage(err)); } finally { setPending(false); }
  };
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) setValue(""); }} align="end" className="w-64 p-4" trigger={<Button variant="secondary" size="sm" aria-label={`Ajouter de l’argent à ${g.name}`}><Plus /><span className="hidden sm:inline">Ajouter</span></Button>}>
      <form onSubmit={submit} className="space-y-3"><Field label="Mis de côté" hint="Avec un moins devant pour retirer."><AmountInput autoFocus value={value} onValue={setValue} placeholder="100" /></Field><Button type="submit" className="w-full" pending={pending}>Ajouter à l’objectif</Button></form>
    </Popover>
  );
}

function GoalDialog({ goal, draft, onOpenChange }: { goal: Goal | null; draft?: Draft; onOpenChange: (v: boolean) => void }) {
  const confirm = useConfirm();
  const { data: accounts } = useApi<AccountDto[]>("/api/accounts");
  const [name, setName] = React.useState(goal?.name ?? draft?.name ?? "");
  const [target, setTarget] = React.useState(fromNumber(goal?.targetAmount));
  const [current, setCurrent] = React.useState(fromNumber((goal?.accountId ? goal.current : goal?.currentAmount) || null));
  const [deadline, setDeadline] = React.useState(goal?.deadline ?? "");
  const [account, setAccount] = React.useState(goal?.accountId ?? "none");
  const [icon, setIcon] = React.useState(goal?.icon ?? draft?.icon ?? "target");
  const [color, setColor] = React.useState(goal?.color ?? draft?.color ?? "blue");
  const submit = async () => {
    const amount = toNumber(target);
    if (!name.trim()) throw new Error("Donnez un nom à l’objectif.");
    if (!amount || amount <= 0) throw new Error("Indiquez le montant à atteindre.");
    const c = current.trim() ? toNumber(current) : 0;
    if (c === null || c < 0) throw new Error("Le montant déjà mis de côté n’est pas lisible.");
    await save(goal ? "PATCH" : "POST", goal ? `/api/goals/${goal.id}` : "/api/goals", { name: name.trim(), targetAmount: amount, currentAmount: c, deadline: deadline || null, icon, color, accountId: account === "none" ? null : account });
    toast.success(goal ? "Objectif modifié" : "Objectif créé");
  };
  return (
    <FormDialog open onOpenChange={onOpenChange} title={goal ? "Modifier l’objectif" : "Nouvel objectif"} submitLabel={goal ? "Enregistrer" : "Créer l’objectif"} onSubmit={submit} onDelete={goal ? () => confirm({ title: `Supprimer « ${goal.name} » ?`, text: "Vos comptes et vos opérations ne changent pas.", action: "Supprimer", run: async () => { await save("DELETE", `/api/goals/${goal.id}`); onOpenChange(false); } }) : undefined}>
      <Field label="Nom"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Voyage au Japon" /></Field>
      <div className="grid grid-cols-2 gap-4"><Field label="Montant à atteindre"><AmountInput value={target} onValue={setTarget} /></Field><Field label="Date souhaitée" optional><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field></div>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Suivre le solde de" hint="La progression suit ce compte. À plusieurs sur le même, ils se partagent son solde."><Select value={account} onChange={setAccount} options={[{ value: "none", label: "Aucun compte" }, ...(accounts ?? []).map((a) => ({ value: a.id, label: a.name }))]} /></Field>{account === "none" && <Field label="Déjà mis de côté"><AmountInput value={current} onValue={setCurrent} placeholder="0" /></Field>}</div>
      <IconColorPicker icon={icon} color={color} onIcon={setIcon} onColor={setColor} />
    </FormDialog>
  );
}
