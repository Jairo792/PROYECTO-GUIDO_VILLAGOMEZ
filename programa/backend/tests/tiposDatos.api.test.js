// Pruebas de integración: la API rechaza datos de tipo incorrecto
// (números en nombres, letras en documentos, teléfonos inválidos, etc.).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import pool, { q } from '../src/db.js';
import { firmarSesion } from '../src/services/sesion.service.js';

const PREFIJO = 'QA-TIPOS-';
const TOKEN_DIRECTOR = firmarSesion({ id: 1, rol: 'ADMINISTRADOR', nombre: 'Jairo Flores' });
let servidor;
let base;
let secuencia = 0;

before(async () => {
  await q(`DELETE FROM "Estudiante" WHERE "codigo_sie_cee" LIKE $1`, [`${PREFIJO}%`]);
  servidor = app.listen(0);
  await new Promise((res) => servidor.once('listening', res));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  await q(`DELETE FROM "Estudiante" WHERE "codigo_sie_cee" LIKE $1`, [`${PREFIJO}%`]);
  await new Promise((res) => servidor.close(res));
  await pool.end();
});

function estudiante(extra = {}) {
  secuencia += 1;
  return {
    codigo_sie_cee: `${PREFIJO}${secuencia}`,
    apellido_paterno: 'Quispe',
    apellido_materno: 'Mamani',
    nombre1: 'Ana',
    nombre2: 'Lucía',
    pais_nacimiento: 'Bolivia',
    departamento_nacimiento: 'La Paz',
    provincia_nacimiento: 'Murillo',
    localidad_nacimiento: 'La Paz',
    tipo_documento: 'Cédula de Identidad',
    numero_documento: String(9000000 + secuencia),
    complemento_documento: '',
    lugar_expedicion_documento: 'La Paz',
    fecha_nacimiento: '2012-05-10',
    sexo: 'Femenino',
    ...extra,
  };
}

async function crear(payload) {
  const res = await fetch(`${base}/api/estudiantes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN_DIRECTOR}` },
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json() };
}

async function eliminar(id) {
  await fetch(`${base}/api/estudiantes/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${TOKEN_DIRECTOR}` },
  });
}

test('rechaza nombres con números', async () => {
  const r = await crear({ estudiante: estudiante({ apellido_paterno: 'Quispe123' }) });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /apellido paterno.*solo puede contener letras/i);

  const r2 = await crear({ estudiante: estudiante({ nombre1: '4NA' }) });
  assert.equal(r2.status, 400);
  assert.match(r2.body.error, /primer nombre.*solo puede contener letras/i);
});

test('rechaza documento con letras y documentos muy cortos', async () => {
  const conLetras = await crear({ estudiante: estudiante({ numero_documento: '81235AB' }) });
  assert.equal(conLetras.status, 400);
  assert.match(conLetras.body.error, /número de documento.*solo números/i);

  const corto = await crear({ estudiante: estudiante({ numero_documento: '12' }) });
  assert.equal(corto.status, 400);
  assert.match(corto.body.error, /al menos 4 dígitos/i);
});

test('acepta documento alfanumérico solo si es pasaporte', async () => {
  const pasaporte = await crear({
    estudiante: estudiante({ tipo_documento: 'Pasaporte', numero_documento: 'AB123456' }),
  });
  assert.equal(pasaporte.status, 201, JSON.stringify(pasaporte.body));
  await eliminar(pasaporte.body.id_estudiante);
});

test('rechaza teléfonos con letras', async () => {
  const r = await crear({
    estudiante: estudiante(),
    domicilio: {
      departamento: 'La Paz',
      provincia: 'Murillo',
      seccion_municipio: 'Central',
      localidad_comunidad: 'La Paz',
      zona_barrio_villa: 'Sopocachi',
      avenida_calle: 'Av. 6 de Agosto',
      numero_vivienda: '123',
      telefono: 'ABC12345',
      celular: '71234567',
    },
  });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /teléfono.*entre 6 y 15 dígitos/i);
});

test('rechaza tutores con números en el nombre y carnets con letras', async () => {
  const nombreMalo = await crear({
    estudiante: estudiante(),
    tutores: [
      {
        nombre: 'Tutor 1',
        apellido_paterno: 'Pérez',
        parentesco: 'Madre',
        carnet_identidad: '1234567',
      },
    ],
  });
  assert.equal(nombreMalo.status, 400);
  assert.match(nombreMalo.body.error, /Tutor 1: el nombre.*solo puede contener letras/i);

  const carnetMalo = await crear({
    estudiante: estudiante(),
    tutores: [
      {
        nombre: 'María',
        apellido_paterno: 'Pérez',
        parentesco: 'Madre',
        carnet_identidad: '12AB67',
      },
    ],
  });
  assert.equal(carnetMalo.status, 400);
  assert.match(carnetMalo.body.error, /carnet de identidad.*solo números/i);
});

test('rechaza fechas imposibles, futuras y sexo inválido', async () => {
  const imposible = await crear({ estudiante: estudiante({ fecha_nacimiento: '2012-02-31' }) });
  assert.equal(imposible.status, 400);
  assert.match(imposible.body.error, /no existe en el calendario/i);

  const futura = await crear({ estudiante: estudiante({ fecha_nacimiento: '2999-01-01' }) });
  assert.equal(futura.status, 400);
  assert.match(futura.body.error, /no puede ser futura/i);

  const sexo = await crear({ estudiante: estudiante({ sexo: 'Otro' }) });
  assert.equal(sexo.status, 400);
  assert.match(sexo.body.error, /sexo debe ser uno de/i);
});

test('un envío inválido no crea ningún estudiante', async () => {
  const { rows } = await q(`SELECT COUNT(*)::int AS n FROM "Estudiante" WHERE "codigo_sie_cee" LIKE $1`, [
    `${PREFIJO}%`,
  ]);
  assert.equal(rows[0].n, 0);
});

test('no exige gestión académica si solo viene la capacidad por defecto', async () => {
  const r = await crear({
    estudiante: estudiante(),
    gestion_academica: {
      curso: { gestion: '', grado: '', paralelo: '' },
      cupo: { capacidad: '35', disponible: '' },
      tutor: { ci: '', nombre: '' },
      control_inscripcion: { estado: '', fecha: '' },
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await eliminar(r.body.id_estudiante);
});

test('un estudiante válido se puede registrar y eliminar', async () => {
  const r = await crear({ estudiante: estudiante() });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.ok(r.body.id_estudiante);

  const detalle = await fetch(`${base}/api/estudiantes/${r.body.id_estudiante}`, { headers: { Authorization: `Bearer ${TOKEN_DIRECTOR}` } });
  assert.equal(detalle.status, 200);
  const body = await detalle.json();
  assert.equal(body.estudiante.apellido_paterno, 'Quispe');

  await eliminar(r.body.id_estudiante);
  const borrado = await fetch(`${base}/api/estudiantes/${r.body.id_estudiante}`, { headers: { Authorization: `Bearer ${TOKEN_DIRECTOR}` } });
  assert.equal(borrado.status, 404);
});

test('solo el director puede eliminar estudiantes', async () => {
  const r = await crear({ estudiante: estudiante() });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.id_estudiante;

  const sinSesion = await fetch(`${base}/api/estudiantes/${id}`, { method: 'DELETE' });
  assert.equal(sinSesion.status, 401);

  const tokenSecretaria = firmarSesion({ id: 2, rol: 'SECRETARIA', nombre: 'Mauricio Alanes' });
  const secretaria = await fetch(`${base}/api/estudiantes/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenSecretaria}` },
  });
  assert.equal(secretaria.status, 403);

  // El estudiante sigue existiendo tras los intentos no autorizados.
  const detalle = await fetch(`${base}/api/estudiantes/${id}`, { headers: { Authorization: `Bearer ${TOKEN_DIRECTOR}` } });
  assert.equal(detalle.status, 200);

  // El director sí puede eliminarlo.
  const tokenDirector = firmarSesion({ id: 1, rol: 'ADMINISTRADOR', nombre: 'Jairo Flores' });
  const director = await fetch(`${base}/api/estudiantes/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenDirector}` },
  });
  assert.equal(director.status, 200);
});

test('rechaza números negativos y nombres de tutor con números', async () => {
  const baseGa = {
    curso: { gestion: '2026', grado: '3', paralelo: 'A' },
    cupo: { capacidad: '35', disponible: '' },
    tutor: { ci: '1234567', nombre: 'Tutor Prueba' },
    control_inscripcion: { estado: '', fecha: '2026-02-10' },
  };

  const negativo = await crear({
    estudiante: estudiante(),
    gestion_academica: { ...baseGa, curso: { ...baseGa.curso, gestion: '-2026' } },
  });
  assert.equal(negativo.status, 400);
  assert.match(negativo.body.error, /no puede ser negativo/i);

  const nombreMalo = await crear({
    estudiante: estudiante(),
    gestion_academica: { ...baseGa, tutor: { ci: '1234567', nombre: 'Tutor 123' } },
  });
  assert.equal(nombreMalo.status, 400);
  assert.match(nombreMalo.body.error, /nombre del tutor.*solo puede contener letras/i);
});

test('rechaza usuarios y contraseñas con formato inválido', async () => {
  const conEspacios = await fetch(`${base}/api/usuarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN_DIRECTOR}` },
    body: JSON.stringify({ usuario: 'ana perez', contrasena: 'Clave123', rol: 'TUTOR', nombre: 'Ana Pérez' }),
  });
  assert.equal(conEspacios.status, 400);
  assert.match((await conEspacios.json()).error, /usuario.*solo puede contener letras, números/i);

  const nombreMalo = await fetch(`${base}/api/usuarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN_DIRECTOR}` },
    body: JSON.stringify({ usuario: 'ana_qa', contrasena: 'Clave123', rol: 'TUTOR', nombre: 'Ana 123' }),
  });
  assert.equal(nombreMalo.status, 400);

  const claveCorta = await fetch(`${base}/api/usuarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN_DIRECTOR}` },
    body: JSON.stringify({ usuario: 'ana_qa', contrasena: '123', rol: 'TUTOR', nombre: 'Ana Pérez' }),
  });
  assert.equal(claveCorta.status, 400);
  assert.match((await claveCorta.json()).error, /al menos 6 caracteres/i);
});

test('un usuario válido se puede crear y eliminar', async () => {
  const res = await fetch(`${base}/api/usuarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN_DIRECTOR}` },
    body: JSON.stringify({ usuario: 'qa_usuario', contrasena: 'Clave123', rol: 'TUTOR', nombre: 'Usuario QA' }),
  });
  const creado = await res.json();
  assert.equal(res.status, 201, JSON.stringify(creado));
  const borrado = await fetch(`${base}/api/usuarios/${creado.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${TOKEN_DIRECTOR}` } });
  assert.equal(borrado.status, 200);
});
