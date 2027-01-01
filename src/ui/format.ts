import { getLang, t } from '../i18n';

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600], ['month', 30 * 24 * 3600], ['week', 7 * 24 * 3600], ['day', 24 * 3600], ['hour', 3600], ['minute', 60],
];

/** "3 days ago", "yesterday", "just now"… */
export function formatRelative(date: Date, now = new Date()): string {
  const seconds = (date.getTime() - now.getTime()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return new Intl.RelativeTimeFormat(getLang(), { numeric: 'auto' }).format(Math.round(seconds / size), unit);
  }
  return t('just now', 'ahora mismo');
}
export const formatDate = (iso: string): string => new Intl.DateTimeFormat(getLang(), { dateStyle: 'long' }).format(new Date(iso));
/** Short, for the map: the year only when it isn't this one. */
export const formatShortDate = (iso: string, now = new Date()): string => {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(getLang(), { day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }).format(date);
};
export const formatDateTime = (iso: string): string => new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
export const formatTime = (ms: number): string => new Intl.DateTimeFormat(getLang(), { hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
export const formatNumber = (n: number | null): string => (n === null ? '–' : new Intl.NumberFormat(getLang(), { useGrouping: true }).format(n));
export const formatUsd = (n: number): string => `${new Intl.NumberFormat(getLang(), { useGrouping: true, minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(n)} USD`;
