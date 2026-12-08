// Restaura una copia de seguridad (cifrada o no) sobre la base de datos actual.
// Uso:
//   node scripts/restore.js backup-20261014-113000.json --si --clave=MI_CLAVE
//   node scripts/restore.js /ruta/a/mi-copia.json --si --clave=MI_CLAVE
// La contraseña también puede venir en la variable BACKUP_PASSWORD.
// Requiere --si para confirmar (reemplaza TODOS los datos actuales).
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  crearBackup,
  importarDatos,
  normalizarPayload,
  leerPayload,
} from '../src/services/backup.service.js';

const args = process.argv.slice(2);
const objetivo = args.find((a) => !a.startsWith('--'));
const confirmado = args.includes('--si');
const argClave = args.find((a) => a.startsWith('--clave='));
const contrasena = argClave ? argClave.slice('--clave='.length) : process.env.BACKUP_PASSWORD;

if (!objetivo) {
  console.error('Uso: node scripts/restore.js <archivo.json> --si --clave=MI_CLAVE');
  process.exit(1);
}

if (!contrasena) {
  console.error('❌ Falta la contraseña. Use  --clave=MI_CLAVE  o la variable BACKUP_PASSWORD.');
  process.exit(1);
}

if (!confirmado) {
  console.error('⚠️  Esto REEMPLAZA todos los datos actuales por los de la copia.');
  console.error('   Repita el comando añadiendo  --si  para confirmar.');
  process.exit(1);
}

try {
  // 1) Leer y descifrar la copia ANTES de tocar nada.
  const rutaDirecta = path.resolve(objetivo);
  let existeDirecto = false;
  try {
    await fs.access(rutaDirecta);
    existeDirecto = true;
  } catch {
    existeDirecto = false;
  }

  let payload;
  let archivoNombre;
  if (existeDirecto) {
    const sobre = JSON.parse(await fs.readFile(rutaDirecta, 'utf8'));
    payload = normalizarPayload(sobre, contrasena);
    archivoNombre = path.basename(rutaDirecta);
  } else {
    const r = await leerPayload(path.basename(objetivo), contrasena);
    payload = r.payload;
    archivoNombre = r.base;
  }

  // 2) Respaldo de seguridad CIFRADO del estado actual antes de sobrescribir.
  const previo = await crearBackup(contrasena);
  console.log(`ℹ️  Respaldo previo de seguridad: ${previo.archivo}`);

  // 3) Aplicar.
  const restaurado = await importarDatos(payload);
  const total = Object.values(restaurado).reduce((a, b) => a + b, 0);
  console.log(`✅ Restaurado desde: ${archivoNombre} (${total} filas)`);
  process.exit(0);
} catch (e) {
  console.error('❌ No se pudo restaurar:', e.message);
  process.exit(1);
}
