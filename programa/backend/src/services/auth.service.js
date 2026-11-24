import bcrypt from 'bcryptjs';
import { buscarUsuario } from './usuarios.service.js';
import { firmarSesion } from './sesion.service.js';

export async function verificarLogin(usuario, contrasena) {
  const usuarioEncontrado = buscarUsuario(usuario);

  if (!usuarioEncontrado) {
    return { exito: false, mensaje: 'Usuario o contraseña incorrectos' };
  }

  const coincide = await bcrypt.compare(contrasena, usuarioEncontrado.contrasena);

  if (!coincide) {
    return { exito: false, mensaje: 'Usuario o contraseña incorrectos' };
  }

  const token = firmarSesion(usuarioEncontrado);

  return {
    exito: true,
    token,
    usuario: {
      id: usuarioEncontrado.id,
      nombre: usuarioEncontrado.nombre,
      rol: usuarioEncontrado.rol,
    },
  };
}
