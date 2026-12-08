import { apiGet, apiPut } from './client';
import { obtenerSesion } from '../utils/auth';

function cabeceraAutorizacion(): Record<string, string> {
  const token = obtenerSesion()?.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export type Dia = 'LUNES' | 'MARTES' | 'MIERCOLES' | 'JUEVES' | 'VIERNES' | 'SABADO';

export interface Materia {
  id_materia: string;
  nombre_materia: string;
}

export interface ItemHorario {
  id_horario?: string | number;
  id_curso?: string | number;
  dia_semana: Dia;
  hora_inicio: string;
  hora_fin: string;
  id_materia?: string | number | null;
  materia_custom?: string | null;
  docente?: string | null;
  aula?: string | null;
  observacion?: string | null;
  nombre_materia?: string | null;
}

export interface HorarioResp {
  id_curso: string | number;
  creado: boolean;
  items: ItemHorario[];
}

export async function obtenerCatalogosHorarios() {
  return apiGet<{ materias: Materia[] }>('/horarios/catalogos');
}

export async function obtenerHorario(gestion: number, grado: number, paralelo: string) {
  return apiGet<HorarioResp>(`/horarios/${gestion}/${grado}/${paralelo}`);
}

export async function guardarHorario(gestion: number, grado: number, paralelo: string, items: ItemHorario[]) {
  return apiPut<{ ok: boolean; id_curso: string | number }>(`/horarios/${gestion}/${grado}/${paralelo}`, { items });
}

export interface ConflictoHorario {
  tipo: 'CURSO' | 'DOCENTE' | 'AULA';
  mensaje: string;
  fila?: number;
  filas?: number[];
  curso?: string;
  cursos?: string[];
}

export interface ValidacionHorario {
  ok: boolean;
  errores: string[];
  conflictos: ConflictoHorario[];
  total?: number;
}

/** Valida un horario sin guardarlo. Nunca lanza por conflictos: los devuelve. */
export async function validarHorario(
  gestion: number,
  grado: number,
  paralelo: string,
  items: ItemHorario[]
): Promise<ValidacionHorario> {
  let res: Response;
  try {
    res = await fetch('/api/horarios/validar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...cabeceraAutorizacion() },
      body: JSON.stringify({ gestion, grado, paralelo, items }),
    });
  } catch {
    return { ok: true, errores: [], conflictos: [] };
  }

  let body: {
    error?: string;
    errores?: string[];
    conflictos?: ConflictoHorario[];
    total?: number;
  } | null = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  const conflictos = body?.conflictos ?? [];
  const errores = Array.isArray(body?.errores)
    ? body.errores
    : res.ok || conflictos.length > 0
      ? []
      : [body?.error || `Error ${res.status}`];
  return { ok: res.ok && errores.length === 0 && conflictos.length === 0, errores, conflictos, total: body?.total };
}

export async function descargarHorarioPDF(gestion: number, grado: number, paralelo: string): Promise<void> {
  const res = await fetch(`/api/horarios/${gestion}/${grado}/${paralelo}/pdf`, {
    headers: cabeceraAutorizacion(),
  });
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) msg = body.error;
    } catch {
      /* respuesta no JSON */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const m = /filename="?([^";]+)"?/.exec(cd);
  const nombre = m ? m[1] : `horario_${grado}${paralelo}_${gestion}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
