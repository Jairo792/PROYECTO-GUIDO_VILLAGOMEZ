// Reglas de negocio del horario: validación de forma y detección de choques.
//
// Se mantiene como módulo puro (sin base de datos) para poder probarlo con
// pruebas unitarias. El acceso a datos vive en routes/horarios.js.
//
// Reglas implementadas:
//  1. Día válido (LUNES..SABADO) y horas con formato HH:MM.
//  2. La hora de inicio debe ser menor que la de fin y estar entre 06:00 y 22:00.
//  3. Cada clase debe tener materia (id_materia o materia_custom).
//  4. Un mismo curso no puede tener dos clases en la misma franja.
//  5. Un docente no puede estar en dos clases a la vez (misma gestión).
//  6. Un aula no puede alojar dos clases a la vez (misma gestión).
//  7. Las clases contiguas (08:00-09:30 y 09:30-11:00) NO son conflicto.

import { errorAlfanumerico, errorNombre } from './validacionCampos.js';

export const DIAS_VALIDOS = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];

export const DIA_ETIQUETA = {
  LUNES: 'Lunes',
  MARTES: 'Martes',
  MIERCOLES: 'Miércoles',
  JUEVES: 'Jueves',
  VIERNES: 'Viernes',
  SABADO: 'Sábado',
};

// Ventana lectiva admitida (en minutos desde la medianoche).
export const MINUTO_INICIO_PERMITIDO = 6 * 60; // 06:00
export const MINUTO_FIN_PERMITIDO = 22 * 60; // 22:00

const LIMITES = {
  docente: 120,
  aula: 60,
  observacion: 255,
  materia_custom: 150,
};

const RE_HORA = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Convierte "8:00", "08:00" o "08:00:00" a minutos desde medianoche. null si no es válida. */
export function minutosDeHora(valor) {
  const m = RE_HORA.exec(String(valor ?? '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Devuelve la hora en formato HH:MM:SS (el que usa la base), o null. */
export function horaCanonica(valor) {
  const minutos = minutosDeHora(valor);
  if (minutos === null) return null;
  return `${pad2(Math.floor(minutos / 60))}:${pad2(minutos % 60)}:00`;
}

/** Texto normalizado para comparar docentes/aulas sin importar mayúsculas, tildes ni espacios. */
export function normalizarTexto(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('es');
}

function textoOpcional(valor) {
  const limpio = String(valor ?? '').replace(/\s+/g, ' ').trim();
  return limpio === '' ? null : limpio;
}

function franja(item) {
  return `${DIA_ETIQUETA[item.dia] || item.dia} ${item.ini}–${item.finCorto}`;
}

/** Dos bloques se solapan si comparten día y sus intervalos se cruzan (fin exclusivo). */
export function seSolapan(a, b) {
  return a.dia === b.dia && a.mIni < b.mFin && b.mIni < a.mFin;
}

/**
 * Valida y normaliza las filas que envía el cliente.
 * Devuelve { items, errores }. Si hay errores, items contiene solo las filas válidas.
 */
export function validarItems(items) {
  const errores = [];
  if (items === undefined || items === null) items = [];
  if (!Array.isArray(items)) {
    return { items: [], errores: ['El horario debe enviarse como una lista de clases.'] };
  }

  const normalizados = [];

  items.forEach((raw, idx) => {
    const fila = idx + 1;
    const prefijo = `Fila ${fila}`;
    const base = raw && typeof raw === 'object' ? raw : {};
    const problemas = [];

    const dia = String(base.dia_semana ?? '').trim().toUpperCase();
    if (!DIAS_VALIDOS.includes(dia)) {
      problemas.push(`${prefijo}: día inválido ("${base.dia_semana ?? ''}"). Use LUNES a SÁBADO.`);
    }

    const inicio = horaCanonica(base.hora_inicio);
    const fin = horaCanonica(base.hora_fin);
    const mIni = minutosDeHora(base.hora_inicio);
    const mFin = minutosDeHora(base.hora_fin);

    if (inicio === null) {
      problemas.push(`${prefijo}: hora de inicio inválida ("${base.hora_inicio ?? ''}"). Formato esperado HH:MM.`);
    }
    if (fin === null) {
      problemas.push(`${prefijo}: hora de fin inválida ("${base.hora_fin ?? ''}"). Formato esperado HH:MM.`);
    }

    if (mIni !== null && mFin !== null) {
      if (mIni >= mFin) {
        problemas.push(`${prefijo}: la hora de inicio (${inicio.slice(0, 5)}) debe ser menor que la de fin (${fin.slice(0, 5)}).`);
      } else {
        if (mIni < MINUTO_INICIO_PERMITIDO) {
          problemas.push(`${prefijo}: la clase no puede empezar antes de las 06:00.`);
        }
        if (mFin > MINUTO_FIN_PERMITIDO) {
          problemas.push(`${prefijo}: la clase no puede terminar después de las 22:00.`);
        }
      }
    }

    let idMateria = null;
    const idMateriaRaw = base.id_materia;
    if (idMateriaRaw !== null && idMateriaRaw !== undefined && String(idMateriaRaw).trim() !== '') {
      const n = Number(idMateriaRaw);
      if (!Number.isInteger(n) || n <= 0) {
        problemas.push(`${prefijo}: la materia seleccionada no es válida.`);
      } else {
        idMateria = n;
      }
    }

    let materiaCustom = textoOpcional(base.materia_custom);
    if (idMateria !== null) {
      // Si viene una materia del catálogo, se ignora el texto libre (la base lo exige así).
      materiaCustom = null;
    } else if (!materiaCustom) {
      problemas.push(`${prefijo}: falta la materia (seleccione una o escriba el nombre).`);
    } else if (materiaCustom.length > LIMITES.materia_custom) {
      problemas.push(`${prefijo}: el nombre de la materia supera ${LIMITES.materia_custom} caracteres.`);
    }

    const docente = textoOpcional(base.docente);
    if (docente && docente.length > LIMITES.docente) {
      problemas.push(`${prefijo}: el nombre del docente supera ${LIMITES.docente} caracteres.`);
    } else if (docente) {
      const errDocente = errorNombre(docente, { campo: `${prefijo}: el docente`, max: LIMITES.docente });
      if (errDocente) problemas.push(errDocente);
    }

    const aula = textoOpcional(base.aula);
    if (aula && aula.length > LIMITES.aula) {
      problemas.push(`${prefijo}: el aula supera ${LIMITES.aula} caracteres.`);
    } else if (aula) {
      const errAula = errorAlfanumerico(aula, { campo: `${prefijo}: el aula`, max: LIMITES.aula });
      if (errAula) problemas.push(errAula);
    }

    const observacion = textoOpcional(base.observacion);
    if (observacion && observacion.length > LIMITES.observacion) {
      problemas.push(`${prefijo}: la observación supera ${LIMITES.observacion} caracteres.`);
    }

    if (problemas.length > 0) {
      errores.push(...problemas);
      return;
    }

    normalizados.push({
      fila,
      dia,
      inicio,
      fin,
      ini: inicio.slice(0, 5),
      finCorto: fin.slice(0, 5),
      mIni,
      mFin,
      id_materia: idMateria,
      materia_custom: materiaCustom,
      materia: materiaCustom || `Materia ${idMateria}`,
      docente,
      aula,
      observacion,
    });
  });

  return { items: normalizados, errores };
}

/** Normaliza una fila tal como viene de la base de datos. */
export function normalizarFilaBD(row) {
  const inicio = horaCanonica(row.hora_inicio);
  const fin = horaCanonica(row.hora_fin);
  const mIni = minutosDeHora(row.hora_inicio);
  const mFin = minutosDeHora(row.hora_fin);
  return {
    dia: String(row.dia_semana ?? '').trim().toUpperCase(),
    inicio,
    fin,
    ini: inicio ? inicio.slice(0, 5) : '',
    finCorto: fin ? fin.slice(0, 5) : '',
    mIni,
    mFin,
    docente: textoOpcional(row.docente),
    aula: textoOpcional(row.aula),
    materia: textoOpcional(row.nombre_materia) || textoOpcional(row.materia_custom) || 'Sin materia',
    curso: row.grado != null && row.paralelo != null ? `${row.grado}º ${String(row.paralelo).trim()}` : null,
    id_curso: row.id_curso != null ? String(row.id_curso) : null,
    gestion: row.gestion != null ? Number(row.gestion) : null,
    id_horario: row.id_horario != null ? String(row.id_horario) : null,
  };
}

/**
 * Detecta choques entre las filas nuevas (un solo curso) y las ya registradas
 * en otros cursos de la misma gestión. `existentes` debe venir sin el curso actual.
 */
export function detectarConflictos(nuevos, existentes = []) {
  const conflictos = [];
  const vistos = new Set();

  const agregar = (tipo, mensaje, extra = {}) => {
    const clave = `${tipo}|${mensaje}`;
    if (vistos.has(clave)) return;
    vistos.add(clave);
    conflictos.push({ tipo, mensaje, ...extra });
  };

  // Choques dentro del mismo curso (mismas filas que se están guardando).
  for (let i = 0; i < nuevos.length; i += 1) {
    for (let j = i + 1; j < nuevos.length; j += 1) {
      const a = nuevos[i];
      const b = nuevos[j];
      if (!seSolapan(a, b)) continue;

      agregar(
        'CURSO',
        `Filas ${a.fila} y ${b.fila}: el mismo curso tendría dos clases al mismo tiempo (${franja(a)}).`,
        { filas: [a.fila, b.fila] }
      );

      if (a.docente && b.docente && normalizarTexto(a.docente) === normalizarTexto(b.docente)) {
        agregar(
          'DOCENTE',
          `Filas ${a.fila} y ${b.fila}: el docente "${a.docente}" tendría dos clases al mismo tiempo (${franja(a)}).`,
          { filas: [a.fila, b.fila], docente: a.docente }
        );
      }

      if (a.aula && b.aula && normalizarTexto(a.aula) === normalizarTexto(b.aula)) {
        agregar(
          'AULA',
          `Filas ${a.fila} y ${b.fila}: el aula "${a.aula}" estaría asignada a dos clases al mismo tiempo (${franja(a)}).`,
          { filas: [a.fila, b.fila], aula: a.aula }
        );
      }
    }
  }

  // Choques contra los horarios de los demás cursos de la misma gestión.
  for (const nuevo of nuevos) {
    for (const existente of existentes) {
      if (!seSolapan(nuevo, existente)) continue;

      if (nuevo.docente && existente.docente && normalizarTexto(nuevo.docente) === normalizarTexto(existente.docente)) {
        agregar(
          'DOCENTE',
          `Fila ${nuevo.fila}: el docente "${nuevo.docente}" ya tiene clase en ${existente.curso} el ${franja(nuevo)}.`,
          { fila: nuevo.fila, curso: existente.curso, docente: nuevo.docente }
        );
      }

      if (nuevo.aula && existente.aula && normalizarTexto(nuevo.aula) === normalizarTexto(existente.aula)) {
        agregar(
          'AULA',
          `Fila ${nuevo.fila}: el aula "${nuevo.aula}" ya está ocupada por ${existente.curso} el ${franja(nuevo)}.`,
          { fila: nuevo.fila, curso: existente.curso, aula: nuevo.aula }
        );
      }
    }
  }

  return conflictos;
}

/**
 * Auditoría de todo el horario ya guardado: busca choques entre cursos de la
 * misma gestión (docente repetido o aula ocupada) y clases cruzadas dentro de
 * un mismo curso.
 */
export function auditarHorarios(filas) {
  const normalizadas = filas
    .map(normalizarFilaBD)
    .filter((f) => f.mIni !== null && f.mFin !== null && f.mIni < f.mFin);

  const conflictos = [];
  const vistos = new Set();

  const agregar = (tipo, mensaje, extra = {}) => {
    const clave = `${tipo}|${mensaje}`;
    if (vistos.has(clave)) return;
    vistos.add(clave);
    conflictos.push({ tipo, mensaje, ...extra });
  };

  for (let i = 0; i < normalizadas.length; i += 1) {
    for (let j = i + 1; j < normalizadas.length; j += 1) {
      const a = normalizadas[i];
      const b = normalizadas[j];
      if (a.gestion !== b.gestion || !seSolapan(a, b)) continue;

      if (a.id_curso && b.id_curso && a.id_curso === b.id_curso) {
        agregar('CURSO', `El curso ${a.curso} tiene dos clases al mismo tiempo (${franja(a)}).`, {
          curso: a.curso,
          gestion: a.gestion,
        });
        continue;
      }

      if (a.docente && b.docente && normalizarTexto(a.docente) === normalizarTexto(b.docente)) {
        agregar(
          'DOCENTE',
          `Los cursos ${a.curso} y ${b.curso} comparten al docente "${a.docente}" el ${franja(a)}.`,
          { docente: a.docente, cursos: [a.curso, b.curso], gestion: a.gestion }
        );
      }

      if (a.aula && b.aula && normalizarTexto(a.aula) === normalizarTexto(b.aula)) {
        agregar(
          'AULA',
          `Los cursos ${a.curso} y ${b.curso} usan el aula "${a.aula}" el ${franja(a)}.`,
          { aula: a.aula, cursos: [a.curso, b.curso], gestion: a.gestion }
        );
      }
    }
  }

  return conflictos;
}

/** Arma el mensaje de error que se devuelve al cliente. */
export function formatearConflictos(conflictos, maximo = 25) {
  const visibles = conflictos.slice(0, maximo);
  const lineas = visibles.map((c) => `• ${c.mensaje}`);
  if (conflictos.length > maximo) {
    lineas.push(`… y ${conflictos.length - maximo} conflicto(s) más.`);
  }
  return lineas.join('\n');
}
