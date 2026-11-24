import { obtenerSesion } from '../utils/auth';

function cabecerasConSesion(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers);
  const sesion = obtenerSesion();
  if (sesion?.token) headers.set('Authorization', `Bearer ${sesion.token}`);
  return headers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { ...init, headers: cabecerasConSesion(init) });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const msg = (body as { error?: string } | null)?.error || `Error ${res.status}`;
    throw new Error(msg);
  }
  return body as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path);
}

export function apiSend<T>(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  data?: unknown
): Promise<T> {
  return request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
}

export async function apiLogin(
  usuario: string,
  contrasena: string
): Promise<{ exito: boolean; token: string; usuario: { id: number; nombre: string; rol: string }; mensaje: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, contrasena }),
  });

  const body: Record<string, unknown> = await res.json();

  if (!res.ok) {
    const msg = (body.mensaje as string) || `Error ${res.status}`;
    throw new Error(msg);
  }

  return body as {
    exito: boolean;
    token: string;
    usuario: { id: number; nombre: string; rol: string };
    mensaje: string;
  };
}
export function apiPost<T>(path: string, data?: unknown): Promise<T> {
  return apiSend<T>(path, 'POST', data);
}
export function apiPut<T>(path: string, data?: unknown): Promise<T> {
  return apiSend<T>(path, 'PUT', data);
}
export function apiDelete<T>(path: string, data?: unknown): Promise<T> {
  return apiSend<T>(path, 'DELETE', data);
}
