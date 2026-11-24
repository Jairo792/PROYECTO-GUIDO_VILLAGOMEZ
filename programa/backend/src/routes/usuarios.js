import { Router } from 'express';
import {
  getUsuarios,
  postUsuario,
  putUsuario,
  deleteUsuario,
} from '../controllers/usuarios.controller.js';
import { requiereRol } from '../services/sesion.service.js';

const router = Router();

// Solo el director de la unidad administra las cuentas del sistema.
router.use(requiereRol('ADMINISTRADOR'));

router.get('/', getUsuarios);
router.post('/', postUsuario);
router.put('/:id', putUsuario);
router.delete('/:id', deleteUsuario);

export default router;
