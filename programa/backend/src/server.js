import os from 'node:os';
import app from './app.js';
import { crearUsuariosPrueba } from './services/usuarios.service.js';
import { ejecutarMigraciones } from './services/migraciones.service.js';

const port = Number(process.env.PORT || 4000);

function direccionesLAN() {
  const salida = [];
  for (const lista of Object.values(os.networkInterfaces())) {
    for (const info of lista || []) {
      if (info.family === 'IPv4' && !info.internal) salida.push(info.address);
    }
  }
  return salida;
}

app.listen(port, '0.0.0.0', async () => {
  await crearUsuariosPrueba();
  try {
    await ejecutarMigraciones();
  } catch (e) {
    console.error('No se pudieron aplicar las migraciones:', e.message);
  }
  console.log(`API escuchando en http://localhost:${port}`);
  const ips = direccionesLAN();
  if (ips.length > 0) {
    console.log('Accesible desde la red local en:');
    for (const ip of ips) console.log(`  http://${ip}:${port}/api  (desde otros dispositivos)`);
  }
  console.log('Usuarios disponibles:');
  console.log('  - jairo / Flores2026 (ADMINISTRADOR)');
  console.log('  - mauricio / Alanes2026 (SECRETARIA)');
  console.log('  - rodrigo / Juaniquina2026 (TUTOR)');
});
