/** Calcula idade a partir de data ISO (AAAA-MM-DD). */
export function ageFromBirthDate(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (!trimmed) return "";

  const [year, month, day] = trimmed.split("-").map(Number);
  if (!year || !month || !day) return "";

  const birth = new Date(year, month - 1, day);
  if (Number.isNaN(birth.getTime())) return "";

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }

  if (age < 0) return "";
  return String(age);
}
