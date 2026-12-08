import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

// Secreto compartido para firmar y verificar las sesiones. No debe quedar un
// valor fijo en el código: si falta en el entorno se genera uno aleatorio para
// esta ejecución (los tokens anteriores dejan de ser válidos).
const secretoEnv = String(process.env.JWT_SECRET || '').trim();
if (!secretoEnv) {
  console.warn(
    'AVISO: JWT_SECRET no está definido. Se generó un secreto aleatorio para esta ejecución.'
  );
}
export const JWT_SECRET = secretoEnv || crypto.randomBytes(48).toString('hex');

export function firmarSesion(usuario) {
  return jwt.sign(
    { id: usuario.id, rol: usuario.rol, nombre: usuario.nombre },
    JWT_SECRET,
    { expiresIn: '2h' }
  );
}

function tokenDeCabecera(req) {
  const cabecera = String(req?.headers?.authorization || '').trim();
  const match = /^Bearer\s+(.+)$/i.exec(cabecera);
  return match ? match[1] : null;
}

/** Verifica un token JWT y devuelve su contenido, o null. */
export function sesionDeToken(token) {
  if (!token) return null;
  try {
    return jwt.verify(String(token), JWT_SECRET);
  } catch {
    return null;
  }
}

/** Devuelve la sesión (id, rol, nombre) del encabezado Authorization, o null. */
export function leerSesion(req) {
  return sesionDeToken(tokenDeCabecera(req));
}

/** Middleware: exige una sesión válida con alguno de los roles indicados. */
export function requiereRol(...roles) {
  const permitidos = roles.map((r) => String(r).toUpperCase());
  return (req, res, next) => {
    const sesion = leerSesion(req);
    if (!sesion) {
      return res
        .status(401)
        .json({ error: 'Sesión no válida o expirada. Inicie sesión nuevamente.' });
    }
    if (!permitidos.includes(String(sesion.rol || '').toUpperCase())) {
      return res.status(403).json({
        error: 'No tiene permiso para realizar esta acción. Solo el director de la unidad puede aprobar inscripciones.',
      });
    }
    req.sesion = sesion;
    next();
  };
}

/** Middleware: exige cualquier sesión válida. */
export function requiereSesion(req, res, next) {
  const sesion = leerSesion(req);
  if (!sesion) {
    return res
      .status(401)
      .json({ error: 'Sesión no válida o expirada. Inicie sesión nuevamente.' });
  }
  req.sesion = sesion;
  next();
}
