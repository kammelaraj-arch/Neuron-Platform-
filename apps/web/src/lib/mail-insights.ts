// Lightweight, client-side signals derived from connected-mail metadata (subject + snippet only).
// Shared by the Inbox stream and the dashboard so the "renewal" detection stays consistent.

import type { MailMessage } from '@/lib/api';

// Subjects/snippets that look like a bill, renewal, policy or due date — surfaced as reminders.
export const RENEWAL_RX = /\b(renew(al|s|ing)?|expir(e|es|ing|y)|due|overdue|invoice|bill|statement|payment|premium|policy)\b/i;

export function isRenewalEmail(m: Pick<MailMessage, 'subject' | 'snippet'>): boolean {
  return RENEWAL_RX.test(`${m.subject} ${m.snippet}`);
}

/** Short, readable sender name from a raw "Name <email>" header. */
export function senderName(from: string): string {
  const m = /^\s*"?([^"<]+?)"?\s*</.exec(from);
  return (m?.[1] || from.replace(/[<>]/g, '').trim() || 'Unknown sender').trim();
}
