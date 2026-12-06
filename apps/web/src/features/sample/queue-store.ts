'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { BusinessCategory } from '@qms/types';
import {
  makeQueue,
  sampleOrg,
  type SampleProvider,
  type SessionStatus,
  type Token,
} from './data';

// ponytail: in-memory sample queue shared by every screen in this tab; the queue API replaces it.
type QueueState = {
  tokens: Token[];
  session: SessionStatus;
  breaks: Record<string, boolean>;
};
const stores = new Map<string, QueueState>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function read(key: string, category?: BusinessCategory): QueueState {
  let state = stores.get(key);
  if (!state) {
    const org = sampleOrg(category);
    state = {
      tokens: makeQueue(org, Date.now()),
      session: 'open',
      breaks: Object.fromEntries(org.providers.map((p) => [p.id, p.onBreak])),
    };
    stores.set(key, state);
  }
  return state;
}

export const clock = () =>
  new Date().toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });

export const ordered = (list: Token[]) =>
  [...list].sort(
    (a, b) => Number(!!b.priority) - Number(!!a.priority) || a.n - b.n,
  );

export function useSampleQueue(key: string, category?: BusinessCategory) {
  const state = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => read(key, category),
    () => read(key, category),
  );
  const org = sampleOrg(category);
  const update = useCallback(
    (change: (draft: QueueState) => QueueState) => {
      stores.set(key, change(read(key, category)));
      emit();
    },
    [key, category],
  );
  const withBreak = (p: SampleProvider) => ({
    ...p,
    onBreak: state.breaks[p.id] ?? p.onBreak,
  });
  const [first, ...others] = org.providers;
  const providers: [SampleProvider, ...SampleProvider[]] = [
    withBreak(first),
    ...others.map(withBreak),
  ];
  const waitingFor = (providerId?: string) =>
    ordered(
      state.tokens.filter(
        (t) =>
          t.status === 'waiting' &&
          (!providerId || providerId === 'all' || t.providerId === providerId),
      ),
    );
  const serving = (providerId?: string) =>
    state.tokens.find(
      (t) =>
        (t.status === 'in_service' || t.status === 'called') &&
        (!providerId || providerId === 'all' || t.providerId === providerId),
    );
  const position = (token: Token) =>
    waitingFor(token.providerId).indexOf(token) + 1;
  const providerOf = (token: Token) =>
    providers.find((p) => p.id === token.providerId) ?? providers[0];
  return {
    ...state,
    org,
    providers,
    update,
    waitingFor,
    serving,
    position,
    providerOf,
  };
}

export type SampleQueue = ReturnType<typeof useSampleQueue>;

export function eta(position: number, minutes = 7) {
  if (position <= 1) return 'Under 10 min';
  const low = (position - 1) * minutes;
  return `${low}–${low + Math.max(5, Math.round(minutes * 1.4))} min`;
}

// Re-renders on an interval; returns null until mounted so server and client markup match.
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}

export function elapsed(token: Token, now: number | null) {
  if (!token.startedMs || now === null) return '—';
  const seconds = Math.max(0, Math.floor((now - token.startedMs) / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
