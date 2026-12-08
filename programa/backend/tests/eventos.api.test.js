// Prueba del canal de actualizaciones en vivo (Server-Sent Events).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import pool, { q } from '../src/db.js';
import { firmarSesion } from '../src/services/sesion.service.js';

const PREFIJO = 'QA-SSE-';
const TOKEN_DIRECTOR = firmarSesion({ id: 1, rol: 'ADMINISTRADOR', nombre: 'Jairo Flores' });
let servidor;
let base;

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

function conTimeout(promesa, ms, mensaje) {
  return Promise.race([
    promesa,
    new Promise((_, rechazar) => setTimeout(() => rechazar(new Error(mensaje)), ms)),
  ]);
}

test('el canal SSE avisa cuando otro cliente guarda un estudiante', async () => {
  const control = new AbortController();
  const res = await fetch(`${base}/api/eventos?token=${encodeURIComponent(TOKEN_DIRECTOR)}`, { signal: control.signal });
  assert.match(res.headers.get('content-type') || '', /text\/event-stream/);

  const lector = res.body.getReader();
  const decodificador = new TextDecoder();
  let texto = '';

  async function leerHasta(condicion, mensaje) {
    while (!condicion(texto)) {
      const { value, done } = await conTimeout(lector.read(), 5000, mensaje);
      if (done) throw new Error('El stream se cerró inesperadamente');
      texto += decodificador.decode(value, { stream: true });
    }
  }

  try {
    // Mensaje inicial de conexión
    await leerHasta((t) => t.includes('event: listo'), 'No llegó el mensaje inicial del SSE');

    // Otro "dispositivo" crea un estudiante
    const crear = await fetch(`${base}/api/estudiantes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN_DIRECTOR}` },
      body: JSON.stringify({
        estudiante: {
          codigo_sie_cee: `${PREFIJO}1`,
          apellido_paterno: 'Evento',
          nombre1: 'Prueba',
          pais_nacimiento: 'Bolivia',
          departamento_nacimiento: 'La Paz',
          provincia_nacimiento: 'Murillo',
          localidad_nacimiento: 'La Paz',
          tipo_documento: 'Cédula de Identidad',
          numero_documento: '8899776',
          fecha_nacimiento: '2013-01-15',
          sexo: 'Femenino',
        },
      }),
    });
    const creado = await crear.json();
    assert.equal(crear.status, 201, JSON.stringify(creado));

    await leerHasta((t) => t.includes('"recurso":"estudiantes"'), 'No llegó el evento de estudiantes');
    assert.match(texto, /"accion":"crear"/);

    await fetch(`${base}/api/estudiantes/${creado.id_estudiante}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${TOKEN_DIRECTOR}` },
    });
  } finally {
    control.abort();
  }
});
