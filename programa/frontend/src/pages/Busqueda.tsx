import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiGet, apiSend } from '../api/client';
import type { EstudianteLista } from '../api/types';
import { Alert, Cargando } from '../components/ui';
import TablaEstudiantes from '../components/TablaEstudiantes';
import { useCambiosRemotos } from '../utils/sincronizacion';

type Campo = 'q' | 'nombre' | 'ci' | 'sie';

const etiquetaCampo: Record<Campo, string> = {
  q: 'General',
  nombre: 'Nombre',
  ci: 'CI (documento)',
  sie: 'Código SIE',
};

const placeholderCampo: Record<Campo, string> = {
  q: 'Buscar por código SIE, nombre o documento…',
  nombre: 'Filtrar por nombre…',
  ci: 'Filtrar por CI…',
  sie: 'Buscar por código SIE…',
};

const orden: Campo[] = ['nombre', 'ci', 'sie', 'q'];

export default function Busqueda() {
  const [campo, setCampo] = useState<Campo>('q');
  const [term, setTerm] = useState('');
  const [items, setItems] = useState<EstudianteLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async (c: Campo, t: string) => {
    try {
      setError('');
      const qs = new URLSearchParams();
      if (t.trim()) qs.set(c, t.trim());
      const suf = qs.toString();
      const data = await apiGet<EstudianteLista[]>(
        '/estudiantes' + (suf ? `?${suf}` : '')
      );
      setItems(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void cargar(campo, term), 250);
    return () => clearTimeout(t);
  }, [term, campo, cargar]);

  useCambiosRemotos(['estudiantes', 'datos'], () => {
    void cargar(campo, term);
  });

  async function eliminar(id: number) {
    if (!window.confirm('¿Eliminar este estudiante y todos sus datos relacionados?')) return;
    try {
      await apiSend(`/estudiantes/${id}`, 'DELETE');
      await cargar(campo, term);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="toolbar">
        <h1 style={{ margin: 0, fontSize: 20 }}>Búsqueda de estudiantes</h1>
      </div>

      <div className="card filtros-card">
        <h2>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Search size={18} aria-hidden="true" />
            Buscar estudiante
          </span>
        </h2>
        <div className="filtro-grupo" role="radiogroup" aria-label="Tipo de búsqueda">
          {orden.map((c) => (
            <label key={c} className="filtro-op">
              <input
                type="radio"
                name="campo"
                value={c}
                checked={campo === c}
                onChange={() => {
                  setCampo(c);
                  setTerm('');
                }}
              />
              <span>{etiquetaCampo[c]}</span>
            </label>
          ))}
        </div>
        <input
          type="search"
          className="filtro-search"
          placeholder={placeholderCampo[campo]}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="Valor de búsqueda"
        />
      </div>

      {error && <Alert>{error}</Alert>}

      {cargando ? (
        <Cargando />
      ) : items.length === 0 ? (
        <div className="card">
          <p className="hint" style={{ margin: 0 }}>
            {term ? 'No se encontraron estudiantes que coincidan con la búsqueda.' : 'Escriba un valor para buscar.'}
          </p>
        </div>
      ) : (
        <TablaEstudiantes items={items} onEliminar={(id) => void eliminar(id)} />
      )}
    </>
  );
}