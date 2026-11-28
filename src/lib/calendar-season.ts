/** The server is authoritative; after December, past doors remain available. */
export function isDoorAvailable(year: number, timeZone: string, day: number, now = new Date()): boolean {
  if (!Number.isInteger(day) || day < 1 || day > 25) return false;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(now);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const today = value('year') * 10000 + value('month') * 100 + value('day');
  return today >= year * 10000 + 1200 + day;
}

export function validSeason(year: unknown, timeZone: unknown): boolean {
  if (!Number.isInteger(year) || (year as number) < 2000 || (year as number) > 2100 || typeof timeZone !== 'string' || timeZone.length > 100) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone }).format(); return true; } catch { return false; }
}
