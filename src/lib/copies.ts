/**
 * Moment d'une copie, lu dans son nom : la date du fichier n'est pas fiable, Windows garde celle de l'original.
 * « atlas-2026-12-24-191245.db » est à l'heure locale, « atlas-avant-remplacement-2026-12-24-18-12-45.db » en UTC.
 */
export function copyDate(name: string): Date | null {
  const m = name.match(/^atlas-(avant-remplacement-)?(\d{4})-(\d\d)-(\d\d)-(\d\d)-?(\d\d)-?(\d\d)\.db$/);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(2).map(Number);
  return m[1] ? new Date(Date.UTC(y, mo - 1, d, h, mi, s)) : new Date(y, mo - 1, d, h, mi, s);
}
