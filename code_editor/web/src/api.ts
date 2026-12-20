// Thin client for the add-on's file API. URLs are relative so they resolve
// under the ingress path the page was loaded from.

export interface Entry {
  name: string;
  path: string;
  dir: boolean;
  size?: number;
}

export interface FileContent {
  path: string;
  content: string;
  version: string; // opaque; mtime in ns, too large for a JS number
}

export interface Settings {
  fontSize?: number; // px; absent means use the stylesheet default
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? res.statusText);
  return body as T;
}

const q = (path: string) => `?path=${encodeURIComponent(path)}`;

export const api = {
  settings: () => call<Settings>("api/settings"),
  list: (path: string) => call<Entry[]>(`api/list${q(path)}`),
  read: (path: string) => call<FileContent>(`api/file${q(path)}`),
  save: (path: string, content: string, version: string) =>
    call<FileContent>(`api/file${q(path)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, version }),
    }),
  create: (path: string, dir: boolean) =>
    call<Entry>(`api/create${q(path)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dir }),
    }),
};
