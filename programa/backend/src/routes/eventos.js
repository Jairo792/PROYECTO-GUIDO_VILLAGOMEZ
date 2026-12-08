import { Router } from 'express';
import { suscribirCambios } from '../services/eventos.js';
import { leerSesion, sesionDeToken } from '../services/sesion.service.js';

const r = Router();

// GET /api/eventos -> stream de cambios (Server-Sent Events).
// Los navegadores se reconectan solos si se corta la conexión.
r.get('/', (req, res) => {
  // EventSource no permite enviar cabeceras: se acepta el token por query.
  const sesion = leerSesion(req) || sesionDeToken(req.query?.token);
  if (!sesion) {
    return res.status(401).json({ error: 'Sesión no válida o expirada.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  res.write('event: listo\ndata: {}\n\n');

  const enviar = (cambio) => {
    try {
      res.write(`event: cambio\ndata: ${JSON.stringify(cambio)}\n\n`);
    } catch {
      /* cliente desconectado */
    }
  };
  const desuscribir = suscribirCambios(enviar);

  // Latido para mantener viva la conexión a través de proxies/wi-fi.
  const latido = setInterval(() => {
    try {
      res.write(': latido\n\n');
    } catch {
      /* ignorar */
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(latido);
    desuscribir();
  });
});

export default r;
