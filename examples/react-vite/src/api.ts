export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function get<T>(url: string): Promise<T> {
  const r = await fetch(url, { credentials: 'same-origin' });
  if (!r.ok) throw new HttpError(r.status, (await r.json().catch(() => ({}))).error ?? r.statusText);
  return r.json() as Promise<T>;
}

export async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new HttpError(r.status, (await r.json().catch(() => ({}))).error ?? r.statusText);
  return r.json() as Promise<T>;
}
