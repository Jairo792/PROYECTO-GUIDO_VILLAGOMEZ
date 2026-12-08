import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Database,
  Download,
  HardDrive,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiGet, apiPost, apiDelete } from '../api/client';
import { useCambiosRemotos } from '../utils/sincronizacion';
import { obtenerSesion } from '../utils/auth';
import { Alert, Btn, Cargando } from '../components/ui';

function cabeceraAutorizacion(): Record<string, string> {
  const token = obtenerSesion()?.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function descargarBlob(url: string, nombrePorDefecto: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { ...cabeceraAutorizacion(), ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || `Error ${res.status}`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const m = /filename="?([^"]+)"?/.exec(disp);
  const nombre = m ? m[1] : nombrePorDefecto;
  const enlace = document.createElement('a');
  const objectUrl = URL.createObjectURL(blob);
  enlace.href = objectUrl;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(objectUrl);
}

interface Copia {
  archivo: string;
  fecha: string;
  bytes: number;
  cifrado: boolean;
}

type Resumen = Record<string, number>;

function tamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function fecha(d: string): string {
  try {
    return new Date(d).toLocaleString('es-BO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d;
  }
}

const ETIQUETAS: Record<string, string> = {
  Estudiante: 'Estudiantes',
  Inscripcion: 'Inscripciones',
  Curso: 'Cursos',
  Cupo: 'Cupos',
  Horario: 'Horarios',
  Materia: 'Materias',
  Tutor: 'Tutores',
  Estudiante_Tutor: 'Estudiante–Tutor',
  Grupo_Familiar: 'Grupos familiares',
  Estudiante_salud: 'Salud',
};

const MIN_CLAVE = 4;

export default function Respaldo() {
  const [copias, setCopias] = useState<Copia[]>([]);
  const [resumen, setResumen] = useState<Resumen>({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [creando, setCreando] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  const [detalle, setDetalle] = useState<string>('');
  const inputArchivo = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    try {
      setError('');
      const [lista, res] = await Promise.all([
        apiGet<Copia[]>('/backup'),
        apiGet<Resumen>('/backup/resumen'),
      ]);
      setCopias(lista);
      setResumen(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useCambiosRemotos(['respaldo', 'datos'], () => {
    void cargar();
  });

  // Pide la contraseña de cifrado. Devuelve null si el usuario cancela.
  function pedirClave(mensaje: string): string | null {
    const v = window.prompt(mensaje);
    if (v === null) return null;
    if (v.length < MIN_CLAVE) {
      setError(`La contraseña debe tener al menos ${MIN_CLAVE} caracteres.`);
      return null;
    }
    return v;
  }

  async function crear() {
    const contrasena = pedirClave('Contraseña para cifrar la copia:');
    if (contrasena === null) return;
    setError('');
    setAviso('');
    setCreando(true);
    try {
      const r = await apiPost<Copia>('/backup', { contrasena });
      setAviso(`Copia cifrada creada: ${r.archivo}`);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreando(false);
    }
  }

  async function descargarActual() {
    const contrasena = pedirClave('Contraseña para cifrar la copia a descargar:');
    if (contrasena === null) return;
    setError('');
    setAviso('');
    try {
      await descargarBlob('/api/backup/descargar', 'backup.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contrasena }),
      });
      setAviso('Copia cifrada descargada.');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function descargarGuardada(archivo: string) {
    setError('');
    try {
      await descargarBlob(`/api/backup/${encodeURIComponent(archivo)}/descargar`, archivo);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function restaurarDeArchivoGuardado(archivo: string, cifrado: boolean) {
    const contrasena = pedirClave(
      cifrado
        ? `Contraseña de la copia “${archivo}”:`
        : `La copia “${archivo}” no está cifrada. Indique una contraseña para el respaldo de seguridad:`
    );
    if (contrasena === null) return;
    if (
      !window.confirm(
        `¿Restaurar “${archivo}”?\n\n` +
          'Se REEMPLAZARÁN todos los datos actuales por los de esa copia.\n' +
          'Antes de hacerlo se guardará automáticamente una copia del estado actual.'
      )
    )
      return;
    setError('');
    setAviso('');
    setRestaurando(true);
    setDetalle('');
    try {
      const r = await apiPost<{ restaurado: Resumen; respaldoPrevio: string }>(
        '/backup/restaurar',
        { archivo, contrasena }
      );
      const total = Object.values(r.restaurado).reduce((a, b) => a + b, 0);
      setAviso(
        `Datos restaurados desde “${archivo}” (${total} filas). ` +
          `Respaldo previo guardado como ${r.respaldoPrevio}.`
      );
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRestaurando(false);
    }
  }

  async function subirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    let sobre: { formato?: string } | null = null;
    try {
      sobre = JSON.parse(await file.text());
    } catch {
      setError('El archivo no es un JSON válido.');
      if (inputArchivo.current) inputArchivo.current.value = '';
      return;
    }
    const esCifrada = sobre?.formato === 'cee-backup-cifrado';
    const contrasena = pedirClave(
      esCifrada
        ? `Contraseña de la copia “${file.name}”:`
        : `La copia “${file.name}” no está cifrada. Indique una contraseña para el respaldo de seguridad:`
    );
    if (contrasena === null) {
      if (inputArchivo.current) inputArchivo.current.value = '';
      return;
    }
    if (
      !window.confirm(
        `¿Restaurar desde “${file.name}”?\n\n` +
          'Se REEMPLAZARÁN todos los datos actuales. Se guardará una copia de seguridad del estado actual.'
      )
    ) {
      if (inputArchivo.current) inputArchivo.current.value = '';
      return;
    }
    setError('');
    setAviso('');
    setRestaurando(true);
    setDetalle('');
    try {
      const r = await apiPost<{ restaurado: Resumen; respaldoPrevio: string }>(
        '/backup/restaurar',
        { datos: sobre, contrasena }
      );
      const total = Object.values(r.restaurado).reduce((a, b) => a + b, 0);
      setAviso(
        `Datos restaurados desde “${file.name}” (${total} filas). ` +
          `Respaldo previo guardado como ${r.respaldoPrevio}.`
      );
      await cargar();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRestaurando(false);
      if (inputArchivo.current) inputArchivo.current.value = '';
    }
  }

  async function eliminar(archivo: string) {
    if (!window.confirm(`¿Eliminar la copia “${archivo}”?`)) return;
    try {
      await apiDelete(`/backup/${encodeURIComponent(archivo)}`);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const claves = Object.keys(resumen).sort((a, b) => {
    const ea = ETIQUETAS[a] ? 0 : 1;
    const eb = ETIQUETAS[b] ? 0 : 1;
    return ea - eb || a.localeCompare(b);
  });

  return (
    <>
      <div className="toolbar">
        <Link to="/" className="btn ghost">
          <ArrowLeft size={15} aria-hidden="true" />
          Inicio
        </Link>
        <h1 style={{ margin: 0, fontSize: 20 }}>Copias de seguridad</h1>
      </div>

      <p className="hint" style={{ marginTop: 0 }}>
        Guarde una copia <strong>cifrada</strong> de todos los datos y restáurela cuando lo
        necesite. Las copias se cifran con contraseña (AES-256). Al restaurar, se reemplazan
        los datos actuales y se guarda automáticamente un respaldo del estado anterior.
      </p>

      {error && <Alert>{error}</Alert>}
      {aviso && <div className="alert exito">{aviso}</div>}

      <div className="card">
        <h2>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Database size={18} aria-hidden="true" />
            Estado actual de los datos
          </span>
        </h2>
        {cargando ? (
          <Cargando />
        ) : (
          <div className="resumen-grid">
            {claves
              .filter((k) => ETIQUETAS[k])
              .map((k) => (
                <div className="resumen-item" key={k}>
                  <span className="resumen-num">{resumen[k]}</span>
                  <span className="resumen-lbl">{ETIQUETAS[k]}</span>
                </div>
              ))}
            <button
              type="button"
              className="resumen-item resumen-toggle"
              onClick={() => setDetalle(detalle ? '' : 'x')}
            >
              <span className="resumen-num">+{claves.filter((k) => !ETIQUETAS[k]).length}</span>
              <span className="resumen-lbl">{detalle ? 'Ocultar tablas' : 'Ver todas'}</span>
            </button>
          </div>
        )}
        {detalle && (
          <div className="tabla-scroll">
          <table className="tabla" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th>Tabla</th>
                <th style={{ textAlign: 'right' }}>Registros</th>
              </tr>
            </thead>
            <tbody>
              {claves.map((k) => (
                <tr key={k}>
                  <td data-label="Tabla">{ETIQUETAS[k] || k}</td>
                  <td data-label="Registros" style={{ textAlign: 'right' }}>{resumen[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} aria-hidden="true" />
            Crear copia de seguridad
          </span>
        </h2>
        <p className="hint" style={{ marginTop: 0 }}>
          “Crear copia” guarda el archivo cifrado en el servidor y podrá restaurarlo luego.
          “Descargar” obtiene una copia cifrada del estado actual en su equipo.
        </p>
        <div className="row-actions">
          <Btn primary onClick={crear} cargando={creando}>
            <Save size={15} aria-hidden="true" />
            {creando ? 'Creando…' : 'Crear copia de seguridad'}
          </Btn>
          <Btn ghost onClick={() => void descargarActual()}>
            <Download size={15} aria-hidden="true" />
            Descargar copia actual
          </Btn>
        </div>
      </div>

      <div className="card">
        <h2>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Upload size={18} aria-hidden="true" />
            Restaurar desde un archivo
          </span>
        </h2>
        <p className="hint" style={{ marginTop: 0 }}>
          Suba un archivo .json descargado previamente (cifrado o no). Se reemplazarán todos
          los datos.
        </p>
        <input
          ref={inputArchivo}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void subirArchivo(e)}
          disabled={restaurando}
        />
      </div>

      <div className="card">
        <h2>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <HardDrive size={18} aria-hidden="true" />
            Copias guardadas en el servidor
          </span>
        </h2>
        {cargando ? (
          <Cargando />
        ) : copias.length === 0 ? (
          <p className="hint" style={{ margin: 0 }}>
            Todavía no hay copias guardadas. Use “Crear copia de seguridad”.
          </p>
        ) : (
          <div className="tabla-scroll">
          <table className="tabla tabla-apilada">
            <thead>
              <tr>
                <th>Archivo</th>
                <th>Fecha</th>
                <th style={{ textAlign: 'right' }}>Tamaño</th>
                <th>Cifrada</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {copias.map((c) => (
                <tr key={c.archivo}>
                  <td data-label="Archivo">{c.archivo}</td>
                  <td data-label="Fecha">{fecha(c.fecha)}</td>
                  <td data-label="Tamaño" style={{ textAlign: 'right' }}>{tamano(c.bytes)}</td>
                  <td data-label="Cifrada">{c.cifrado ? 'Sí' : 'No'}</td>
                  <td className="acciones">
                     <Btn ghost onClick={() => void descargarGuardada(c.archivo)}>
                       <Download size={15} aria-hidden="true" />
                       Descargar
                     </Btn>
                     <Btn
                       primary
                       disabled={restaurando}
                       onClick={() => void restaurarDeArchivoGuardado(c.archivo, c.cifrado)}
                     >
                       <RotateCcw size={15} aria-hidden="true" />
                       Restaurar
                     </Btn>
                     <Btn danger disabled={restaurando} onClick={() => void eliminar(c.archivo)}>
                       <Trash2 size={15} aria-hidden="true" />
                       Eliminar
                     </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </>
  );
}
