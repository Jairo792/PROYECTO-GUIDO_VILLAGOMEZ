import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { q, withTx } from '../db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR_BACKUPS = path.resolve(__dirname, '../../backups');

export const FORMATO = 'cee-backup';
export const FORMATO_CIFRADO = 'cee-backup-cifrado';
export const VERSION = 1;

// Cita un identificador de PostgreSQL (case-sensitive, admite comillas internas).
const qi = (name) => `"${String(name).replace(/"/g, '""')}"`;

class BackupError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Marca de tiempo para nombrar archivos: 20261014-113000-123-ab12
export function marca(fecha = new Date()) {
  const p = (n, len = 2) => String(n).padStart(len, '0');
  const azar = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0');
  return (
    `${fecha.getFullYear()}${p(fecha.getMonth() + 1)}${p(fecha.getDate())}` +
    `-${p(fecha.getHours())}${p(fecha.getMinutes())}${p(fecha.getSeconds())}` +
    `-${p(fecha.getMilliseconds(), 3)}-${azar}`
  );
}

// Todas las tablas base del esquema public (incluye catálogos y datos).
export async function listarTablas() {
  const { rows } = await q(
    `SELECT c.relname AS tabla
       FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relkind = 'r'
      ORDER BY c.relname`
  );
  return rows.map((r) => r.tabla);
}

// Columnas con secuencia (serial/identity), para reajustar los contadores.
async function columnasSerial() {
  const { rows } = await q(
    `SELECT c.relname AS tabla, a.attname AS columna
       FROM pg_class c
       JOIN pg_attribute a ON a.attrelid = c.oid
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relkind = 'r'
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND (a.attidentity <> ''
             OR pg_get_serial_sequence(quote_ident(c.relname), a.attname) IS NOT NULL)
      ORDER BY c.relname, a.attnum`
  );
  return rows;
}

// Conteo de filas por tabla (para mostrar el estado actual).
export async function resumen() {
  const tablas = await listarTablas();
  const salida = {};
  for (const t of tablas) {
    const { rows } = await q(`SELECT COUNT(*)::int AS n FROM ${qi(t)}`);
    salida[t] = rows[0].n;
  }
  return salida;
}

// Exporta TODOS los datos a un objeto JSON portable.
export async function exportarDatos() {
  const tablas = await listarTablas();
  const datos = {};
  for (const t of tablas) {
    const { rows } = await q(
      `SELECT COALESCE(json_agg(f), '[]'::json) AS filas
         FROM (SELECT * FROM ${qi(t)}) f`
    );
    datos[t] = rows[0].filas;
  }
  return {
    formato: FORMATO,
    version: VERSION,
    generadoEn: new Date().toISOString(),
    tablas: datos,
  };
}

async function asegurarDir() {
  await fs.mkdir(DIR_BACKUPS, { recursive: true });
}

// ---------- cifrado (AES-256-GCM con clave derivada por scrypt) ----------
const MIN_CLAVE = 4;

export function cifrarPayload(payload, contrasena) {
  const clave = String(contrasena ?? '');
  if (clave.length < MIN_CLAVE) {
    throw new BackupError(400, `La contraseña debe tener al menos ${MIN_CLAVE} caracteres.`);
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(clave, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const claro = Buffer.from(JSON.stringify(payload), 'utf8');
  const cifrado = Buffer.concat([cipher.update(claro), cipher.final()]);
  return {
    formato: FORMATO_CIFRADO,
    version: VERSION,
    cifrado: 'aes-256-gcm',
    kdf: 'scrypt',
    generadoEn: payload?.generadoEn || new Date().toISOString(),
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    datos: cifrado.toString('base64'),
  };
}

export function descifrarPayload(sobre, contrasena) {
  if (!sobre || typeof sobre !== 'object' || sobre.formato !== FORMATO_CIFRADO) {
    throw new BackupError(400, 'El archivo no es una copia cifrada válida.');
  }
  try {
    const salt = Buffer.from(String(sobre.salt), 'base64');
    const iv = Buffer.from(String(sobre.iv), 'base64');
    const key = crypto.scryptSync(String(contrasena ?? ''), salt, 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(Buffer.from(String(sobre.authTag), 'base64'));
    const claro = Buffer.concat([
      decipher.update(Buffer.from(String(sobre.datos), 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(claro.toString('utf8'));
  } catch {
    throw new BackupError(400, 'Contraseña incorrecta o copia dañada.');
  }
}

// Convierte un archivo (cifrado o no) en el payload de datos en claro.
export function normalizarPayload(sobre, contrasena) {
  if (!sobre || typeof sobre !== 'object') {
    throw new BackupError(400, 'El archivo no es una copia de seguridad válida.');
  }
  if (sobre.formato === FORMATO_CIFRADO) return descifrarPayload(sobre, contrasena);
  if (sobre.formato === FORMATO) return sobre;
  throw new BackupError(400, 'El archivo no es una copia de seguridad válida.');
}

// Evita salir de la carpeta de respaldos (path traversal).
function nombreSeguro(nombre) {
  const base = path.basename(String(nombre || ''));
  if (!/^[A-Za-z0-9._-]+\.json$/.test(base)) {
    throw new BackupError(400, 'Nombre de archivo inválido.');
  }
  return base;
}

// Crea una copia CIFRADA en el servidor (carpeta backups/) y devuelve su ficha.
export async function crearBackup(contrasena) {
  await asegurarDir();
  const payload = await exportarDatos();
  const sobre = cifrarPayload(payload, contrasena);
  const archivo = `backup-${marca()}.json`;
  const destino = path.join(DIR_BACKUPS, archivo);
  await fs.writeFile(destino, JSON.stringify(sobre, null, 2), 'utf8');
  const st = await fs.stat(destino);
  return {
    archivo,
    generadoEn: payload.generadoEn,
    fecha: st.mtime.toISOString(),
    bytes: st.size,
    cifrado: true,
  };
}

// Lista las copias guardadas en el servidor, de la más reciente a la más antigua.
export async function listarBackups() {
  await asegurarDir();
  const entradas = await fs.readdir(DIR_BACKUPS, { withFileTypes: true });
  const lista = [];
  for (const e of entradas) {
    if (!e.isFile() || !e.name.endsWith('.json')) continue;
    const ruta = path.join(DIR_BACKUPS, e.name);
    const st = await fs.stat(ruta);
    let cifrado = false;
    try {
      const sobre = JSON.parse(await fs.readFile(ruta, 'utf8'));
      cifrado = sobre?.formato === FORMATO_CIFRADO;
    } catch {
      /* archivo ilegible: se reporta sin cifrado */
    }
    lista.push({ archivo: e.name, fecha: st.mtime.toISOString(), bytes: st.size, cifrado });
  }
  lista.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  return lista;
}

export async function rutaBackup(nombre) {
  const base = nombreSeguro(nombre);
  const destino = path.join(DIR_BACKUPS, base);
  try {
    await fs.access(destino);
  } catch {
    throw new BackupError(404, 'La copia indicada no existe.');
  }
  return { base, destino };
}

// Lee, descifra y valida una copia guardada, SIN aplicarla.
export async function leerPayload(nombre, contrasena) {
  const { base, destino } = await rutaBackup(nombre);
  let sobre;
  try {
    sobre = JSON.parse(await fs.readFile(destino, 'utf8'));
  } catch {
    throw new BackupError(400, 'No se pudo leer la copia (archivo dañado).');
  }
  return { base, payload: normalizarPayload(sobre, contrasena) };
}

export async function eliminarBackup(nombre) {
  const { base, destino } = await rutaBackup(nombre);
  await fs.unlink(destino);
  return { eliminado: base };
}

// Aplica los datos de una copia sobre la base actual (reemplaza TODO).
// Devuelve el conteo de filas restauradas por tabla.
export async function importarDatos(payload) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    payload.formato !== FORMATO ||
    !payload.tablas ||
    typeof payload.tablas !== 'object'
  ) {
    throw new BackupError(400, 'El archivo no es una copia de seguridad válida de esta aplicación.');
  }

  const tablas = await listarTablas();
  const seriales = await columnasSerial();
  const restaurado = {};

  await withTx(async (client) => {
    // Desactiva temporalmente claves foráneas y disparadores para cargar sin orden.
    await client.query('SET LOCAL session_replication_role = replica');

    const lista = tablas.map(qi).join(', ');
    await client.query(`TRUNCATE ${lista} RESTART IDENTITY CASCADE`);

    for (const t of tablas) {
      const filas = payload.tablas[t];
      if (!Array.isArray(filas) || filas.length === 0) {
        restaurado[t] = 0;
        continue;
      }
      await client.query(
        `INSERT INTO ${qi(t)}
           SELECT * FROM json_populate_recordset(NULL::${qi(t)}, $1::json)`,
        [JSON.stringify(filas)]
      );
      restaurado[t] = filas.length;
    }

    // Reajusta las secuencias para que los nuevos registros no repitan IDs.
    for (const s of seriales) {
      await client.query(
        `SELECT setval(
           pg_get_serial_sequence(quote_ident($1), quote_ident($2))::regclass,
           COALESCE((SELECT MAX(${qi(s.columna)}) FROM ${qi(s.tabla)}), 1),
           (SELECT COUNT(*) > 0 FROM ${qi(s.tabla)})
         )`,
        [s.tabla, s.columna]
      );
    }
  });

  return restaurado;
}

export async function restaurarDesdeArchivo(nombre, contrasena) {
  const { base, payload } = await leerPayload(nombre, contrasena);
  const restaurado = await importarDatos(payload);
  return { archivo: base, restaurado };
}
