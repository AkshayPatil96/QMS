import type { ApiError as ApiErrorBody, Page } from '@qms/types';

const baseUrl = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly requestId?: string;

  constructor(status: number, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = requestId;
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  headers?: HeadersInit;
  refresh?: false;
};

let refreshInFlight: Promise<boolean> | undefined;
let refreshRevision = 0;
let sessionRevision = 0;

function request(
  path: string,
  { method, body, signal, headers }: Options = {},
  credentials: RequestCredentials = 'include',
) {
  const requestHeaders = new Headers(headers);
  if (body !== undefined)
    requestHeaders.set('Content-Type', 'application/json');
  return fetch(baseUrl + path, {
    method,
    signal,
    credentials,
    cache: 'no-store',
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function withSessionLock<T>(run: () => Promise<T>): Promise<T> {
  return typeof navigator !== 'undefined' && navigator.locks
    ? await navigator.locks.request('qms-cookie-session', run)
    : run();
}

async function read<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error: ApiErrorBody | undefined = await response
      .json()
      .catch(() => undefined);
    const message = Array.isArray(error?.message)
      ? error.message.join('. ')
      : error?.message;
    throw new ApiError(
      response.status,
      message || 'The request could not be completed.',
      error?.requestId,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

function renewSession(revision: number) {
  refreshInFlight ??= withSessionLock(async () => {
    if (revision !== sessionRevision) return false;
    // A different tab may already have refreshed the shared cookies.
    const current = await request('/auth/me');
    if (current.ok) {
      refreshRevision += 1;
      return true;
    }
    if (current.status !== 401) await read(current);
    const response = await request('/auth/refresh', { method: 'POST' });
    if (response.status === 401) {
      window.dispatchEvent(new Event('qms-session-ended'));
      return false;
    }
    await read(response);
    refreshRevision += 1;
    return true;
  }).finally(() => {
    refreshInFlight = undefined;
  });
  return refreshInFlight;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const session = sessionRevision;
  const refresh = refreshRevision;
  let response = await request(path, options);
  if (options.refresh !== false) {
    if (
      response.status === 401 &&
      session === sessionRevision &&
      (refresh !== refreshRevision || (await renewSession(session))) &&
      session === sessionRevision
    ) {
      response = await request(path, options);
    }
    if (session !== sessionRevision)
      throw new ApiError(401, 'Your session has changed.');
  }
  return read<T>(response);
}

export async function publicApi<T>(
  path: string,
  options: Options = {},
): Promise<T> {
  return read<T>(await request(path, options, 'omit'));
}

export function changeSession(
  path: '/auth/login' | '/auth/logout',
  body?: unknown,
) {
  return withSessionLock(async () => {
    sessionRevision += 1;
    await read<void>(await request(path, { method: 'POST', body }));
  });
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : 'QMS could not connect. Try again.';
}

export async function listOptions<T>(path: string, signal?: AbortSignal) {
  const items: T[] = [];
  let page = 1;
  for (;;) {
    const separator = path.includes('?') ? '&' : '?';
    const result = await api<Page<T>>(
      `${path}${separator}page=${page}&limit=100`,
      { signal },
    );
    items.push(...result.items);
    if (result.items.length < result.limit || items.length >= result.total)
      return items;
    page += 1;
  }
}
