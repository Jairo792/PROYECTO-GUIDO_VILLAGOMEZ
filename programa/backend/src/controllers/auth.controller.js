import { verificarLogin } from '../services/auth.service.js';

// Intentos fallidos por IP + usuario. Se limpian solos para evitar que un
// atacante bloquee cuentas de forma permanente o llene la memoria.
const intentos = new Map();
const MAX_INTENTOS = 5;
const VENTANA_MS = 15 * 60 * 1000;
const BLOQUEO_MS = 15 * 60 * 1000;

function claveIntento(req, usuario) {
  return `${req.ip || 'sin-ip'}::${String(usuario).toLowerCase()}`;
}

function estadoIntento(clave, ahora) {
  const actual = intentos.get(clave);
  if (!actual) return { cuenta: 0, bloqueadoHasta: 0 };
  if (actual.bloqueadoHasta && actual.bloqueadoHasta <= ahora) {
    intentos.delete(clave);
    return { cuenta: 0, bloqueadoHasta: 0 };
  }
  if (!actual.bloqueadoHasta && ahora - actual.ultimo > VENTANA_MS) {
    intentos.delete(clave);
    return { cuenta: 0, bloqueadoHasta: 0 };
  }
  return actual;
}

function limpiarMapa(ahora) {
  if (intentos.size < 1000) return;
  for (const [clave, valor] of intentos) {
    const vencido =
      (valor.bloqueadoHasta && valor.bloqueadoHasta <= ahora) ||
      (!valor.bloqueadoHasta && ahora - valor.ultimo > VENTANA_MS);
    if (vencido) intentos.delete(clave);
  }
}

export async function login(req, res) {
  try {
    const { usuario, contrasena } = req.body || {};

    if (typeof usuario !== 'string' || typeof contrasena !== 'string' || !usuario.trim() || !contrasena) {
      return res.status(400).json({
        exito: false,
        mensaje: 'Debe completar usuario y contraseña',
      });
    }
    if (usuario.length > 100 || contrasena.length > 200) {
      return res.status(400).json({ exito: false, mensaje: 'Usuario o contraseña inválidos' });
    }

    const ahora = Date.now();
    limpiarMapa(ahora);
    const clave = claveIntento(req, usuario);
    const estado = estadoIntento(clave, ahora);

    if (estado.bloqueadoHasta > ahora) {
      const minutos = Math.ceil((estado.bloqueadoHasta - ahora) / 60000);
      return res.status(429).json({
        exito: false,
        mensaje: `Demasiados intentos fallidos. Intente de nuevo en ${minutos} minuto(s).`,
      });
    }

    const resultado = await verificarLogin(usuario.trim(), contrasena);

    if (!resultado.exito) {
      const cuenta = (estado.cuenta || 0) + 1;
      const bloqueadoHasta = cuenta >= MAX_INTENTOS ? ahora + BLOQUEO_MS : 0;
      intentos.set(clave, { cuenta, ultimo: ahora, bloqueadoHasta });
      const restantes = Math.max(0, MAX_INTENTOS - cuenta);

      return res.status(401).json({
        exito: false,
        mensaje: bloqueadoHasta
          ? 'Demasiados intentos fallidos. Intente de nuevo más tarde.'
          : `Usuario o contraseña incorrectos. Intentos restantes: ${restantes}`,
      });
    }

    intentos.delete(clave);

    return res.json({
      exito: true,
      token: resultado.token,
      usuario: resultado.usuario,
      mensaje: 'Login exitoso',
    });
  } catch (e) {
    console.error('Error en login:', e);
    return res.status(500).json({ exito: false, mensaje: 'Error interno al iniciar sesión.' });
  }
}
