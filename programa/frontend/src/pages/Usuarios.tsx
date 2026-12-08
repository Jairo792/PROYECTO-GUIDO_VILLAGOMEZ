import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { apiGet, apiSend } from '../api/client';
import type { UsuarioAdmin, UsuarioDraft } from '../api/types';
import { Alert, Btn, Cargando, SelectInput, TextInput } from '../components/ui';
import { useCambiosRemotos } from '../utils/sincronizacion';

const ROLES = [
  { value: 'ADMINISTRADOR', label: 'Administrador / Director de la unidad' },
  { value: 'SECRETARIA', label: 'Secretaria' },
  { value: 'TUTOR', label: 'Tutor' },
];

const VACIO: UsuarioDraft = { usuario: '', contrasena: '', rol: 'TUTOR', nombre: '' };

export default function Usuarios() {
  const [items, setItems] = useState<UsuarioAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState<UsuarioDraft>(VACIO);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setError('');
      const data = await apiGet<UsuarioAdmin[]>('/usuarios');
      setItems(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useCambiosRemotos(['usuarios'], () => {
    void cargar();
  });

  function abrirNuevo() {
    setForm(VACIO);
    setEditandoId(null);
    setMostrarForm(true);
  }

  function abrirEditar(u: UsuarioAdmin) {
    setForm({ usuario: u.usuario, contrasena: '', rol: u.rol, nombre: u.nombre });
    setEditandoId(u.id);
    setMostrarForm(true);
  }

  function cerrarForm() {
    setMostrarForm(false);
    setEditandoId(null);
    setForm(VACIO);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!form.usuario.trim() || !form.rol) {
      setError('Usuario y rol son obligatorios');
      return;
    }
    if (editandoId === null && !form.contrasena.trim()) {
      setError('La contraseña es obligatoria');
      return;
    }

    setGuardando(true);
    try {
      if (editandoId === null) {
        await apiSend('/usuarios', 'POST', form);
      } else {
        await apiSend(`/usuarios/${editandoId}`, 'PUT', form);
      }
      cerrarForm();
      await cargar();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(id: number) {
    if (!window.confirm('¿Eliminar este usuario?')) return;
    try {
      await apiSend(`/usuarios/${id}`, 'DELETE');
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="toolbar">
        <Link to="/" className="btn ghost">
          <ArrowLeft size={15} aria-hidden="true" />
          Volver
        </Link>
        <h1 style={{ margin: 0, fontSize: 20 }}>Nuevos tutores</h1>
        {!mostrarForm && (
          <Btn primary onClick={abrirNuevo}>
            <Plus size={15} aria-hidden="true" />
            Agregar usuario
          </Btn>
        )}
      </div>

      {error && <Alert>{error}</Alert>}

      {mostrarForm && (
        <div className="card">
          <h2>{editandoId === null ? 'Agregar usuario' : 'Editar usuario'}</h2>
          <form onSubmit={guardar}>
            <TextInput
              label="USUARIO"
              required
              value={form.usuario}
              onChange={(v) => setForm({ ...form, usuario: v })}
              placeholder="Ingrese el nombre de usuario"
              maxLength={30}
            />
            <TextInput
              label="NOMBRE"
              value={form.nombre}
              onChange={(v) => setForm({ ...form, nombre: v })}
              placeholder="Nombre completo (opcional)"
              maxLength={100}
            />
            <TextInput
              label="CONTRASEÑA"
              type="password"
              required={editandoId === null}
              value={form.contrasena}
              onChange={(v) => setForm({ ...form, contrasena: v })}
              placeholder={
                editandoId === null ? 'Ingrese la contraseña' : 'Dejar vacío para conservar la actual'
              }
              maxLength={72}
            />
            <SelectInput
              label="ROL"
              required
              value={form.rol}
              onChange={(v) => setForm({ ...form, rol: v })}
              options={ROLES}
            />
            <div className="row-actions">
              <Btn submit primary disabled={guardando}>
                <Save size={15} aria-hidden="true" />
                {guardando ? 'Guardando…' : 'Guardar'}
              </Btn>
              <Btn ghost onClick={cerrarForm} disabled={guardando}>
                <X size={15} aria-hidden="true" />
                Cancelar
              </Btn>
            </div>
          </form>
        </div>
      )}

      {!mostrarForm &&
        (cargando ? (
          <Cargando />
        ) : items.length === 0 ? (
          <div className="card">
            <p className="hint" style={{ margin: 0 }}>
              No hay usuarios registrados. Use el botón “+ Agregar usuario” para crear el primero.
            </p>
          </div>
        ) : (
          <div className="tabla-scroll">
          <table className="tabla tabla-apilada">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Nombre</th>
                <th>Rol</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((u) => (
                <tr key={u.id}>
                  <td data-label="Usuario">{u.usuario}</td>
                  <td data-label="Nombre">{u.nombre}</td>
                  <td data-label="Rol">{u.rol}</td>
                  <td className="acciones">
                    <Btn ghost onClick={() => abrirEditar(u)}>
                      <Pencil size={15} aria-hidden="true" />
                      Editar
                    </Btn>
                    <Btn danger onClick={() => void eliminar(u.id)}>
                      <Trash2 size={15} aria-hidden="true" />
                      Eliminar
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        ))}
    </>
  );
}
