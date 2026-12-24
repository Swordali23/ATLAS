"use client";

import * as React from "react";
import { Money } from "@/components/privacy";
import { Card, CardHeader, Notice, SwitchRow } from "@/components/ui/basics";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/fields";
import { formatDay } from "@/lib/dates";
import { readStatement, type Cell, type ColumnMapping, type Statement } from "@/lib/import";
import { plural } from "@/lib/text";
import { cn } from "@/lib/utils";

const NONE = "-1";
const show = (c: Cell) => (c instanceof Date ? c.toISOString().slice(0, 10) : c === null || c === undefined ? "" : String(c));

/** Secours pour un format inconnu : on désigne les colonnes, l'aperçu suit. */
export function MappingEditor({ file, table, statement, busy, onApply, onCancel }: { file: string; table: Cell[][]; statement: Statement; busy: boolean; onApply: (m: ColumnMapping, headerIndex: number) => void; onCancel?: () => void }) {
  const width = Math.max(1, ...table.slice(0, 60).map((r) => r.length));
  const guess = Math.max(0, table.findIndex((r) => r.filter((c) => show(c)).length === width));
  const [headerIndex, setHeader] = React.useState(statement.mapping ? statement.headerIndex : guess);
  const m = statement.mapping;
  const [date, setDate] = React.useState(String(m?.date ?? NONE));
  const [label, setLabel] = React.useState(String(m?.label ?? NONE));
  const [split, setSplit] = React.useState(m ? m.amount === null : false);
  const [amount, setAmount] = React.useState(String(m?.amount ?? NONE));
  const [debit, setDebit] = React.useState(String(m?.debit ?? NONE));
  const [credit, setCredit] = React.useState(String(m?.credit ?? NONE));
  const [order, setOrder] = React.useState<"dmy" | "mdy">(m?.dateOrder ?? "dmy");
  const [invert, setInvert] = React.useState(m?.invert ?? false);

  const header = headerIndex >= 0 ? table[headerIndex] ?? [] : [];
  const first = table[headerIndex + 1] ?? [];
  const columns = Array.from({ length: width }, (_, i) => ({ value: String(i), label: show(header[i]) || `Colonne ${i + 1}`, hint: show(first[i]).slice(0, 18) }));
  const ready = date !== NONE && label !== NONE && (split ? debit !== NONE && credit !== NONE : amount !== NONE);
  const mapping: ColumnMapping = {
    date: Number(date), dateFallback: null, label: Number(label), details: m?.details.filter((d) => d !== Number(label)) ?? [], amount: split ? null : Number(amount), debit: split ? Number(debit) : null, credit: split ? Number(credit) : null,
    direction: null, fee: m?.fee ?? null, balance: m?.balance ?? null, currency: m?.currency ?? null, status: m?.status ?? null, dateOrder: order, invert,
  };
  const preview = ready ? readStatement(table, mapping, headerIndex) : null;

  return (
    <Card>
      <CardHeader title="Où sont les informations ?" hint={statement.rows.length ? `Colonnes lues dans ${file}. Corrigez-les si besoin, Atlas s’en souviendra.` : `Atlas n’a pas tout reconnu dans ${file}. Indiquez les colonnes une fois, il s’en souviendra.`} />
      <div className="mx-5 mt-4 overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-sm"><tbody>{table.slice(0, Math.max(8, headerIndex + 4)).map((r, i) => (
          <tr key={i} className={cn("border-b border-line last:border-0", i === headerIndex && "bg-primary-soft font-medium text-primary", i < headerIndex && "opacity-45")}>
            <td className="p-1"><button type="button" onClick={() => setHeader(i === headerIndex ? -1 : i)} aria-pressed={i === headerIndex} className="whitespace-nowrap rounded px-2 py-1 text-xs hover:bg-sunken">{i === headerIndex ? "Titres" : "Titres ici"}</button></td>
            {Array.from({ length: width }, (_, k) => <td key={k} className="max-w-48 truncate whitespace-nowrap px-2 py-1.5">{show(r[k])}</td>)}
          </tr>))}</tbody></table>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Date"><Select value={date === NONE ? "" : date} onChange={setDate} options={columns} /></Field>
        <Field label="Libellé"><Select value={label === NONE ? "" : label} onChange={setLabel} options={columns} /></Field>
        <Field label="Montants"><Select value={split ? "split" : "one"} onChange={(v) => setSplit(v === "split")} options={[{ value: "one", label: "Dans une seule colonne" }, { value: "split", label: "Débit et crédit séparés" }]} /></Field>
        {split ? <div className="grid grid-cols-2 gap-3"><Field label="Débit"><Select value={debit === NONE ? "" : debit} onChange={setDebit} options={columns} /></Field><Field label="Crédit"><Select value={credit === NONE ? "" : credit} onChange={setCredit} options={columns} /></Field></div>
          : <Field label="Montant"><Select value={amount === NONE ? "" : amount} onChange={setAmount} options={columns} /></Field>}
        <Field label="Format des dates"><Select value={order} onChange={setOrder} options={[{ value: "dmy", label: "Jour puis mois (31/12)" }, { value: "mdy", label: "Mois puis jour (12/31)" }]} /></Field>
        {!split && <div className="self-end pb-2"><SwitchRow label="Inverser les signes" hint="Si vos dépenses apparaissent en positif." checked={invert} onChange={setInvert} /></div>}
      </div>
      {preview && <div className="px-5 pb-5">{preview.rows.length ? <><p className="mb-2 text-sm text-muted">{plural(preview.rows.length, "opération lisible", "opérations lisibles")}. Par exemple :</p><ul className="space-y-1">{preview.rows.slice(0, 3).map((r) => <li key={r.line} className="flex gap-3 text-sm"><span className="num text-muted">{formatDay(r.date)}</span><span className="min-w-0 flex-1 truncate">{r.label}</span><Money value={r.amount} sign tone /></li>)}</ul></> : <Notice tone="warn">Aucune opération lisible avec ces colonnes.</Notice>}</div>}
      <div className="flex justify-end gap-2 border-t border-line px-5 py-4">{onCancel && <Button variant="secondary" onClick={onCancel}>Annuler</Button>}<Button pending={busy} disabled={!preview?.rows.length} onClick={() => onApply(mapping, headerIndex)}>Utiliser ces colonnes</Button></div>
    </Card>
  );
}
