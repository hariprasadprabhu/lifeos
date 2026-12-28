export function localDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function monthKey(date = new Date()): string {
  return localDate(date).slice(0, 7);
}

export function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function daysInMonth(date = new Date()): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function monthRange(date = new Date()): [string, string] {
  const prefix = monthKey(date);
  return [`${prefix}-01`, localDate(new Date(date.getFullYear(), date.getMonth() + 1, 0))];
}
