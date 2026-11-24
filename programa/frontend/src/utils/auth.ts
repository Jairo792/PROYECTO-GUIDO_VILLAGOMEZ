export interface UsuarioSesion {
  id: number;
  nombre: string;
  rol: string;
}

export interface Sesion {
  token: string;
  usuario: UsuarioSesion;
}

const CLAVE = 'cee-sesion';

export function obtenerSesion(): Sesion | null {
  try {
    const raw = localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as Sesion) : null;
  } catch {
    return null;
  }
}

export function guardarSesion(sesion: Sesion): void {
  localStorage.setItem(CLAVE, JSON.stringify(sesion));
}

export function cerrarSesion(): void {
  localStorage.removeItem(CLAVE);
}