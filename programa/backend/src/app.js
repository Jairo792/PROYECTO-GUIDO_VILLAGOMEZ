import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { q } from './db.js';
import estudiantesRoutes from './routes/estudiantes.js';
import catalogosRoutes from './routes/catalogos.js';
import authRoutes from './routes/auth.js';
import usuariosRoutes from './routes/usuarios.js';
import horariosRoutes from './routes/horarios.js';
import backupRoutes from './routes/backup.js';
import eventosRoutes from './routes/eventos.js';

const app = express();

// Orígenes permitidos: localhost y direcciones de red privada (LAN).
// Se puede ampliar con CORS_ORIGINS separado por comas.
const origenesExtra = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function origenPermitido(origin) {
  if (!origin || origenesExtra.includes(origin)) return true;
  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]' ||
      /^10\.\d+\.\d+\.\d+$/.test(hostname) ||
      /^192\.168\.\d+\.\d+$/.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(hostname)
    );
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin: (origin, cb) => cb(null, origenPermitido(origin)),
  })
);

// Cabeceras de seguridad básicas.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' http: https: ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  );
  next();
});

app.use(express.json({ limit: '10mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await q('SELECT 1');
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false, error: 'Base de datos no disponible.' });
  }
});

app.use('/api/estudiantes', estudiantesRoutes);
app.use('/api/catalogos', catalogosRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/horarios', horariosRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/eventos', eventosRoutes);

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la solicitud no es un JSON válido.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'La solicitud es demasiado grande.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

export default app;
