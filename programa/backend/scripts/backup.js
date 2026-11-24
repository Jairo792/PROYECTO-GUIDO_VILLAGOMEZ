// Crea una copia de seguridad CIFRADA de todos los datos en backend/backups/.
// Uso: node scripts/backup.js --clave=MI_CLAVE   (o variable BACKUP_PASSWORD)
// Puede programarse con cron.
import 'dotenv/config';
import { crearBackup } from '../src/services/backup.service.js';

const args = process.argv.slice(2);
const argClave = args.find((a) => a.startsWith('--clave='));
const contrasena = argClave ? argClave.slice('--clave='.length) : process.env.BACKUP_PASSWORD;

if (!contrasena) {
  console.error('❌ Falta la contraseña. Use: node scripts/backup.js --clave=MI_CLAVE');
  console.error('   o defina la variable de entorno BACKUP_PASSWORD.');
  process.exit(1);
}

try {
  const copia = await crearBackup(contrasena);
  const kb = (copia.bytes / 1024).toFixed(1);
  console.log(`✅ Copia cifrada creada: ${copia.archivo} (${kb} KB)`);
  process.exit(0);
} catch (e) {
  console.error('❌ No se pudo crear la copia:', e.message);
  process.exit(1);
}
