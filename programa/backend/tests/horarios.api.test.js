// Pruebas de integración del API de horarios contra la base PostgreSQL real.
// Usan gestiones de prueba (9901/9902) y borran todo lo creado al final.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import pool, { q } from '../src/db.js';
import { firmarSesion } from '../src/services/sesion.service.js';

const TOKEN = firmarSesion({ id: 1, rol: 'ADMINISTRADOR', nombre: 'Jairo Flores' });
const AUT = { Authorization: `Bearer ${TOKEN}` };

const GESTION = 9901;
const GESTION_ALT = 9902;
const DOCENTE = 'Prof. Prueba Automática';
const AULA = 'Aula QA 1';

let servidor;
let base;
let MATERIA;

before(async () => {
  await q('DELETE FROM "Curso" WHERE "gestion" IN ($1, $2)', [GESTION, GESTION_ALT]);
  servidor = app.listen(0);
  await new Promise((res) => servidor.once('listening', res));
  base = `http://127.0.0.1:${servidor.address().port}`;

  const res = await fetch(`${base}/api/horarios/catalogos`, { headers: AUT });
  const { materias } = await res.json();
  MATERIA = materias[0].id_materia;
});

after(async () => {
  await q('DELETE FROM "Curso" WHERE "gestion" IN ($1, $2)', [GESTION, GESTION_ALT]);
  await new Promise((res) => servidor.close(res));
  await pool.end();
});

function item(extra = {}) {
  return {
    dia_semana: 'LUNES',
    hora_inicio: '08:00',
    hora_fin: '09:30',
    id_materia: MATERIA,
    docente: DOCENTE,
    aula: AULA,
    ...extra,
  };
}

async function guardar(gestion, grado, paralelo, items) {
  const res = await fetch(`${base}/api/horarios/${gestion}/${grado}/${paralelo}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...AUT },
    body: JSON.stringify({ items }),
  });
  return { status: res.status, body: await res.json() };
}

async function validar(gestion, grado, paralelo, items) {
  const res = await fetch(`${base}/api/horarios/validar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...AUT },
    body: JSON.stringify({ gestion, grado, paralelo, items }),
  });
  return { status: res.status, body: await res.json() };
}

async function obtener(gestion, grado, paralelo) {
  const res = await fetch(`${base}/api/horarios/${gestion}/${grado}/${paralelo}`, { headers: AUT });
  return { status: res.status, body: await res.json() };
}

test('guarda un horario válido', async () => {
  const r = await guardar(GESTION, 1, 'A', [item()]);
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  const leido = await obtener(GESTION, 1, 'A');
  assert.equal(leido.body.items.length, 1);
  assert.equal(leido.body.items[0].dia_semana, 'LUNES');
});

test('rechaza el mismo docente en dos cursos a la misma hora', async () => {
  const r = await guardar(GESTION, 2, 'A', [item({ aula: 'Aula QA 2' })]);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /docente/i);
  assert.equal(r.body.conflictos[0].tipo, 'DOCENTE');
  assert.match(r.body.error, /Prof\. Prueba Automática/);
});

test('permite el mismo docente en la franja contigua', async () => {
  const r = await guardar(GESTION, 2, 'A', [item({ hora_inicio: '09:30', hora_fin: '11:00', aula: 'Aula QA 2' })]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

test('permite el mismo docente el mismo horario en otro día', async () => {
  const r = await guardar(GESTION, 2, 'A', [item({ dia_semana: 'MARTES', aula: 'Aula QA 2' })]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

test('rechaza un aula ocupada por otro curso', async () => {
  const r = await guardar(GESTION, 3, 'A', [item({ docente: 'Prof. Otro', aula: AULA })]);
  assert.equal(r.status, 409);
  assert.equal(r.body.conflictos[0].tipo, 'AULA');
  assert.match(r.body.error, /aula/i);
});

test('detecta al docente sin importar mayúsculas ni espacios', async () => {
  const r = await guardar(GESTION, 4, 'A', [item({ docente: '  prof.   PRUEBA automática ', aula: 'Aula QA 4' })]);
  assert.equal(r.status, 409);
  assert.equal(r.body.conflictos[0].tipo, 'DOCENTE');
});

test('rechaza dos clases cruzadas dentro del mismo curso', async () => {
  const items = [
    item({ hora_inicio: '08:00', hora_fin: '09:30', aula: 'Aula QA 5' }),
    item({ hora_inicio: '09:00', hora_fin: '10:30', docente: 'Prof. Otro', aula: 'Aula QA 5' }),
  ];
  const r = await guardar(GESTION, 5, 'A', items);
  assert.equal(r.status, 409);
  assert.equal(r.body.conflictos[0].tipo, 'CURSO');
});

test('un guardado rechazado no borra el horario anterior', async () => {
  const antes = await obtener(GESTION, 1, 'A');
  const r = await guardar(GESTION, 1, 'A', [
    item({ hora_inicio: '10:00', hora_fin: '11:30' }),
    item({ hora_inicio: '10:30', hora_fin: '12:00', docente: 'Prof. Otro' }),
  ]);
  assert.equal(r.status, 409);
  const despues = await obtener(GESTION, 1, 'A');
  assert.deepEqual(despues.body.items, antes.body.items);
});

test('rechaza horas invertidas, fuera de rango, materia y día inválidos', async () => {
  const invertida = await guardar(GESTION, 6, 'A', [item({ hora_inicio: '10:00', hora_fin: '09:00' })]);
  assert.equal(invertida.status, 400);
  assert.match(invertida.body.error, /menor que la de fin/);

  const madrugada = await guardar(GESTION, 6, 'A', [item({ hora_inicio: '05:00', hora_fin: '06:30' })]);
  assert.equal(madrugada.status, 400);
  assert.match(madrugada.body.error, /06:00/);

  const sinMateria = await guardar(GESTION, 6, 'A', [item({ id_materia: null, materia_custom: '' })]);
  assert.equal(sinMateria.status, 400);
  assert.match(sinMateria.body.error, /materia/i);

  const diaMalo = await guardar(GESTION, 6, 'A', [item({ dia_semana: 'DOMINGO' })]);
  assert.equal(diaMalo.status, 400);
  assert.match(diaMalo.body.error, /día inválido/i);
});

test('el mismo docente y hora no choca en otra gestión', async () => {
  const r = await guardar(GESTION_ALT, 1, 'A', [item()]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

test('permite limpiar el horario enviando una lista vacía', async () => {
  const r = await guardar(GESTION, 1, 'A', []);
  assert.equal(r.status, 200);
  const leido = await obtener(GESTION, 1, 'A');
  assert.deepEqual(leido.body.items, []);
});

test('rechaza docente con números y aula con símbolos', async () => {
  const docente = await guardar(GESTION, 8, 'A', [item({ docente: 'Prof. 123' })]);
  assert.equal(docente.status, 400);
  assert.match(docente.body.error, /docente.*solo puede contener letras/i);

  const aula = await guardar(GESTION, 8, 'A', [item({ aula: 'Aula <1>' })]);
  assert.equal(aula.status, 400);
  assert.match(aula.body.error, /aula.*solo puede contener letras, números/i);
});

test('POST /validar informa conflictos sin guardar nada', async () => {
  const r = await validar(GESTION, 7, 'A', [item({ dia_semana: 'MARTES', aula: 'Aula QA 7' })]);
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, false);
  assert.equal(r.body.conflictos[0].tipo, 'DOCENTE');

  // El curso 7º A no quedó guardado con esas clases.
  const leido = await obtener(GESTION, 7, 'A');
  assert.deepEqual(leido.body.items, []);

  const libre = await validar(GESTION, 7, 'A', [item({ dia_semana: 'MARTES', docente: 'Prof. Libre', aula: 'Aula QA 7' })]);
  assert.equal(libre.status, 200);
  assert.equal(libre.body.ok, true);
  assert.equal(libre.body.total, 1);
});

test('la auditoría detecta choques ya guardados en la base', async () => {
  // Se inserta directamente (sin pasar por la validación) para simular datos viejos.
  let curso = await q(
    `SELECT "id_curso" FROM "Curso" WHERE "gestion"=$1 AND "grado"=7 AND "paralelo"='A' LIMIT 1`,
    [GESTION]
  );
  if (!curso.rowCount) {
    curso = await q(
      `INSERT INTO "Curso"("gestion","grado","paralelo") VALUES($1,7,'A') RETURNING "id_curso"`,
      [GESTION]
    );
  }
  await q(
    `INSERT INTO "Horario"("id_curso","dia_semana","hora_inicio","hora_fin","id_materia","docente","aula")
     VALUES($1,'MARTES','08:00','09:30',$2,$3,'Aula Auditoría')`,
    [curso.rows[0].id_curso, MATERIA, DOCENTE]
  );

  const res = await fetch(`${base}/api/horarios/auditar?gestion=${GESTION}`, { headers: AUT });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.ok, false);
  assert.ok(body.total >= 1);
  assert.equal(body.conflictos[0].tipo, 'DOCENTE');
  assert.match(body.conflictos[0].mensaje, /Prof\. Prueba Automática/);
});
