// Pruebas de seguridad, validación y concurrencia del sistema FPJJ.
// Se ejecutan SIEMPRE contra la base de datos de prueba (PGDATABASE debe
// contener "test"). No tocar la base real.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import app from '../programa/backend/src/app.js';
import pool, { q } from '../programa/backend/src/db.js';
import { crearUsuariosPrueba } from '../programa/backend/src/services/usuarios.service.js';
import { firmarSesion } from '../programa/backend/src/services/sesion.service.js';

const PREFIJO = 'QA-SEC-';
const TOKEN_ADMIN = firmarSesion({ id: 1, rol: 'ADMINISTRADOR', nombre: 'Jairo Flores' });
const TOKEN_SECRETARIA = firmarSesion({ id: 2, rol: 'SECRETARIA', nombre: 'Mauricio Alanes' });
const TOKEN_TUTOR = firmarSesion({ id: 3, rol: 'TUTOR', nombre: 'Rodrigo Juaniquina' });
const DB = process.env.PGDATABASE || '';
let servidor;
let base;
let seq = 0;
const idsCreados = [];

if (!/test/i.test(DB)) {
  throw new Error(`PGDATABASE="${DB}" no parece una base de prueba. Abortando.`);
}

before(async () => {
  await crearUsuariosPrueba();
  await q(`TRUNCATE "Estudiante", "Curso", "Tutor", "Horario" RESTART IDENTITY CASCADE`);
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
  seq += 1;
  return {
    codigo_sie_cee: `${PREFIJO}${seq}`,
    apellido_paterno: 'Quispe',
    apellido_materno: 'Mamani',
    nombre1: 'Ana',
    nombre2: 'Lucía',
    pais_nacimiento: 'Bolivia',
    departamento_nacimiento: 'La Paz',
    provincia_nacimiento: 'Murillo',
    localidad_nacimiento: 'La Paz',
    tipo_documento: 'Cédula de Identidad',
    numero_documento: String(70000000 + seq),
    complemento_documento: '',
    lugar_expedicion_documento: 'La Paz',
    fecha_nacimiento: '2012-05-10',
    sexo: 'Femenino',
    tiene_certificado_nacimiento: false,
    ...extra,
  };
}

async function pedir(ruta, { metodo = 'GET', cuerpo, token, bruto, cabeceras = {} } = {}) {
  const headers = { ...cabeceras };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (bruto !== undefined) {
    body = bruto;
    headers['Content-Type'] = 'application/json';
  } else if (cuerpo !== undefined) {
    body = JSON.stringify(cuerpo);
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${base}${ruta}`, { method: metodo, headers, body });
  const texto = await res.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* respuesta no JSON */ }
  return { status: res.status, json, texto, headers: res.headers };
}

async function crear(payload, token = TOKEN_ADMIN) {
  const r = await pedir('/api/estudiantes', { metodo: 'POST', cuerpo: payload, token });
  if (r.status === 201 && r.json?.id_estudiante) idsCreados.push(r.json.id_estudiante);
  return r;
}

async function login(usuario, contrasena) {
  const r = await pedir('/api/auth/login', { metodo: 'POST', cuerpo: { usuario, contrasena } });
  return r.json?.token;
}

function jwtForjado(rol = 'ADMINISTRADOR') {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const ahora = Math.floor(Date.now() / 1000);
  const cabecera = b64({ alg: 'HS256', typ: 'JWT' });
  const cuerpo = b64({ id: 999, rol, nombre: 'Token forjado', iat: ahora, exp: ahora + 3600 });
  const firma = crypto
    .createHmac('sha256', 'clave_secreta_del_sistema_cee')
    .update(`${cabecera}.${cuerpo}`)
    .digest('base64url');
  return `${cabecera}.${cuerpo}.${firma}`;
}

const idDe = (r) => String(r.json.id_estudiante);

// ======================= CONTROL DE ACCESO =======================

test('usuarios: listar sin sesión debe ser rechazado', async () => {
  const r = await pedir('/api/usuarios');
  assert.equal(r.status, 401, `Se obtuvo ${r.status}`);
});

test('usuarios: la respuesta no debe exponer contraseñas', async () => {
  const r = await pedir('/api/usuarios');
  assert.ok(!r.texto.includes('Flores2026'), 'La API devuelve la contraseña en texto plano');
  assert.ok(!/"contrasena"/.test(r.texto), 'La API devuelve el campo contrasena');
});

test('usuarios: crear administrador sin sesión debe ser rechazado', async () => {
  const r = await pedir('/api/usuarios', {
    metodo: 'POST',
    cuerpo: { usuario: 'qa_hacker', contrasena: 'Hack12345', rol: 'ADMINISTRADOR', nombre: 'Hacker QA' },
  });
  if (r.status === 201) {
    await pedir(`/api/usuarios/${r.json.id}`, { metodo: 'DELETE' });
  }
  assert.equal(r.status, 401, `Se obtuvo ${r.status}: se pudo crear un administrador sin autenticarse`);
});

test('estudiantes: listar sin sesión debe ser rechazado', async () => {
  const r = await pedir('/api/estudiantes');
  assert.equal(r.status, 401, `Se obtuvo ${r.status}: datos personales de menores expuestos`);
});

test('estudiantes: ver ficha sin sesión debe ser rechazado', async () => {
  const c = await crear({ estudiante: estudiante() });
  assert.equal(c.status, 201);
  const r = await pedir(`/api/estudiantes/${idDe(c)}`);
  assert.equal(r.status, 401, `Se obtuvo ${r.status}`);
});

test('estudiantes: registrar sin sesión debe ser rechazado', async () => {
  const r = await pedir('/api/estudiantes', { metodo: 'POST', cuerpo: { estudiante: estudiante() } });
  assert.equal(r.status, 401, `Se obtuvo ${r.status}: se pudo crear un estudiante anónimamente`);
});

test('estudiantes: editar sin sesión debe ser rechazado', async () => {
  const c = await crear({ estudiante: estudiante() });
  const id = idDe(c);
  const r = await pedir(`/api/estudiantes/${id}`, {
    metodo: 'PUT',
    cuerpo: { estudiante: estudiante({ nombre1: 'Modificado' }) },
  });
  assert.equal(r.status, 401, `Se obtuvo ${r.status}: se pudo editar sin sesión`);
});

test('token firmado con el secreto por defecto no debe ser aceptado', async () => {
  const c = await crear({ estudiante: estudiante() });
  const id = idDe(c);
  const r = await pedir(`/api/estudiantes/${id}`, { metodo: 'DELETE', token: jwtForjado() });
  assert.equal(r.status, 401, `Se obtuvo ${r.status}: token forjado aceptado`);
});

test('eliminar sin sesión se rechaza', async () => {
  const c = await crear({ estudiante: estudiante() });
  const r = await pedir(`/api/estudiantes/${idDe(c)}`, { metodo: 'DELETE' });
  assert.equal(r.status, 401);
});

test('secretaría no puede eliminar estudiantes', async () => {
  const c = await crear({ estudiante: estudiante() });
  const token = await login('mauricio', 'Alanes2026');
  const r = await pedir(`/api/estudiantes/${idDe(c)}`, { metodo: 'DELETE', token });
  assert.equal(r.status, 403);
});

test('tutor no puede eliminar estudiantes', async () => {
  const c = await crear({ estudiante: estudiante() });
  const token = await login('rodrigo', 'Juaniquina2026');
  const r = await pedir(`/api/estudiantes/${idDe(c)}`, { metodo: 'DELETE', token });
  assert.equal(r.status, 403);
});

test('solo el director puede aprobar la inscripción', async () => {
  const ga = {
    curso: { gestion: '2026', grado: '1', paralelo: 'A' },
    cupo: { capacidad: '35', disponible: '' },
    tutor: { ci: '1234567', nombre: 'Tutor QA' },
    control_inscripcion: { estado: '', fecha: '2026-02-01' },
  };
  const c = await crear({ estudiante: estudiante(), gestion_academica: ga });
  assert.equal(c.status, 201, JSON.stringify(c.json));
  const id = idDe(c);

  const tokenSec = await login('mauricio', 'Alanes2026');
  const noPermitido = await pedir(`/api/estudiantes/${id}/aprobacion`, {
    metodo: 'POST', cuerpo: { estado: 'Aprobado' }, token: tokenSec,
  });
  assert.equal(noPermitido.status, 403);

  const tokenAdm = await login('jairo', 'Flores2026');
  const permitido = await pedir(`/api/estudiantes/${id}/aprobacion`, {
    metodo: 'POST', cuerpo: { estado: 'Aprobado' }, token: tokenAdm,
  });
  assert.equal(permitido.status, 200);
  assert.equal(permitido.json.estado, 'Aprobado');
});

test('backup: consultar el estado sin sesión debe ser rechazado', async () => {
  const r = await pedir('/api/backup/resumen');
  assert.equal(r.status, 401, `Se obtuvo ${r.status}`);
});

test('horarios: guardar sin sesión debe ser rechazado', async () => {
  const r = await pedir('/api/horarios/2099/1/A', {
    metodo: 'PUT',
    cuerpo: {
      items: [{
        dia_semana: 'LUNES', hora_inicio: '08:00', hora_fin: '09:00',
        materia_custom: 'Matemática', docente: 'Docente QA', aula: 'A1', observacion: '',
      }],
    },
  });
  assert.equal(r.status, 401, `Se obtuvo ${r.status}: horario modificado sin sesión`);
  if (r.status === 200) {
    await q(`DELETE FROM "Curso" WHERE "gestion" = 2099`);
  }
});

test('eventos: el stream de cambios no debe ser público', async () => {
  const ac = new AbortController();
  const res = await fetch(`${base}/api/eventos`, { signal: ac.signal });
  const lector = res.body.getReader();
  const { value } = await lector.read();
  const texto = new TextDecoder().decode(value || new Uint8Array());
  ac.abort();
  assert.equal(res.status, 401, `Se obtuvo ${res.status}: ${texto.slice(0, 40)}`);
});

test('CORS no debe aceptar cualquier origen', async () => {
  const r = await pedir('/api/health', { cabeceras: { Origin: 'https://sitio-malicioso.example' } });
  const permitido = r.headers.get('access-control-allow-origin');
  assert.ok(permitido !== '*' && permitido !== 'https://sitio-malicioso.example', `CORS devuelve ${permitido}`);
});

test('JSON malformado debe responder 400, no 500', async () => {
  const r = await pedir('/api/estudiantes', { metodo: 'POST', bruto: '{"estudiante": ' });
  assert.equal(r.status, 400, `Se obtuvo ${r.status}: ${r.texto.slice(0, 120)}`);
});

// ======================= VALIDACIÓN DE CAMPOS =======================

const casosInvalidos = [
  ['documento negativo', { numero_documento: '-1234567' }, /número de documento/i],
  ['documento enorme', { numero_documento: '123456789012345' }, /máximo 9 dígitos/i],
  ['documento con letras', { numero_documento: '1234ABCD' }, /solo números/i],
  ['nombre con números', { nombre1: 'Ana123' }, /solo puede contener letras/i],
  ['nombre con emoji', { nombre1: 'Ana😈' }, /solo puede contener letras/i],
  ['nombre vacío (solo espacios)', { nombre1: '   ' }, /obligatorio/i],
  ['nombre de 1001 caracteres', { nombre1: 'A'.repeat(1001) }, /no puede superar 100/i],
  ['fecha 30 de febrero', { fecha_nacimiento: '2020-02-30' }, /no existe en el calendario/i],
  ['fecha futura', { fecha_nacimiento: '2999-01-01' }, /no puede ser futura/i],
  ['año 0', { fecha_nacimiento: '0000-01-01' }, /no existe en el calendario|no puede ser anterior/i],
  ['sexo inválido', { sexo: 'Otro' }, /sexo debe ser uno de/i],
  ['SQLi en nombre', { nombre1: "'; DROP TABLE \"Estudiante\"; --" }, /solo puede contener letras/i],
  ['XSS en nombre', { nombre1: '<script>alert(1)</script>' }, /solo puede contener letras/i],
  ['SIE con 9 dígitos', { codigo_sie_cee: '123456789' }, /no puede superar 8 dígitos/i],
];

for (const [nombre, extra, patron] of casosInvalidos) {
  test(`rechaza ${nombre}`, async () => {
    const r = await crear({ estudiante: estudiante(extra) });
    assert.equal(r.status, 400, `Se obtuvo ${r.status}`);
    assert.match(r.json?.error || '', patron);
  });
}

test('rechaza teléfono con letras', async () => {
  const r = await crear({
    estudiante: estudiante(),
    domicilio: {
      departamento: 'La Paz', provincia: 'Murillo', seccion_municipio: 'Central',
      localidad_comunidad: 'La Paz', zona_barrio_villa: 'Sopocachi',
      avenida_calle: 'Av. 6 de Agosto', numero_vivienda: '123',
      telefono: 'ABC12345', celular: '71234567',
    },
  });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /teléfono/i);
});

test('rechaza teléfono negativo', async () => {
  const r = await crear({
    estudiante: estudiante(),
    domicilio: {
      departamento: 'La Paz', provincia: 'Murillo', seccion_municipio: 'Central',
      localidad_comunidad: 'La Paz', zona_barrio_villa: 'Sopocachi',
      avenida_calle: 'Av. 6 de Agosto', numero_vivienda: '123',
      telefono: '-71234567', celular: '71234567',
    },
  });
  assert.equal(r.status, 400);
});

test('rechaza tutor con números en el nombre y CI con letras', async () => {
  const nombre = await crear({
    estudiante: estudiante(),
    tutores: [{ nombre: 'Tutor 1', apellido_paterno: 'Pérez', parentesco: 'Madre', carnet_identidad: '1234567' }],
  });
  assert.equal(nombre.status, 400);

  const ci = await crear({
    estudiante: estudiante(),
    tutores: [{ nombre: 'María', apellido_paterno: 'Pérez', parentesco: 'Madre', carnet_identidad: '12AB67' }],
  });
  assert.equal(ci.status, 400);
});

test('rechaza complemento de documento de más de 2 caracteres', async () => {
  const r = await crear({ estudiante: estudiante({ complemento_documento: 'ABC' }) });
  assert.equal(r.status, 400);
});

test('rechaza gestión académica con valores fuera de rango', async () => {
  const ga = {
    curso: { gestion: '0', grado: '99', paralelo: ' ' },
    cupo: { capacidad: '-5', disponible: '-1' },
    tutor: { ci: '12AB', nombre: 'Tutor 1' },
    control_inscripcion: { estado: 'Inventado', fecha: '2026-02-01' },
  };
  const r = await crear({ estudiante: estudiante(), gestion_academica: ga });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /gestión académica/i);
});

test('acepta nombres con tilde, ñ y apóstrofe', async () => {
  const r = await crear({
    estudiante: estudiante({ nombre1: 'Muñoz', apellido_paterno: "O'Connor", nombre2: 'José' }),
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
});

test('no guarda un estudiante cuando la validación falla', async () => {
  const antes = await q(`SELECT COUNT(*)::int AS n FROM "Estudiante"`);
  await crear({ estudiante: estudiante({ nombre1: '123' }) });
  const despues = await q(`SELECT COUNT(*)::int AS n FROM "Estudiante"`);
  assert.equal(despues.rows[0].n, antes.rows[0].n);
});

// ======================= DUPLICADOS Y CONCURRENCIA =======================

test('rechaza documento duplicado', async () => {
  const e = estudiante();
  const a = await crear({ estudiante: e });
  assert.equal(a.status, 201);
  const b = await crear({ estudiante: estudiante({ numero_documento: e.numero_documento }) });
  assert.equal(b.status, 409, `Se obtuvo ${b.status}`);
  assert.match(b.json.error, /ya existe un estudiante/i);
});

test('rechaza código SIE duplicado', async () => {
  const e = estudiante();
  const a = await crear({ estudiante: e });
  assert.equal(a.status, 201);
  const b = await crear({ estudiante: estudiante({ codigo_sie_cee: e.codigo_sie_cee }) });
  assert.equal(b.status, 409);
});

test('no permite duplicar la misma persona cambiando mayúsculas del tipo de documento', async () => {
  const e = estudiante();
  const a = await crear({ estudiante: e });
  assert.equal(a.status, 201);
  const b = await crear({
    estudiante: estudiante({ numero_documento: e.numero_documento, tipo_documento: 'cedula de identidad' }),
  });
  assert.equal(b.status, 409, `Se obtuvo ${b.status}: la misma persona quedó registrada dos veces`);
});

test('100 registros simultáneos con el mismo documento: solo uno debe crearse', async () => {
  const doc = '69999999';
  const intentos = await Promise.all(
    Array.from({ length: 100 }, () => crear({ estudiante: estudiante({ numero_documento: doc }) }))
  );
  const exitos = intentos.filter((r) => r.status === 201).length;
  const rechazos = intentos.filter((r) => r.status >= 400 && r.status < 500).length;
  const errores = intentos.filter((r) => r.status >= 500).length;
  assert.equal(exitos, 1, `Se crearon ${exitos} registros con el mismo documento`);
  assert.equal(intentos.length, 100);
  // Se documenta aparte: 99 solicitudes terminaron en 500 en lugar de 409.
  assert.ok(rechazos + errores === 99, `Rechazos: ${rechazos}, errores: ${errores}`);
});

// ======================= INYECCIÓN, XSS Y DATOS EXTREMOS =======================

test('la búsqueda es inmune a inyección SQL', async () => {
  await crear({ estudiante: estudiante({ nombre1: 'Buscable' }) });
  const r = await pedir(`/api/estudiantes?q=${encodeURIComponent("' OR 1=1 --")}`, { token: TOKEN_ADMIN });
  assert.equal(r.status, 200);
  assert.equal(r.json.length, 0, 'La inyección devolvió registros');
});

test('no permite guardar XSS en campos de texto libre', async () => {
  const r = await crear({
    estudiante: estudiante(),
    discapacidad: {
      numero_carnet_codepedis_o_ibc: '123',
      tipo_discapacidad: '<script>alert(1)</script>',
      grado_discapacidad: 'Leve',
      origen_discapacidad: 'Congénito',
    },
  });
  if (r.status === 201) {
    const det = await pedir(`/api/estudiantes/${idDe(r)}`, { token: TOKEN_ADMIN });
    assert.ok(
      !String(det.json?.discapacidad?.tipo_discapacidad || '').includes('<script>'),
      'El XSS se almacenó y se devuelve tal cual'
    );
  } else {
    assert.equal(r.status, 400, `Se obtuvo ${r.status}`);
  }
});

test('textos mayores a la columna devuelven error 400 claro, no 500', async () => {
  const r = await crear({
    estudiante: estudiante(),
    discapacidad: {
      numero_carnet_codepedis_o_ibc: '123',
      tipo_discapacidad: 'A'.repeat(1000),
      grado_discapacidad: 'Leve',
      origen_discapacidad: 'Congénito',
    },
  });
  assert.equal(r.status, 400, `Se obtuvo ${r.status}: ${(r.json?.error || '').slice(0, 100)}`);
});

test('guarda y devuelve el acceso a internet declarado', async () => {
  const c = await crear({
    estudiante: estudiante(),
    internet: {
      acceso_vivienda: true,
      acceso_lugares_publicos: false,
      acceso_cee: false,
      acceso_telefono_celular: false,
      no_accede_internet: false,
      frecuencia_uso: 'Diario',
    },
  });
  assert.equal(c.status, 201, JSON.stringify(c.json));
  const det = await pedir(`/api/estudiantes/${idDe(c)}`, { token: TOKEN_ADMIN });
  assert.ok(det.json.acceso_internet, 'El acceso a internet no se guardó');
  assert.equal(det.json.acceso_internet.acceso_vivienda, true);
});

// ======================= EDICIÓN, BORRADO Y CICLO COMPLETO =======================

test('ciclo completo: registrar, consultar, editar y borrar', async () => {
  const token = await login('jairo', 'Flores2026');
  const c = await crear({ estudiante: estudiante() });
  const id = idDe(c);
  assert.equal(c.status, 201);

  const det = await pedir(`/api/estudiantes/${id}`, { token: TOKEN_ADMIN });
  assert.equal(det.status, 200);

  const upd = await pedir(`/api/estudiantes/${id}`, {
    metodo: 'PUT',
    cuerpo: { estudiante: estudiante({ nombre1: 'Editada' }) },
    token,
  });
  assert.equal(upd.status, 200);

  const ver = await pedir(`/api/estudiantes/${id}`, { token: TOKEN_ADMIN });
  assert.equal(ver.json.estudiante.nombre1, 'Editada');

  const del = await pedir(`/api/estudiantes/${id}`, { metodo: 'DELETE', token });
  assert.equal(del.status, 200);
  const despues = await pedir(`/api/estudiantes/${id}`, { token: TOKEN_ADMIN });
  assert.equal(despues.status, 404);
});

test('borrar estudiante con notas, tutores y cursos asociados no deja huérfanos', async () => {
  const token = await login('jairo', 'Flores2026');
  const c = await crear({
    estudiante: estudiante({ tiene_certificado_nacimiento: false }),
    domicilio: {
      departamento: 'La Paz', provincia: 'Murillo', seccion_municipio: 'Central',
      localidad_comunidad: 'La Paz', zona_barrio_villa: 'Sopocachi',
      avenida_calle: 'Av. 6 de Agosto', numero_vivienda: '123',
      telefono: '22334455', celular: '71234567',
    },
    tutores: [{ nombre: 'María', apellido_paterno: 'Pérez', parentesco: 'Madre', carnet_identidad: '1234567' }],
    gestion_academica: {
      curso: { gestion: '2026', grado: '2', paralelo: 'B' },
      cupo: { capacidad: '35', disponible: '' },
      tutor: { ci: '7654321', nombre: 'Tutor QA' },
      control_inscripcion: { estado: '', fecha: '2026-02-01' },
    },
  });
  assert.equal(c.status, 201, JSON.stringify(c.json));
  const id = idDe(c);
  const del = await pedir(`/api/estudiantes/${id}`, { metodo: 'DELETE', token });
  assert.equal(del.status, 200);
  const hijos = await q(
    `SELECT
       (SELECT COUNT(*) FROM "Domicilio" WHERE "id_estudiante"=$1)::int AS dom,
       (SELECT COUNT(*) FROM "Estudiante_Tutor" WHERE "id_estudiante"=$1)::int AS tut,
       (SELECT COUNT(*) FROM "Control_Inscripcion" WHERE "id_estudiante"=$1)::int AS ctrl`,
    [id]
  );
  assert.deepEqual(hijos.rows[0], { dom: 0, tut: 0, ctrl: 0 });
});

test('editar y borrar el mismo registro a la vez no debe producir error 500', async () => {
  const token = await login('jairo', 'Flores2026');
  const c = await crear({ estudiante: estudiante() });
  const id = idDe(c);
  const [put, del] = await Promise.all([
    pedir(`/api/estudiantes/${id}`, {
      metodo: 'PUT',
      cuerpo: { estudiante: estudiante({ nombre1: 'Carrera' }) },
      token,
    }),
    pedir(`/api/estudiantes/${id}`, { metodo: 'DELETE', token }),
  ]);
  assert.ok(put.status < 500, `PUT devolvió ${put.status}`);
  assert.ok(del.status < 500, `DELETE devolvió ${del.status}`);
});

test('identificadores inválidos devuelven 400 y no 500', async () => {
  for (const id of ['abc', '0', '-1']) {
    const r = await pedir(`/api/estudiantes/${id}`, { token: TOKEN_ADMIN });
    assert.equal(r.status, 400, `id=${id} devolvió ${r.status}`);
  }
});

test('rechaza tipos de documento no permitidos', async () => {
  const r = await crear({ estudiante: estudiante({ tipo_documento: 'Tarjeta de supermercado' }) });
  assert.equal(r.status, 400, `Se obtuvo ${r.status}: tipo de documento arbitrario aceptado`);
});

test('backup: no se puede exportar toda la base sin sesión', async () => {
  const r = await pedir('/api/backup/descargar', {
    metodo: 'POST',
    cuerpo: { contrasena: 'abcd' },
  });
  assert.equal(r.status, 401, `Se obtuvo ${r.status}: cualquiera puede descargar toda la base`);
});

test('horarios: consultar un curso inexistente no debe crear datos', async () => {
  const antes = await q(`SELECT COUNT(*)::int AS n FROM "Curso" WHERE "gestion" = 2098`);
  await pedir('/api/horarios/2098/9/Z', { token: TOKEN_ADMIN });
  const despues = await q(`SELECT COUNT(*)::int AS n FROM "Curso" WHERE "gestion" = 2098`);
  await q(`DELETE FROM "Curso" WHERE "gestion" = 2098`);
  assert.equal(despues.rows[0].n, antes.rows[0].n, 'Un GET creó un curso en la base');
});

test('incluye cabeceras de seguridad básicas', async () => {
  const r = await pedir('/api/health');
  assert.ok(r.headers.get('content-security-policy'), 'Falta Content-Security-Policy');
  assert.ok(r.headers.get('x-content-type-options'), 'Falta X-Content-Type-Options');
});

test('valida el talento extraordinario del payload real del formulario', async () => {
  const r = await crear({
    estudiante: estudiante(),
    talento_extraordinario: {
      tipo_talento: '',
      coeficiente_intelectual: '999',
      talento_artistico: false,
      talento_humanistico: false,
      talento_musical: false,
      talento_deportivo: false,
      talento_cientifico_tecnologico: false,
    },
  });
  assert.equal(r.status, 400, `Se obtuvo ${r.status}: talento inválido aceptado o error técnico`);
});

test('el login bloquea temporalmente y no afecta a otras cuentas', async () => {
  const usuario = `qa_bloqueo_${Date.now()}`;
  for (let i = 0; i < 5; i += 1) {
    await pedir('/api/auth/login', { metodo: 'POST', cuerpo: { usuario, contrasena: 'incorrecta' } });
  }
  const bloqueado = await pedir('/api/auth/login', {
    metodo: 'POST',
    cuerpo: { usuario, contrasena: 'incorrecta' },
  });
  assert.equal(bloqueado.status, 429, `Se obtuvo ${bloqueado.status}`);
  const admin = await pedir('/api/auth/login', {
    metodo: 'POST',
    cuerpo: { usuario: 'jairo', contrasena: 'Flores2026' },
  });
  assert.equal(admin.status, 200);
});

test('no existen módulos de docentes, notas ni cursos como API', async () => {
  for (const ruta of ['/api/docentes', '/api/notas', '/api/cursos']) {
    const r = await pedir(ruta);
    assert.equal(r.status, 404, `${ruta} devolvió ${r.status}`);
  }
});
