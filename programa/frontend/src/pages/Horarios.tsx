import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileDown, Home, Plus, Save, Search, Sparkles, Trash2 } from 'lucide-react';
import { Alert, Btn, Field, Cargando } from '../components/ui';
import { useCambiosRemotos } from '../utils/sincronizacion';
import {
  obtenerCatalogosHorarios,
  obtenerHorario,
  guardarHorario,
  validarHorario,
  descargarHorarioPDF,
  type Materia,
  type ItemHorario,
  type Dia,
  type ConflictoHorario,
} from '../api/horarios';

const DIAS: Dia[] = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
const DIAS_CORTOS: Record<Dia, string> = {
  LUNES: 'LUN',
  MARTES: 'MAR',
  MIERCOLES: 'MIÉ',
  JUEVES: 'JUE',
  VIERNES: 'VIE',
  SABADO: 'SÁB',
};
const DIAS_LARGOS: Record<Dia, string> = {
  LUNES: 'Lunes',
  MARTES: 'Martes',
  MIERCOLES: 'Miércoles',
  JUEVES: 'Jueves',
  VIERNES: 'Viernes',
  SABADO: 'Sábado',
};
const HORAS = [
  '07:00', '07:30', '08:00', '08:30', '09:00', '09:30',
  '10:00', '10:30', '11:00', '11:30', '12:00', '12:30',
  '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
  '16:00', '16:30', '17:00', '17:30', '18:00',
];

function nombreMateria(it: ItemHorario) {
  return it.nombre_materia || it.materia_custom || 'Sin materia';
}

function colorMateria(nombre: string): { bg: string; fg: string; bd: string } {
  let h = 0;
  for (let i = 0; i < nombre.length; i++) h = (h * 31 + nombre.charCodeAt(i)) % 360;
  return {
    bg: `hsl(${h} 62% 92%)`,
    fg: `hsl(${h} 55% 28%)`,
    bd: `hsl(${h} 55% 74%)`,
  };
}

const TIPICO: ItemHorario[] = [
  { dia_semana: 'LUNES', hora_inicio: '08:00:00', hora_fin: '09:30:00', materia_custom: 'Lengua Castellana y Literatura', docente: '', aula: '' },
  { dia_semana: 'LUNES', hora_inicio: '09:30:00', hora_fin: '11:00:00', materia_custom: 'Matemática', docente: '', aula: '' },
  { dia_semana: 'MARTES', hora_inicio: '08:00:00', hora_fin: '09:30:00', materia_custom: 'Ciencias Naturales', docente: '', aula: '' },
  { dia_semana: 'MARTES', hora_inicio: '09:30:00', hora_fin: '11:00:00', materia_custom: 'Ciencias Sociales', docente: '', aula: '' },
  { dia_semana: 'MIERCOLES', hora_inicio: '08:00:00', hora_fin: '09:30:00', materia_custom: 'Matemática', docente: '', aula: '' },
  { dia_semana: 'MIERCOLES', hora_inicio: '09:30:00', hora_fin: '11:00:00', materia_custom: 'Lengua Castellana y Literatura', docente: '', aula: '' },
  { dia_semana: 'JUEVES', hora_inicio: '08:00:00', hora_fin: '09:30:00', materia_custom: 'Educación Física', docente: '', aula: '' },
  { dia_semana: 'JUEVES', hora_inicio: '09:30:00', hora_fin: '11:00:00', materia_custom: 'Artes Plásticas', docente: '', aula: '' },
  { dia_semana: 'VIERNES', hora_inicio: '08:00:00', hora_fin: '09:30:00', materia_custom: 'Valores y Moral', docente: '', aula: '' },
  { dia_semana: 'VIERNES', hora_inicio: '09:30:00', hora_fin: '11:00:00', materia_custom: 'Tecnología', docente: '', aula: '' },
];

export default function Horarios() {
  const [sp, setSp] = useSearchParams();
  const anioActual = new Date().getFullYear();
  const [gestion, setGestion] = useState<number | ''>(Number(sp.get('gestion')) || anioActual);
  const [grado, setGrado] = useState<number | ''>(Number(sp.get('grado')) || '');
  const [paralelo, setParalelo] = useState(sp.get('paralelo') || '');
  const [materias, setMaterias] = useState<Materia[]>([]);
  const [items, setItems] = useState<ItemHorario[]>([]);
  const [cargado, setCargado] = useState(false);
  const [cursoCargado, setCursoCargado] = useState<{ gestion: number; grado: number; paralelo: string } | null>(null);
  const [vista, setVista] = useState<'horario' | 'editar'>('horario');
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [exportandoPDF, setExportandoPDF] = useState(false);
  const [validando, setValidando] = useState(false);
  const [conflictos, setConflictos] = useState<ConflictoHorario[]>([]);
  const [erroresFila, setErroresFila] = useState<string[]>([]);
  const validacionRef = useRef(0);
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [avisoRemoto, setAvisoRemoto] = useState(false);
  const [modoCustom, setModoCustom] = useState(false);

  useEffect(() => {
    obtenerCatalogosHorarios()
      .then((r) => setMaterias(r.materias))
      .catch((e) => setError((e as Error).message));
  }, []);

  useEffect(() => {
    const g = Number(sp.get('gestion'));
    const gr = Number(sp.get('grado'));
    const p = sp.get('paralelo');
    if (g) setGestion(g);
    if (gr) setGrado(gr);
    if (p) setParalelo(p);
    if (g && gr && p) void cargar(g, gr, p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Solo se avisa si lo que está en pantalla corresponde al curso cargado.
  const validacionVigente =
    !!cursoCargado &&
    Number(gestion) === cursoCargado.gestion &&
    Number(grado) === cursoCargado.grado &&
    String(paralelo).trim().toUpperCase() === cursoCargado.paralelo.toUpperCase();

  // Revisa en segundo plano (con retardo) si el horario que se está editando
  // choca con otro docente/aula de la misma gestión o dentro del mismo curso.
  useEffect(() => {
    if (!cargado || !validacionVigente) return;
    const g = Number(gestion);
    const gr = Number(grado);
    const p = String(paralelo || '').trim();
    if (!g || !gr || !p) return;

    const id = ++validacionRef.current;
    const temporizador = setTimeout(async () => {
      setValidando(true);
      const r = await validarHorario(g, gr, p, items);
      if (id !== validacionRef.current) return;
      setConflictos(r.conflictos);
      setErroresFila(r.errores);
      setValidando(false);
    }, 350);

    return () => clearTimeout(temporizador);
  }, [items, gestion, grado, paralelo, cargado, validacionVigente]);

  // Otro dispositivo guardó un horario: se refresca solo en la vista normal.
  // Si estoy editando, se avisa para no pisar los cambios sin guardar.
  useCambiosRemotos(['horarios', 'datos'], (cambio) => {
    if (!cursoCargado) return;
    const esCursoActual =
      cambio.recurso === 'datos' ||
      (Number(cambio.gestion) === cursoCargado.gestion &&
        Number(cambio.grado) === cursoCargado.grado &&
        String(cambio.paralelo ?? '').trim().toUpperCase() === cursoCargado.paralelo.toUpperCase());
    if (!esCursoActual) return;
    if (vista === 'horario') {
      void cargar();
    } else {
      setAvisoRemoto(true);
    }
  });

  async function cargar(g = gestion, gr = grado, p = paralelo) {
    setError('');
    setOkMsg('');
    if (!g || !gr || !paralelo.trim()) { setError('Complete gestión, grado y paralelo'); return; }
    const pClean = typeof p === 'string' ? p.trim() : paralelo.trim();
    if (!p || !String(p).trim()) { setError('Complete gestión, grado y paralelo'); return; }
    setCargando(true);
    try {
      const r = await obtenerHorario(Number(g), Number(gr), String(p).trim());
      setItems(r.items);
      setCargado(true);
      setCursoCargado({ gestion: Number(g), grado: Number(gr), paralelo: String(p).trim() });
      setConflictos([]);
      setErroresFila([]);
      setAvisoRemoto(false);
      setSp({ gestion: String(g), grado: String(gr), paralelo: String(p).trim() });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }

  function agregar() {
    setItems((prev) => [
      ...prev,
      {
        dia_semana: 'LUNES',
        hora_inicio: '08:00:00',
        hora_fin: '09:30:00',
        id_materia: materias[0]?.id_materia || null,
        docente: '',
        aula: '',
        observacion: '',
      },
    ]);
  }

  function actualizar(i: number, campo: keyof ItemHorario, valor: unknown) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, [campo]: valor } : it)));
  }

  function eliminar(i: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function guardar() {
    setError('');
    setOkMsg('');
    if (!gestion || !grado || !paralelo.trim()) {
      setError('Complete gestión, grado y paralelo');
      return;
    }
    if (!validacionVigente) {
      setError('Pulse «Ver horario» para cargar este curso antes de guardar.');
      return;
    }
    setGuardando(true);
    try {
      // Verificación fresca antes de guardar: nunca se envía un horario con choques.
      const check = await validarHorario(Number(gestion), Number(grado), paralelo.trim(), items);
      setConflictos(check.conflictos);
      setErroresFila(check.errores);
      if (!check.ok) {
        const lista = [...check.errores, ...check.conflictos.map((c) => c.mensaje)];
        setError(`No se guardó el horario. Corrija lo siguiente:\n${lista.map((m) => `• ${m}`).join('\n')}`);
        return;
      }
      await guardarHorario(Number(gestion), Number(grado), paralelo.trim(), items);
      await cargar();
      setOkMsg('Horario guardado correctamente');
      setVista('horario');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  async function exportarPDF() {
    setError('');
    setOkMsg('');
    if (!gestion || !grado || !paralelo.trim()) {
      setError('Complete gestión, grado y paralelo');
      return;
    }
    setExportandoPDF(true);
    try {
      await descargarHorarioPDF(Number(gestion), Number(grado), paralelo.trim());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExportandoPDF(false);
    }
  }

  // Filas con algún problema (para resaltarlas en el editor).
  const filasAfectadas = useMemo(() => {
    const filas = new Set<number>();
    for (const c of conflictos) {
      if (c.fila) filas.add(c.fila);
      for (const f of c.filas || []) filas.add(f);
    }
    for (const e of erroresFila) {
      const m = /^Fila (\d+)/i.exec(e);
      if (m) filas.add(Number(m[1]));
    }
    return filas;
  }, [conflictos, erroresFila]);

  // Qué campo marcar en cada fila (DOCENTE, AULA o CURSO).
  const tiposPorFila = useMemo(() => {
    const mapa = new Map<number, Set<ConflictoHorario['tipo']>>();
    const agregar = (fila: number | undefined, tipo: ConflictoHorario['tipo']) => {
      if (!fila) return;
      const set = mapa.get(fila) || new Set<ConflictoHorario['tipo']>();
      set.add(tipo);
      mapa.set(fila, set);
    };
    for (const c of conflictos) {
      if (c.filas && c.filas.length > 0) {
        for (const f of c.filas) agregar(f, c.tipo);
      } else {
        agregar(c.fila, c.tipo);
      }
    }
    return mapa;
  }, [conflictos]);

  const avisos = useMemo(
    () => Array.from(new Set([...erroresFila, ...conflictos.map((c) => c.mensaje)])),
    [erroresFila, conflictos]
  );
  const hayConflictos = avisos.length > 0;

  // Franjas horarias presentes en el horario cargado
  const franjas = useMemo(() => {
    const set = new Map<string, { ini: string; fin: string }>();
    for (const it of items) {
      const key = `${it.hora_inicio.slice(0, 5)}-${it.hora_fin.slice(0, 5)}`;
      if (!set.has(key)) set.set(key, { ini: it.hora_inicio.slice(0, 5), fin: it.hora_fin.slice(0, 5) });
    }
    return Array.from(set.values()).sort((a, b) => (a.ini < b.ini ? -1 : a.ini > b.ini ? 1 : 0));
  }, [items]);

  const grid = useMemo(() => {
    const m = new Map<string, ItemHorario[]>();
    for (const it of items) {
      const key = `${it.dia_semana}|${it.hora_inicio.slice(0, 5)}-${it.hora_fin.slice(0, 5)}`;
      const arr = m.get(key) || [];
      arr.push(it);
      m.set(key, arr);
    }
    return m;
  }, [items]);

  const materiasDistintas = useMemo(() => {
    const s = new Set<string>();
    for (const it of items) s.add(nombreMateria(it));
    return Array.from(s).sort();
  }, [items]);

  function colorFor(nombre: string, modoEdicion = false) {
    if (modoEdicion) {
      return { bg: 'var(--card)', fg: 'var(--foreground)', bd: 'var(--border-strong)' };
    }
    return colorMateria(nombre);
  }

  return (
    <div className="card">
      <div className="horario-head">
        <div>
          <h1 className="horario-titulo">Horario por paralelo</h1>
          <p className="horario-sub">
            {grado && paralelo
              ? `${grado}º ${paralelo} · Gestión ${gestion}`
              : 'Seleccione gestión, grado y paralelo para ver el horario'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div className="horario-tabs">
            <button
              type="button"
              className={vista === 'horario' ? 'activo' : ''}
              onClick={() => setVista('horario')}
            >
              Ver horario
            </button>
            <button
              type="button"
              className={vista === 'editar' ? 'activo' : ''}
              onClick={() => setVista('editar')}
            >
              Editar
            </button>
          </div>
          <Btn
            ghost
            onClick={() => void exportarPDF()}
            disabled={exportandoPDF || !cargado || franjas.length === 0}
          >
            <FileDown size={15} aria-hidden="true" />
            {exportandoPDF ? 'Generando PDF…' : 'Exportar PDF'}
          </Btn>
          <Link to="/" className="btn ghost">
            <Home size={15} aria-hidden="true" />
            Inicio
          </Link>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}
      {okMsg && <Alert variant="exito">{okMsg}</Alert>}
      {avisoRemoto && (
        <div className="alert aviso" role="status" aria-live="polite">
          <strong>Otro dispositivo guardó cambios en este horario.</strong>
          <span> Para verlos, recargue el horario (se perderán los cambios sin guardar).</span>
          <div style={{ marginTop: 8 }}>
            <Btn ghost onClick={() => void cargar()}>
              Recargar horario
            </Btn>
          </div>
        </div>
      )}
      {hayConflictos && validacionVigente && (
        <div className="alert aviso" role="status" aria-live="polite">
          <strong>
            Hay {avisos.length} problema{avisos.length === 1 ? '' : 's'} sin resolver: no se puede guardar el horario.
          </strong>
          {'\n'}
          {avisos.map((a) => `• ${a}`).join('\n')}
        </div>
      )}

      <div className="horario-filtros">
        <div className="campo">
          <label>Gestión</label>
          <input
            type="number"
            value={gestion}
            onChange={(e) => setGestion(e.target.value ? Number(e.target.value) : '')}
          />
        </div>
        <div className="campo">
          <label>Grado</label>
          <input
            type="number"
            value={grado}
            onChange={(e) => setGrado(e.target.value ? Number(e.target.value) : '')}
          />
        </div>
        <div className="campo">
          <label>Paralelo</label>
          <input
            value={paralelo}
            onChange={(e) => setParalelo(e.target.value.toUpperCase())}
            placeholder="A, B, C"
          />
        </div>
        <Btn primary onClick={() => cargar()} disabled={cargando}>
          <Search size={15} aria-hidden="true" />
          {cargando ? 'Cargando…' : 'Ver horario'}
        </Btn>
      </div>

      {vista === 'horario' ? (
        <VistaHorario
          cargado={cargado}
          franjas={franjas}
          grid={grid}
          leyenda={materiasDistintas}
        />
      ) : (
        <EditorHorario
          items={items}
          materias={materias}
          modoCustom={modoCustom}
          setModoCustom={setModoCustom}
          onAgregar={() => setItems((p) => [...p, { dia_semana: 'LUNES', hora_inicio: '08:00:00', hora_fin: '09:30:00', id_materia: materias[0]?.id_materia || null, docente: '', aula: '', observacion: '' }])}
          onTipico={() => {
            setItems(TIPICO);
            setModoCustom(true);
          }}
          onActualizar={actualizar}
          onEliminar={eliminar}
          onGuardar={guardar}
          guardando={guardando}
          validando={validando}
          bloqueado={hayConflictos || !validacionVigente}
          vigente={validacionVigente}
          filasAfectadas={filasAfectadas}
          tiposPorFila={tiposPorFila}
          colorFor={colorFor}
        />
      )}
    </div>
  );
}

function VistaHorario({
  cargado,
  franjas,
  grid,
  leyenda,
}: {
  cargado: boolean;
  franjas: { ini: string; fin: string }[];
  grid: Map<string, ItemHorario[]>;
  leyenda: string[];
}) {
  if (!cargado) {
    return <div className="horario-vacio">Seleccione el curso y pulse «Ver horario».</div>;
  }
  if (franjas.length === 0) {
    return (
      <div className="horario-vacio">
        Este paralelo aún no tiene horario. Use la pestaña «Editar» para armarlo o cargue el horario típico.
      </div>
    );
  }
  return (
    <>
      <div className="horario-scroll">
        <table className="horario-grid">
          <thead>
            <tr>
              <th className="hora-col">HORA</th>
              {DIAS.map((d) => (
                <th key={d}>{DIAS_LARGOS[d]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {franjas.map((f) => (
              <tr key={`${f.ini}-${f.fin}`}>
                <th>
                  {f.ini}
                  <br />a<br />
                  {f.fin}
                </th>
                {DIAS.map((d) => {
                  const celdas = grid.get(`${d}|${f.ini}-${f.fin}`) || [];
                  return (
                    <td key={d}>
                      {celdas.map((it, i) => {
                        const c = colorMateria(nombreMateria(it));
                        return (
                          <div
                            key={i}
                            className="horario-celda"
                            style={{ background: c.bg, color: c.fg, border: `1px solid ${c.bd}` }}
                            title={`${nombreMateria(it)}${it.docente ? ' · ' + it.docente : ''}${it.aula ? ' · ' + it.aula : ''}`}
                          >
                            <span className="hc-materia">{nombreMateria(it)}</span>
                            {it.docente && <span className="hc-meta">Doc: {it.docente}</span>}
                            {it.aula && <span className="hc-meta">Aula: {it.aula}</span>}
                            {it.observacion && <span className="hc-meta">{it.observacion}</span>}
                          </div>
                        );
                      })}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {leyenda.length > 0 && (
        <div className="horario-leyenda">
          {leyenda.map((m) => {
            const c = colorMateria(m);
            return (
              <span key={m} className="lg-item">
                <span className="lg-color" style={{ background: c.bg, border: `1px solid ${c.bd}` }} />
                {m}
              </span>
            );
          })}
        </div>
      )}
    </>
  );
}

function EditorHorario({
  items,
  materias,
  modoCustom,
  setModoCustom,
  onAgregar,
  onTipico,
  onActualizar,
  onEliminar,
  onGuardar,
  guardando,
  validando,
  bloqueado,
  vigente,
  filasAfectadas,
  tiposPorFila,
}: {
  items: ItemHorario[];
  materias: Materia[];
  modoCustom: boolean;
  setModoCustom: (v: boolean) => void;
  onAgregar: () => void;
  onTipico: () => void;
  onActualizar: (i: number, campo: keyof ItemHorario, valor: unknown) => void;
  onEliminar: (i: number) => void;
  onGuardar: () => void;
  guardando: boolean;
  validando: boolean;
  bloqueado: boolean;
  vigente: boolean;
  filasAfectadas: Set<number>;
  tiposPorFila: Map<number, Set<'CURSO' | 'DOCENTE' | 'AULA'>>;
  colorFor: (n: string, edicion?: boolean) => { bg: string; fg: string; bd: string };
}) {
  const claseCampo = (i: number, tipo: 'DOCENTE' | 'AULA') =>
    tiposPorFila.get(i + 1)?.has(tipo) ? 'campo-conflicto' : undefined;

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', marginBottom: 12 }}>
        <label className="chk" style={{ margin: 0 }}>
          <input type="checkbox" checked={modoCustom} onChange={(e) => setModoCustom(e.target.checked)} />
          Escribir materia manualmente
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn ghost onClick={onTipico}>
            <Sparkles size={15} aria-hidden="true" />
            Cargar horario típico
          </Btn>
          <Btn onClick={onAgregar}>
            <Plus size={15} aria-hidden="true" />
            Agregar clase
          </Btn>
        </div>
      </div>

      <div className="horario-scroll horario-scroll-editor">
        <table className="tabla tabla-apilada tabla-editor-horario">
          <thead>
            <tr>
              <th>Día</th>
              <th>Inicio</th>
              <th>Fin</th>
              <th>Materia</th>
              <th>Docente</th>
              <th>Aula</th>
              <th>Obs.</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className={filasAfectadas.has(i + 1) ? 'fila-conflicto' : undefined}>
                <td data-label="Día">
                  <select value={it.dia_semana} onChange={(e) => onActualizar(i, 'dia_semana', e.target.value as Dia)}>
                    {DIAS.map((d) => (
                      <option key={d} value={d}>{DIAS_LARGOS[d]}</option>
                    ))}
                  </select>
                </td>
                <td data-label="Inicio">
                  <select value={it.hora_inicio.slice(0, 5)} onChange={(e) => onActualizar(i, 'hora_inicio', e.target.value + ':00')}>
                    {HORAS.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </td>
                <td data-label="Fin">
                  <select value={it.hora_fin.slice(0, 5)} onChange={(e) => onActualizar(i, 'hora_fin', e.target.value + ':00')}>
                    {HORAS.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </td>
                <td data-label="Materia">
                  {modoCustom ? (
                    <input
                      value={it.materia_custom || ''}
                      onChange={(e) => {
                        onActualizar(i, 'materia_custom', e.target.value);
                        onActualizar(i, 'id_materia', null);
                      }}
                      placeholder="Ej. Lengua Castellana y Literatura"
                    />
                  ) : (
                    <select
                      value={it.id_materia || ''}
                      onChange={(e) => {
                        onActualizar(i, 'id_materia', e.target.value || null);
                        onActualizar(i, 'materia_custom', null);
                      }}
                    >
                      <option value="">-- Seleccionar --</option>
                      {materias.map((m) => (
                        <option key={m.id_materia} value={m.id_materia}>{m.nombre_materia}</option>
                      ))}
                    </select>
                  )}
                </td>
                <td data-label="Docente">
                  <input
                    className={claseCampo(i, 'DOCENTE')}
                    value={it.docente || ''}
                    onChange={(e) => onActualizar(i, 'docente', e.target.value)}
                    placeholder="Nombre del docente"
                    maxLength={120}
                  />
                </td>
                <td data-label="Aula">
                  <input
                    className={claseCampo(i, 'AULA')}
                    value={it.aula || ''}
                    onChange={(e) => onActualizar(i, 'aula', e.target.value)}
                    placeholder="Aula"
                    maxLength={60}
                  />
                </td>
                <td data-label="Obs."><input value={it.observacion || ''} onChange={(e) => onActualizar(i, 'observacion', e.target.value)} /></td>
                <td className="acciones">
                  <Btn ghost onClick={() => onEliminar(i)}>
                    <Trash2 size={15} aria-hidden="true" />
                    Quitar
                  </Btn>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted-foreground)' }}>
                  Sin filas. Use «Cargar horario típico» o «Agregar fila».
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Btn primary onClick={onGuardar} disabled={guardando || bloqueado}>
          <Save size={15} aria-hidden="true" />
          {guardando ? 'Guardando…' : 'Guardar horario'}
        </Btn>
        <Btn onClick={onAgregar}>
          <Plus size={15} aria-hidden="true" />
          Agregar fila
        </Btn>
        <Btn onClick={onTipico}>
          <Sparkles size={15} aria-hidden="true" />
          Cargar horario típico
        </Btn>
        <span className="horario-estado" role="status" aria-live="polite">
          {!vigente
            ? 'Pulse «Ver horario» para cargar este curso.'
            : validando
              ? 'Revisando docentes y aulas…'
              : bloqueado
                ? 'Corrija los conflictos marcados para poder guardar.'
                : 'Sin conflictos: el horario se puede guardar.'}
        </span>
      </div>
    </>
  );
}
