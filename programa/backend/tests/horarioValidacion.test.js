import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditarHorarios,
  detectarConflictos,
  formatearConflictos,
  horaCanonica,
  minutosDeHora,
  normalizarFilaBD,
  normalizarTexto,
  seSolapan,
  validarItems,
} from '../src/services/horarioValidacion.js';

const MATERIA = 1;

function fila(extra) {
  return {
    dia_semana: 'LUNES',
    hora_inicio: '08:00',
    hora_fin: '09:30',
    id_materia: MATERIA,
    docente: 'Prof. Rojas',
    aula: 'Aula 1',
    ...extra,
  };
}

function normalizadas(lista) {
  const { items, errores } = validarItems(lista);
  assert.deepEqual(errores, []);
  return items;
}

test('horaCanonica acepta HH:MM y HH:MM:SS', () => {
  assert.equal(horaCanonica('8:00'), '08:00:00');
  assert.equal(horaCanonica('08:00'), '08:00:00');
  assert.equal(horaCanonica('09:30:00'), '09:30:00');
  assert.equal(horaCanonica('24:00'), null);
  assert.equal(horaCanonica('9:60'), null);
  assert.equal(horaCanonica('abc'), null);
  assert.equal(minutosDeHora('12:15'), 735);
});

test('normalizarTexto ignora mayúsculas, tildes y espacios repetidos', () => {
  assert.equal(normalizarTexto('  Prof.   ROJAS '), 'prof. rojas');
  assert.equal(normalizarTexto('Prof. NÚÑEZ'), 'prof. nunez');
  assert.equal(normalizarTexto(null), '');
});

test('seSolapan respeta los extremos (clases contiguas no chocan)', () => {
  const [a, b, c] = normalizadas([
    fila({ hora_inicio: '08:00', hora_fin: '09:30' }),
    fila({ hora_inicio: '09:30', hora_fin: '11:00', docente: 'Prof. Nina', aula: 'Aula 2' }),
    fila({ hora_inicio: '09:00', hora_fin: '10:00', docente: 'Prof. Vaca', aula: 'Aula 3' }),
  ]);
  assert.equal(seSolapan(a, b), false);
  assert.equal(seSolapan(a, c), true);
  const otroDia = normalizadas([fila({ dia_semana: 'MARTES' })])[0];
  assert.equal(seSolapan(a, otroDia), false);
});

test('validarItems acepta una fila correcta y normaliza los datos', () => {
  const [it] = normalizadas([fila({ docente: '  Prof.   Rojas ', aula: ' Aula 1 ', hora_inicio: '8:00' })]);
  assert.equal(it.dia, 'LUNES');
  assert.equal(it.inicio, '08:00:00');
  assert.equal(it.fin, '09:30:00');
  assert.equal(it.docente, 'Prof. Rojas');
  assert.equal(it.aula, 'Aula 1');
  assert.equal(it.mIni, 480);
  assert.equal(it.mFin, 570);
});

test('validarItems rechaza docente con números y aula con símbolos', () => {
  const docente = validarItems([fila({ docente: 'Prof. 123' })]);
  assert.equal(docente.errores.length, 1);
  assert.match(docente.errores[0], /docente.*solo puede contener letras/i);

  const aula = validarItems([fila({ aula: 'Aula <1>' })]);
  assert.equal(aula.errores.length, 1);
  assert.match(aula.errores[0], /aula.*solo puede contener letras, números/i);
});

test('validarItems rechaza horas invertidas o iguales', () => {
  const { errores } = validarItems([fila({ hora_inicio: '10:00', hora_fin: '09:00' })]);
  assert.equal(errores.length, 1);
  assert.match(errores[0], /menor que la de fin/);

  const { errores: e2 } = validarItems([fila({ hora_inicio: '09:00', hora_fin: '09:00' })]);
  assert.match(e2[0], /menor que la de fin/);
});

test('validarItems rechaza horas fuera de la ventana 06:00-22:00', () => {
  assert.match(validarItems([fila({ hora_inicio: '05:00', hora_fin: '06:30' })]).errores[0], /antes de las 06:00/);
  assert.match(validarItems([fila({ hora_inicio: '21:30', hora_fin: '22:30' })]).errores[0], /después de las 22:00/);
});

test('validarItems exige materia, día y formato de hora válidos', () => {
  const sinMateria = validarItems([fila({ id_materia: null, materia_custom: '' })]);
  assert.match(sinMateria.errores[0], /falta la materia/);

  const diaMalo = validarItems([fila({ dia_semana: 'DOMINGO' })]);
  assert.match(diaMalo.errores[0], /día inválido/);

  const horaMala = validarItems([fila({ hora_inicio: '25:00' })]);
  assert.match(horaMala.errores.join(' '), /hora de inicio inválida/);
});

test('validarItems acepta materia libre y descarta el texto si hay id de materia', () => {
  const [libre] = normalizadas([fila({ id_materia: null, materia_custom: 'Huerto escolar' })]);
  assert.equal(libre.materia, 'Huerto escolar');

  const [conId] = normalizadas([fila({ id_materia: 3, materia_custom: 'Texto viejo' })]);
  assert.equal(conId.materia_custom, null);
});

test('detectarConflictos: docente en dos cursos a la misma hora', () => {
  const nuevos = normalizadas([fila({ docente: 'Prof. Condori' })]);
  const existentes = [
    normalizarFilaBD({
      dia_semana: 'LUNES', hora_inicio: '08:00:00', hora_fin: '09:30:00',
      docente: 'Prof. Condori', aula: 'Aula 9', grado: 2, paralelo: 'A',
      id_curso: 99, gestion: 2026, nombre_materia: 'Matemática',
    }),
  ];
  const conflictos = detectarConflictos(nuevos, existentes);
  assert.equal(conflictos.length, 1);
  assert.equal(conflictos[0].tipo, 'DOCENTE');
  assert.match(conflictos[0].mensaje, /Prof\. Condori/);
  assert.match(conflictos[0].mensaje, /2º A/);
});

test('detectarConflictos: distingue mayúsculas y espacios del docente', () => {
  const nuevos = normalizadas([fila({ docente: '  prof.   CONDORI ' })]);
  const existentes = [
    normalizarFilaBD({
      dia_semana: 'LUNES', hora_inicio: '09:00:00', hora_fin: '10:00:00',
      docente: 'Prof. Condori', grado: 2, paralelo: 'B', id_curso: 5, gestion: 2026,
    }),
  ];
  assert.equal(detectarConflictos(nuevos, existentes)[0].tipo, 'DOCENTE');
});

test('detectarConflictos: aula ocupada por otro curso', () => {
  const nuevos = normalizadas([fila({ docente: 'Prof. Nuevo', aula: 'Aula 3' })]);
  const existentes = [
    normalizarFilaBD({
      dia_semana: 'LUNES', hora_inicio: '08:30:00', hora_fin: '10:00:00',
      docente: 'Otro', aula: 'aula 3', grado: 4, paralelo: 'B', id_curso: 7, gestion: 2026,
    }),
  ];
  const conflictos = detectarConflictos(nuevos, existentes);
  assert.equal(conflictos.length, 1);
  assert.equal(conflictos[0].tipo, 'AULA');
});

test('detectarConflictos: dos filas del mismo curso que se cruzan', () => {
  const nuevos = normalizadas([
    fila({ hora_inicio: '08:00', hora_fin: '09:30' }),
    fila({ hora_inicio: '09:00', hora_fin: '10:30', docente: 'Prof. Otro', aula: 'Aula 2' }),
  ]);
  const conflictos = detectarConflictos(nuevos, []);
  assert.equal(conflictos.length, 1);
  assert.equal(conflictos[0].tipo, 'CURSO');
  assert.deepEqual(conflictos[0].filas, [1, 2]);
});

test('detectarConflictos: mismo docente en dos materias del mismo curso', () => {
  const nuevos = normalizadas([
    fila({ hora_inicio: '08:00', hora_fin: '09:30', aula: 'Aula 1' }),
    fila({ hora_inicio: '08:30', hora_fin: '10:00', aula: 'Aula 2' }),
  ]);
  const tipos = detectarConflictos(nuevos, []).map((c) => c.tipo);
  assert.ok(tipos.includes('CURSO'));
  assert.ok(tipos.includes('DOCENTE'));
});

test('detectarConflictos: clases contiguas y docentes distintos no chocan', () => {
  const nuevos = normalizadas([
    fila({ hora_inicio: '08:00', hora_fin: '09:30' }),
    fila({ hora_inicio: '09:30', hora_fin: '11:00', docente: 'Prof. Otro', aula: 'Aula 2' }),
  ]);
  assert.deepEqual(detectarConflictos(nuevos, []), []);
});

test('detectarConflictos: sin docente ni aula no inventa conflictos', () => {
  const nuevos = normalizadas([fila({ docente: '', aula: '' })]);
  const existentes = [normalizarFilaBD({ dia_semana: 'LUNES', hora_inicio: '08:00:00', hora_fin: '09:30:00', docente: null, aula: null, grado: 1, paralelo: 'A', id_curso: 1, gestion: 2026 })];
  assert.deepEqual(detectarConflictos(nuevos, existentes), []);
});

test('auditarHorarios detecta conflictos en datos ya guardados', () => {
  const filas = [
    { dia_semana: 'MARTES', hora_inicio: '08:00:00', hora_fin: '09:30:00', docente: 'Prof. X', aula: 'Aula 1', grado: 1, paralelo: 'A', id_curso: 1, gestion: 2026 },
    { dia_semana: 'MARTES', hora_inicio: '09:00:00', hora_fin: '10:30:00', docente: 'prof. x', aula: 'Aula 2', grado: 2, paralelo: 'A', id_curso: 2, gestion: 2026 },
    { dia_semana: 'MARTES', hora_inicio: '09:00:00', hora_fin: '10:30:00', docente: 'Prof. Y', aula: 'aula 1', grado: 3, paralelo: 'B', id_curso: 3, gestion: 2027 },
  ];
  const conflictos = auditarHorarios(filas);
  assert.equal(conflictos.length, 1);
  assert.match(conflictos[0].mensaje, /Prof\. X/);
});

test('formatearConflictos limita la cantidad de líneas', () => {
  const conflictos = Array.from({ length: 30 }, (_, i) => ({ tipo: 'DOCENTE', mensaje: `Choque ${i + 1}` }));
  const texto = formatearConflictos(conflictos, 25);
  assert.equal(texto.split('\n').length, 26);
  assert.match(texto, /y 5 conflicto\(s\) más/);
});
