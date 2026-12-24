"use client";

// Stage 1 demo store: all data lives in the browser. Changes are kept in
// localStorage so they survive a page refresh during review, and can be reset
// from Settings. Stage 2 replaces this with the real API and database.

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";
import { createEmptyData, createMockData, EXPENSE_CATEGORIES, MARKET_PURCHASE } from "./mock-data";
import type { CollectionKey, DataState } from "./types";
import { UNITS } from "./format";

const STORAGE_KEY = "rohan-data-v3";
// Entries saved under the old key were cleared on request (Dec 2026); only company
// settings, partners, categories and units carry over. The old key is left as a backup.
const OLD_STORAGE_KEY = "rohan-data-v2";
const SESSION_KEY = "rohan-simple-session-v1";

type Item<K extends CollectionKey> = DataState[K][number];

type Action =
  | { type: "add"; key: CollectionKey; item: { id: string } }
  | { type: "update"; key: CollectionKey; id: string; patch: object }
  | { type: "remove"; key: CollectionKey; id: string }
  | { type: "settings"; patch: Partial<DataState["settings"]> }
  | { type: "replace"; state: DataState };

function reducer(state: DataState, a: Action): DataState {
  switch (a.type) {
    case "add":
      return { ...state, [a.key]: [a.item, ...(state[a.key] as { id: string }[])] };
    case "update":
      return { ...state, [a.key]: (state[a.key] as { id: string }[]).map((r) => (r.id === a.id ? { ...r, ...a.patch } : r)) };
    case "remove":
      return { ...state, [a.key]: (state[a.key] as { id: string }[]).filter((r) => r.id !== a.id) };
    case "settings":
      return { ...state, settings: { ...state.settings, ...a.patch } };
    case "replace":
      return a.state;
  }
}

export interface Session {
  name: string;
  email: string;
}

const DEFAULT_SESSION: Session = { name: "Hamza Raza", email: "hamza@rohanconstruction.pk" };

interface StoreValue {
  data: DataState;
  add: <K extends CollectionKey>(key: K, item: Omit<Item<K>, "id">) => string;
  update: <K extends CollectionKey>(key: K, id: string, patch: Partial<Item<K>>) => void;
  remove: (key: CollectionKey, id: string) => void;
  updateSettings: (patch: Partial<DataState["settings"]>) => void;
  /** Replace all data with an empty start or the sample data. */
  reset: (to?: "empty" | "sample") => void;
  session: Session;
  setSession: (s: Session) => void;
  /** False until saved demo data has been read from the browser. */
  ready: boolean;
}

const StoreContext = createContext<StoreValue | null>(null);

let counter = 0;
export const newId = (prefix = "n") => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

interface Root {
  data: DataState;
  session: Session;
  loaded: boolean;
}

type RootAction = Action | { type: "hydrate"; data?: DataState; session?: Session } | { type: "session"; session: Session };

function rootReducer(state: Root, a: RootAction): Root {
  if (a.type === "hydrate") return { data: a.data ?? state.data, session: a.session ?? state.session, loaded: true };
  if (a.type === "session") return { ...state, session: a.session };
  return { ...state, data: reducer(state.data, a) };
}

function readStorage<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined; // storage unavailable: keep the built-in demo data
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [root, dispatch] = useReducer(rootReducer, undefined, () => ({ data: createEmptyData(), session: DEFAULT_SESSION, loaded: false }));
  const { data, session, loaded } = root;

  useEffect(() => {
    let saved = readStorage<DataState>(STORAGE_KEY);
    if (!saved) {
      const old = readStorage<DataState>(OLD_STORAGE_KEY);
      if (old) {
        const fresh = createEmptyData();
        saved = { ...fresh, partners: old.partners?.length ? old.partners : fresh.partners, settings: { ...fresh.settings, ...old.settings } };
      }
    }
    dispatch({ type: "hydrate", data: saved, session: readStorage<Session>(SESSION_KEY) });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  }, [data, loaded]);

  const setSession = useCallback((s: Session) => {
    dispatch({ type: "session", session: s });
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<StoreValue>(
    () => ({
      data,
      add: (key, item) => {
        const id = newId();
        dispatch({ type: "add", key, item: { ...(item as object), id } });
        return id;
      },
      update: (key, id, patch) => dispatch({ type: "update", key, id, patch: patch as object }),
      remove: (key, id) => dispatch({ type: "remove", key, id }),
      updateSettings: (patch) => dispatch({ type: "settings", patch }),
      reset: (to = "empty") => {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          /* ignore */
        }
        const fresh = to === "sample" ? createMockData() : createEmptyData();
        // Keep the user's own expense categories.
        dispatch({ type: "replace", state: { ...fresh, settings: { ...fresh.settings, expenseCategories: data.settings.expenseCategories, units: data.settings.units } } });
      },
      session,
      setSession,
      ready: loaded,
    }),
    [data, session, setSession, loaded],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const v = useContext(StoreContext);
  if (!v) throw new Error("useStore must be used inside StoreProvider");
  return v;
}

export function useLookup() {
  const { data } = useStore();
  return useMemo(() => {
    const index = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
    return {
      project: index(data.projects),
      vendor: index(data.vendors),
      contractor: index(data.contractors),
      partner: index(data.partners),
    };
  }, [data]);
}

export { STORAGE_KEY, SESSION_KEY };

/** Site expense categories: the user's list (or the built-in one), plus any old category still used by an expense. */
export function useExpenseCategories() {
  const { data } = useStore();
  return useMemo(() => {
    const list = data.settings.expenseCategories ?? [...EXPENSE_CATEGORIES];
    const all = [MARKET_PURCHASE, ...list, ...data.expenses.map((e) => e.category)];
    return [...new Set(all.filter(Boolean))];
  }, [data.settings.expenseCategories, data.expenses]);
}

/** Units for material items: the user's list (or the built-in one), plus any unit already used on an item. */
export function useUnits() {
  const { data } = useStore();
  return useMemo(() => {
    const used = [...data.ledger, ...data.expenses].flatMap((e) => e.items?.map((i) => i.unit) ?? []);
    return [...new Set([...(data.settings.units ?? UNITS), ...used].filter(Boolean))];
  }, [data.settings.units, data.ledger, data.expenses]);
}
