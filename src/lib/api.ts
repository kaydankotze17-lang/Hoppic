/**
 * @file src/lib/api.ts
 * @description Typed HTTP client helpers for calling the HopPic API (Node Express or Cloudflare Workers).
 */

const SESSION_TOKEN_STORAGE_KEY = 'hoppic_session_token';

export function getStoredSessionToken(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    return val && val.includes('.') ? val : null;
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (token && token.includes('.')) {
      window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage access issues
  }
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiRequest<T>(
  url: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Authorization')) {
    const storedToken = getStoredSessionToken();
    if (storedToken) {
      headers.set('Authorization', `Bearer ${storedToken}`);
    }
  }

  const effectiveTimeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : options.body instanceof FormData
      ? 180_000
      : 15_000;
  const controller = !options.signal ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), effectiveTimeoutMs) : null;

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      signal: options.signal || controller?.signal,
    });
  } catch (err) {
    if (timeoutId) clearTimeout(timeoutId);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new ApiError(
      isAbort ? 'Request timed out. Please check your connection.' : 'Network error while reaching HopPic.',
      0,
      {},
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { error: text };
    }
  }

  if (!res.ok) {
    throw new ApiError(
      typeof parsed.error === 'string' ? parsed.error : `Request failed (${res.status})`,
      res.status,
      parsed,
    );
  }

  if (typeof parsed.sessionToken === 'string' && parsed.sessionToken) {
    setStoredSessionToken(parsed.sessionToken);
  }
  if (url.startsWith('/api/auth/logout') && parsed.ok === true) {
    setStoredSessionToken(null);
  }

  return parsed as T;
}

export function apiUploadWithProgress<T>(
  url: string,
  formData: FormData,
  onProgressPct?: (pct: number) => void,
  timeoutMs = 180_000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.timeout = timeoutMs;

    const storedToken = getStoredSessionToken();
    if (storedToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${storedToken}`);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0 && onProgressPct) {
        const pct = Math.min(99, Math.max(1, Math.round((evt.loaded / evt.total) * 100)));
        onProgressPct(pct);
      }
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error while uploading to HopPic.', 0, {}));
    };

    xhr.ontimeout = () => {
      reject(new ApiError('Upload timed out. Please try a smaller file or stronger connection.', 0, {}));
    };

    xhr.onload = () => {
      if (onProgressPct) onProgressPct(100);
      let parsed: Record<string, unknown> = {};
      if (xhr.responseText) {
        try {
          parsed = JSON.parse(xhr.responseText) as Record<string, unknown>;
        } catch {
          parsed = { error: xhr.responseText };
        }
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          new ApiError(
            typeof parsed.error === 'string' ? parsed.error : `Upload failed (${xhr.status})`,
            xhr.status,
            parsed,
          ),
        );
        return;
      }
      resolve(parsed as T);
    };

    xhr.send(formData);
  });
}
