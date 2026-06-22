'use client';

// Share basket — collect individual field values from anywhere in the app (each control shows
// an "add to basket" icon when it has a value) into one basket, then share the selection with
// a person or organisation (e.g. a mortgage broker or bank asking for information) via the
// app, email, text/SMS, WhatsApp, or any installed app (Web Share). The basket holds only what
// the user explicitly adds — nothing is shared without an explicit action.

import { createContext, useCallback, useContext, useMemo, useState } from 'react';

export interface BasketFile { id: string; name: string; mime: string }
// A basket item is either a field/data value, or a DOCUMENT (one or more attached files).
export interface BasketItem { id: string; fieldName: string; label: string; value: string; kind?: 'field' | 'document'; files?: BasketFile[] }

interface ShareBasketCtx {
  items: BasketItem[];
  add: (item: { fieldName: string; label: string; value: string; kind?: 'field' | 'document'; files?: BasketFile[] }) => void;
  remove: (id: string) => void;
  clear: () => void;
  has: (fieldName: string) => boolean;
}

// Safe no-op default so a control rendered outside a provider never crashes.
const noop: ShareBasketCtx = { items: [], add: () => {}, remove: () => {}, clear: () => {}, has: () => false };
const Ctx = createContext<ShareBasketCtx>(noop);

export function useShareBasket(): ShareBasketCtx {
  return useContext(Ctx);
}

export function ShareBasketProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>([]);
  const add = useCallback((item: { fieldName: string; label: string; value: string; kind?: 'field' | 'document'; files?: BasketFile[] }) => {
    setItems((cur) => (cur.some((i) => i.fieldName === item.fieldName)
      ? cur.map((i) => (i.fieldName === item.fieldName ? { ...i, ...item } : i))
      : [...cur, { id: Math.random().toString(36).slice(2, 9), ...item }]));
  }, []);
  const remove = useCallback((id: string) => setItems((c) => c.filter((i) => i.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  const has = useCallback((fieldName: string) => items.some((i) => i.fieldName === fieldName), [items]);
  const ctx = useMemo(() => ({ items, add, remove, clear, has }), [items, add, remove, clear, has]);
  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}
