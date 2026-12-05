export function formatDeclarationDate(isoDate: string): string {
  if (!isoDate) return "—";
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

/** Ex.: "Manaus, 18/05/2026" (declaração) ou "Cidade 18/04/2026" (receita). */
export function formatCityAndDate(
  city: string,
  isoDate: string,
  separator: string = ", ",
): string {
  const cityTrim = city.trim();
  const date = formatDeclarationDate(isoDate);

  if (cityTrim && date !== "—") return `${cityTrim}${separator}${date}`;
  if (cityTrim) return cityTrim;
  return date;
}
