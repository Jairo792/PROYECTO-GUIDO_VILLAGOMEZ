import {
  listarUsuarios,
  crearUsuario,
  actualizarUsuario,
  eliminarUsuario,
} from '../services/usuarios.service.js';
import { errorCodigo, errorNombre } from '../services/validacionCampos.js';
import { emitirCambio } from '../services/eventos.js';

const ROLES_VALIDOS = ['ADMINISTRADOR', 'SECRETARIA', 'TUTOR'];

function validarDatosUsuario({ usuario, contrasena, nombre }, { exigirContrasena }) {
  const errores = [];
  const errUsuario = errorCodigo(usuario, { campo: 'El usuario', min: 3, max: 30 });
  if (errUsuario) errores.push(errUsuario);
  if (contrasena) {
    if (String(contrasena).length < 6) errores.push('La contraseña debe tener al menos 6 caracteres.');
    else if (String(contrasena).length > 72) errores.push('La contraseña no puede superar 72 caracteres.');
  } else if (exigirContrasena) {
    errores.push('La contraseña es obligatoria.');
  }
  const errNombre = errorNombre(nombre, { campo: 'El nombre del usuario', max: 100 });
  if (errNombre) errores.push(errNombre);
  return errores;
}

export function getUsuarios(_req, res) {
  res.json(listarUsuarios());
}

export async function postUsuario(req, res) {
  const { usuario, contrasena, rol, nombre } = req.body;

  if (!usuario || !contrasena || !rol) {
    return res.status(400).json({ error: 'Usuario, contraseña y rol son obligatorios' });
  }

  if (!ROLES_VALIDOS.includes(String(rol).toUpperCase())) {
    return res.status(400).json({ error: 'Rol inválido' });
  }

  const errores = validarDatosUsuario({ usuario, contrasena, nombre }, { exigirContrasena: true });
  if (errores.length > 0) {
    return res.status(400).json({ error: errores.join('\n') });
  }

  try {
    const nuevo = await crearUsuario({ usuario, contrasena, rol, nombre });
    emitirCambio('usuarios', { accion: 'crear', id: nuevo.id });
    res.status(201).json(nuevo);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
}

export async function putUsuario(req, res) {
  const id = Number(req.params.id);
  const { usuario, contrasena, rol, nombre } = req.body;

  if (!usuario || !rol) {
    return res.status(400).json({ error: 'Usuario y rol son obligatorios' });
  }

  if (!ROLES_VALIDOS.includes(String(rol).toUpperCase())) {
    return res.status(400).json({ error: 'Rol inválido' });
  }

  const errores = validarDatosUsuario({ usuario, contrasena, nombre }, { exigirContrasena: false });
  if (errores.length > 0) {
    return res.status(400).json({ error: errores.join('\n') });
  }

  try {
    const actualizado = await actualizarUsuario(id, { usuario, contrasena, rol, nombre });
    emitirCambio('usuarios', { accion: 'editar', id });
    res.json(actualizado);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
}

export function deleteUsuario(req, res) {
  const id = Number(req.params.id);

  try {
    eliminarUsuario(id);
    emitirCambio('usuarios', { accion: 'eliminar', id });
    res.json({ exito: true });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
}
