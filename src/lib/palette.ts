/**
 * Teintes des catégories. Le nom est enregistré en base, les valeurs vivent dans
 * globals.css (--c-<nom>), avec une version claire et une version sombre.
 */
export const COLORS = [
  "blue", "orange", "aqua", "yellow", "magenta", "green", "violet", "red", "sky", "lime",
  "indigo", "plum", "teal", "peach", "rose", "brown", "olive", "steel", "slate", "stone", "gray",
] as const;
export type ColorName = (typeof COLORS)[number];

export const COLOR_LABELS: Record<ColorName, string> = {
  blue: "Bleu", orange: "Orange", aqua: "Lagon", yellow: "Jaune", magenta: "Magenta", green: "Vert", violet: "Violet", red: "Rouge",
  sky: "Ciel", lime: "Citron vert", indigo: "Indigo", plum: "Prune", teal: "Sarcelle", peach: "Pêche", rose: "Rose", brown: "Brun",
  olive: "Olive", steel: "Acier", slate: "Ardoise", stone: "Pierre", gray: "Gris",
};

const HEX: Record<ColorName, string> = {
  blue: "#257de0", orange: "#f47230", aqua: "#00b894", yellow: "#f2a600", magenta: "#ee7fac", green: "#008a17", violet: "#6a4ce2",
  red: "#ec4647", sky: "#3aa9d8", lime: "#7fae12", indigo: "#4759c9", plum: "#a23f94", teal: "#0b7f86", peach: "#e8946a", rose: "#cf4f7c",
  brown: "#96613a", olive: "#7d7a21", steel: "#5f86a6", slate: "#54647a", stone: "#9a8f7d", gray: "#868d8f",
};

/** Couleur CSS d'une teinte. Les anciennes données contiennent un code #rrggbb, accepté tel quel. */
export const cssColor = (c: string | null | undefined) =>
  !c ? "var(--c-gray)" : c.startsWith("#") ? c : (COLORS as readonly string[]).includes(c) ? `var(--c-${c})` : "var(--c-gray)";

/** Même teinte en valeur fixe, pour le PDF. */
export const hexColor = (c: string) => (c.startsWith("#") ? c : HEX[c as ColorName] ?? HEX.gray);

export function nearestColor(hex: string): ColorName {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "gray";
  const [r, g, b] = rgb(hex);
  let best: ColorName = "gray", min = Infinity;
  for (const c of COLORS) {
    const [x, y, z] = rgb(HEX[c]);
    const d = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2;
    if (d < min) { min = d; best = c; }
  }
  return best;
}
