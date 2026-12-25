export type Kind = "expense" | "income";

export interface DefaultCategory { name: string; kind: Kind; icon: string; color: string; isNeutral?: boolean }

const e = (name: string, icon: string, color: string, isNeutral = false): DefaultCategory => ({ name, kind: "expense", icon, color, isNeutral });
const i = (name: string, icon: string, color: string, isNeutral = false): DefaultCategory => ({ name, kind: "income", icon, color, isNeutral });

/** Catégories créées au premier lancement. L'utilisateur peut tout renommer, masquer ou compléter. */
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  e("Logement", "home", "blue"),
  e("Alimentation", "shopping-cart", "green"),
  e("Restaurants", "utensils", "orange"),
  e("Transport", "train", "aqua"),
  e("Voyages", "plane", "sky"),
  e("Shopping", "shopping-bag", "magenta"),
  e("Vêtements", "shirt", "plum"),
  e("Loisirs", "ticket", "violet"),
  e("Sport", "dumbbell", "lime"),
  e("Santé", "heart-pulse", "red"),
  e("Abonnements", "repeat", "indigo"),
  e("Assurances", "shield", "slate"),
  e("Éducation", "graduation-cap", "yellow"),
  e("Enfants", "baby", "peach"),
  e("Animaux", "paw-print", "brown"),
  e("Cadeaux", "gift", "rose"),
  e("Impôts", "landmark", "stone"),
  e("Frais bancaires", "credit-card", "steel"),
  e("Retraits", "banknote", "olive"),
  e("Autre", "tag", "gray"),
  e("Épargne", "piggy-bank", "teal", true),
  e("Virement interne", "arrow-left-right", "gray", true),
  i("Salaire", "briefcase", "green"),
  i("Freelance", "laptop", "aqua"),
  i("Prime", "sparkles", "yellow"),
  i("Allocations", "hand-coins", "blue"),
  i("Remboursement", "undo", "sky"),
  i("Loyer perçu", "key", "orange"),
  i("Dividendes", "trending-up", "violet"),
  i("Intérêts", "percent", "teal"),
  i("Vente", "store", "magenta"),
  i("Autre", "tag", "gray"),
  i("Virement interne", "arrow-left-right", "gray", true),
];

export const FALLBACK_CATEGORY = "Autre";
export const SAVINGS_CATEGORY = "Épargne";
export const TRANSFER_CATEGORY = "Virement interne";
/** Atlas s'appuie sur elles pour ne pas compter l'argent déplacé : on peut les renommer, pas les supprimer. */
export const isBuiltIn = (c: { name: string; slug: string | null }) => c.name === FALLBACK_CATEGORY || c.slug === SAVINGS_CATEGORY || c.slug === TRANSFER_CATEGORY;
