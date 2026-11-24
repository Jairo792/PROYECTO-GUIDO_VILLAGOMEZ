import bcrypt from 'bcryptjs';

export const usuariosDB = [];

let siguienteId = 1;

export async function crearUsuariosPrueba() {
  const salt = await bcrypt.genSalt(8);
  const hashJairo = await bcrypt.hash('Flores2026', salt);
  const hashMauricio = await bcrypt.hash('Alanes2026', salt);
  const hashRodrigo = await bcrypt.hash('Juaniquina2026', salt);

  usuariosDB.push(
    { id: 1, usuario: 'jairo', contrasena: hashJairo, rol: 'ADMINISTRADOR', nombre: 'Jairo Flores' },
    { id: 2, usuario: 'mauricio', contrasena: hashMauricio, rol: 'SECRETARIA', nombre: 'Mauricio Alanes' },
    { id: 3, usuario: 'rodrigo', contrasena: hashRodrigo, rol: 'TUTOR', nombre: 'Rodrigo Juaniquina' }
  );

  siguienteId = 4;

  console.log('✅ Usuarios de prueba creados en memoria');
}

export function buscarUsuario(usuario) {
  return usuariosDB.find((u) => u.usuario === usuario);
}

export function buscarPorId(id) {
  return usuariosDB.find((u) => u.id === id);
}

function publico(u) {
  return {
    id: u.id,
    usuario: u.usuario,
    rol: u.rol,
    nombre: u.nombre,
  };
}

export function listarUsuarios() {
  return usuariosDB.map(publico);
}

export async function crearUsuario({ usuario, contrasena, rol, nombre }) {
  if (buscarUsuario(usuario)) {
    const err = new Error('El usuario ya existe');
    err.status = 409;
    throw err;
  }

  const salt = await bcrypt.genSalt(8);
  const hash = await bcrypt.hash(contrasena, salt);

  const nuevo = {
    id: siguienteId++,
    usuario,
    contrasena: hash,
    rol: String(rol).toUpperCase(),
    nombre: nombre || usuario,
  };

  usuariosDB.push(nuevo);
  return publico(nuevo);
}

export async function actualizarUsuario(id, { usuario, contrasena, rol, nombre }) {
  const actual = buscarPorId(id);

  if (!actual) {
    const err = new Error('Usuario no encontrado');
    err.status = 404;
    throw err;
  }

  if (usuario && usuario !== actual.usuario && buscarUsuario(usuario)) {
    const err = new Error('El usuario ya existe');
    err.status = 409;
    throw err;
  }

  if (usuario) actual.usuario = usuario;
  if (rol) actual.rol = String(rol).toUpperCase();
  if (nombre) actual.nombre = nombre;

  if (contrasena) {
    const salt = await bcrypt.genSalt(8);
    actual.contrasena = await bcrypt.hash(contrasena, salt);
  }

  return publico(actual);
}

export function eliminarUsuario(id) {
  const idx = usuariosDB.findIndex((u) => u.id === id);

  if (idx === -1) {
    const err = new Error('Usuario no encontrado');
    err.status = 404;
    throw err;
  }

  usuariosDB.splice(idx, 1);
}
