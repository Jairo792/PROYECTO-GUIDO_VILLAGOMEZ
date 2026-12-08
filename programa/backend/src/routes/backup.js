import { Router } from 'express';
import {
  listarBackups,
  crearBackup,
  eliminarBackup,
  exportarDatos,
  cifrarPayload,
  normalizarPayload,
  leerPayload,
  importarDatos,
  resumen,
  rutaBackup,
  marca,
} from '../services/backup.service.js';
import { emitirCambio } from '../services/eventos.js';
import { requiereRol } from '../services/sesion.service.js';

const r = Router();

// Solo el director de la unidad puede exportar, restaurar o borrar copias.
r.use(requiereRol('ADMINISTRADOR'));

function responderError(res, e) {
  const status = e.status || 500;
  res.status(status).json({ error: e.message || 'Error interno' });
}

// Estado actual: cantidad de filas por tabla.
r.get('/resumen', async (_req, res) => {
  try {
    res.json(await resumen());
  } catch (e) {
    responderError(res, e);
  }
});

// Descarga cifrada del estado actual (requiere contraseña en el cuerpo).
r.post('/descargar', async (req, res) => {
  try {
    const { contrasena } = req.body || {};
    const payload = await exportarDatos();
    const sobre = cifrarPayload(payload, contrasena);
    const archivo = `backup-${marca()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${archivo}"`);
    res.send(JSON.stringify(sobre, null, 2));
  } catch (e) {
    responderError(res, e);
  }
});

// Lista las copias guardadas en el servidor.
r.get('/', async (_req, res) => {
  try {
    res.json(await listarBackups());
  } catch (e) {
    responderError(res, e);
  }
});

// Crea una copia cifrada y la guarda en el servidor.
r.post('/', async (req, res) => {
  try {
    const { contrasena } = req.body || {};
    const creado = await crearBackup(contrasena);
    emitirCambio('respaldo', { accion: 'crear', archivo: creado.archivo });
    res.status(201).json(creado);
  } catch (e) {
    responderError(res, e);
  }
});

// Descarga una copia guardada (ya viene cifrada en disco).
r.get('/:archivo/descargar', async (req, res) => {
  try {
    const { base, destino } = await rutaBackup(req.params.archivo);
    res.download(destino, base);
  } catch (e) {
    responderError(res, e);
  }
});

// Restaura. Acepta { archivo } (copia guardada) o { datos } (contenido subido),
// más { contrasena }. Antes de restaurar guarda una copia cifrada del estado actual.
r.post('/restaurar', async (req, res) => {
  try {
    const { archivo, datos, contrasena } = req.body || {};

    if (archivo) {
      // Se descifra primero para no perderla si el respaldo de seguridad coincide en nombre.
      const { base, payload } = await leerPayload(archivo, contrasena);
      const respaldoPrevio = await crearBackup(contrasena);
      const restaurado = await importarDatos(payload);
      emitirCambio('datos', { accion: 'restaurar' });
      emitirCambio('respaldo', { accion: 'crear', archivo: respaldoPrevio.archivo });
      return res.json({ archivo: base, restaurado, respaldoPrevio: respaldoPrevio.archivo });
    }

    if (datos) {
      const payload = normalizarPayload(datos, contrasena);
      const respaldoPrevio = await crearBackup(contrasena);
      const restaurado = await importarDatos(payload);
      emitirCambio('datos', { accion: 'restaurar' });
      emitirCambio('respaldo', { accion: 'crear', archivo: respaldoPrevio.archivo });
      return res.json({ archivo: null, restaurado, respaldoPrevio: respaldoPrevio.archivo });
    }

    throw Object.assign(new Error('Debe indicar una copia a restaurar.'), { status: 400 });
  } catch (e) {
    responderError(res, e);
  }
});

// Elimina una copia guardada.
r.delete('/:archivo', async (req, res) => {
  try {
    const resultado = await eliminarBackup(req.params.archivo);
    emitirCambio('respaldo', { accion: 'eliminar', archivo: req.params.archivo });
    res.json(resultado);
  } catch (e) {
    responderError(res, e);
  }
});

export default r;
