/** Kept free of UI imports so that services can use it. */
export function clock(hour: number, minute: number, h24: boolean): string {
  const m = String(minute).padStart(2, '0');
  return h24 ? `${String(hour).padStart(2, '0')}:${m}` : `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
}
