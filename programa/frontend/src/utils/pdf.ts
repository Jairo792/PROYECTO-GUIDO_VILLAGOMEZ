import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Seccion } from './ficha';
import type { EstudianteLista } from '../api/types';
import { normalizarEstado } from '../components/EstadoInscripcion';

// Paleta "print" inspirada en Juki Judge: tinta sobre papel, acento azul.
const AZUL: [number, number, number] = [35, 101, 166];
const NAVY: [number, number, number] = [28, 70, 112];
const INK: [number, number, number] = [26, 26, 26];
const MUTED: [number, number, number] = [86, 90, 100];
const BORDE: [number, number, number] = [215, 218, 222];
const CLARO: [number, number, number] = [240, 241, 242];
const CODIGO: [number, number, number] = [28, 70, 112];

export interface FichaPdfProps {
  nombre: string;
  codigo: string;
  sexo: string;
  documento: string;
  fechaNacimiento: string;
  secciones: Seccion[];
}

const escritura = (codigo: string): string => {
  const limpio = codigo.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return `ficha_${limpio || 'estudiante'}.pdf`;
};

export function exportarFichaPDF(props: FichaPdfProps): void {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margenX = 14;
  const hoy = new Date().toLocaleDateString('es-BO');
  const altoCabecera = 30;

  // ---------- cabecera (banda azul, estilo navbar de Juki) ----------
  doc.setFillColor(...CODIGO);
  doc.rect(0, 0, pageW, altoCabecera, 'F');

  doc.setFont('courier', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...AZUL);
  doc.text('EDUCACIÓN ESPECIAL · REGISTRO DE ESTUDIANTES', margenX, 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('FICHA DE ESTUDIANTE', margenX, 17);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text(props.nombre, margenX, 24);

  // chip con el código SIE (insignia azul)
  const chipTexto = `SIE: ${props.codigo || '—'}`;
  doc.setFont('courier', 'bold');
  doc.setFontSize(9);
  doc.setFillColor(...AZUL);
  const chipW = doc.getTextWidth(chipTexto) + 8;
  const chipX = pageW - margenX - chipW;
  doc.roundedRect(chipX, 7, chipW, 7.5, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(chipTexto, chipX + 4, 11.9);

  // línea de acento
  doc.setFillColor(...AZUL);
  doc.rect(0, altoCabecera, pageW, 1.4, 'F');

  // ---------- resumen rápido ----------
  let y = altoCabecera + 8;
  autoTable(doc, {
    startY: y,
    margin: { left: margenX, right: margenX, bottom: 20 },
    head: [['Sexo', 'Documento', 'Fecha de nacimiento']],
    body: [[props.sexo || '—', props.documento || '—', props.fechaNacimiento || '—']],
    theme: 'grid',
    headStyles: {
      font: 'courier',
      fontStyle: 'bold',
      fontSize: 8,
      textColor: MUTED,
      fillColor: CLARO,
      halign: 'left',
    },
    styles: {
      font: 'helvetica',
      fontSize: 10,
      textColor: INK,
      lineColor: BORDE,
      lineWidth: 0.15,
      cellPadding: 3,
      halign: 'left',
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;

  // ---------- secciones ----------
  const secciones = props.secciones.filter((s) => s.pares.some(([, v]) => v !== ''));

  for (const seccion of secciones) {
    if (y > pageH - 30) {
      doc.addPage();
      y = 18;
    }

    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...AZUL);
    doc.text(seccion.titulo.toUpperCase(), margenX, y);
    doc.setDrawColor(...AZUL);
    doc.setLineWidth(0.4);
    doc.line(margenX, y + 2, pageW - margenX, y + 2);

    autoTable(doc, {
      startY: y + 4,
      margin: { left: margenX, right: margenX, bottom: 20 },
      body: seccion.pares.map(([k, v]) => [k, v === '' ? '—' : v]),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 9,
        textColor: INK,
        lineColor: BORDE,
        lineWidth: 0.15,
        cellPadding: 2.5,
        overflow: 'linebreak',
        valign: 'top',
      },
      bodyStyles: { fillColor: 255 },
      alternateRowStyles: { fillColor: CLARO },
      columnStyles: {
        0: {
          font: 'courier',
          fontStyle: 'bold',
          fontSize: 8,
          textColor: MUTED,
          cellWidth: 52,
        },
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // ---------- pies de página ----------
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    if (p > 1) {
      // banda superior repetida en páginas siguientes
      doc.setFillColor(...CODIGO);
      doc.rect(0, 0, pageW, 7, 'F');
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...AZUL);
      doc.text('FICHA DE ESTUDIANTE', margenX, 4.6);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(9);
      doc.text(props.nombre, pageW - margenX, 4.6, { align: 'right' });
      doc.setFillColor(...AZUL);
      doc.rect(0, 7, pageW, 0.8, 'F');
    }
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(`Registro de Estudiantes · Ficha generada el ${hoy}`, margenX, pageH - 7);
    doc.text(`Página ${p} de ${total}`, pageW - margenX, pageH - 7, { align: 'right' });
  }

  doc.save(escritura(props.codigo));
}

const escrituraListado = (filtro?: string): string => {
  const limpio = (filtro || 'todos').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return `listado_estudiantes_${limpio || 'todos'}.pdf`;
};

// Unidad educativa fija que encabeza el reporte.
const UNIDAD_EDUCATIVA = 'UNIDAD EDUCATIVA: GUIDO';

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

const GRIS: [number, number, number] = [247, 247, 247];
const BORDE_GRIS: [number, number, number] = [190, 190, 190];

/** Formatea una fecha ISO (YYYY-MM-DD) como "26 de jul. de 2011". */
function formatoFechaNacimiento(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  const m = Number(mes);
  if (!anio || !m || !dia) return iso.slice(0, 10);
  return `${Number(dia)} de ${MESES_CORTOS[m - 1]}. de ${anio}`;
}

export interface ListadoPdfProps {
  estudiantes: EstudianteLista[];
  /** Descripción del filtro aplicado (p. ej. "3º A"). Vacío u omitido = todos. */
  filtro?: string;
}

interface GrupoListado {
  grado: string;
  paralelo: string;
  items: EstudianteLista[];
}

const ORDINALES = ['', 'Primero', 'Segundo', 'Tercero', 'Cuarto', 'Quinto', 'Sexto'];

/** Convierte el número de grado en el nombre del curso: 1 → "Primero de Secundaria". */
function nombreCurso(grado: string): string {
  if (!grado) return 'Curso no asignado';
  const n = Number(grado);
  if (!Number.isFinite(n) || n <= 0) return `${grado} de Secundaria`;
  const palabra = ORDINALES[n];
  return `${palabra || `${n}º`} de Secundaria`;
}

/** Agrupa por grado y paralelo, ordenando el listado de forma escolar. */
function agruparPorCurso(estudiantes: EstudianteLista[]): GrupoListado[] {
  const orden = [...estudiantes].sort((a, b) => {
    const ga = a.grado ?? 9999;
    const gb = b.grado ?? 9999;
    if (ga !== gb) return ga - gb;
    const pa = (a.paralelo || '').toUpperCase();
    const pb = (b.paralelo || '').toUpperCase();
    if (pa !== pb) return pa.localeCompare(pb);
    return (a.nombre_completo || '').toUpperCase().localeCompare((b.nombre_completo || '').toUpperCase());
  });

  const mapa = new Map<string, GrupoListado>();
  for (const it of orden) {
    const grado = it.grado == null ? '' : String(it.grado);
    const paralelo = it.paralelo || '';
    const key = `${grado}|${paralelo.toUpperCase()}`;
    let g = mapa.get(key);
    if (!g) {
      g = { grado, paralelo, items: [] };
      mapa.set(key, g);
    }
    g.items.push(it);
  }
  return [...mapa.values()];
}

export function construirListadoEstudiantesPDF(props: ListadoPdfProps): jsPDF {
  const { estudiantes, filtro } = props;
  const doc = new jsPDF('p', 'pt', 'letter'); // tamaño carta
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margenL = 40;
  const margenR = 40;
  const hoy = new Date().toLocaleDateString('es-BO');
  const gestion = new Date().getFullYear();

  // ---------- cabecera institucional ----------
  let y = 54;
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('SISTEMA DE INFORMACIÓN EDUCATIVA', margenL, y);
  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('SUB SISTEMA DE EDUCACIÓN REGULAR', margenL, y);
  y += 12;
  doc.text(UNIDAD_EDUCATIVA, margenL, y);
  y += 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`ESTUDIANTES INSCRITOS - GESTIÓN ${gestion}`, margenL, y);
  y += 16;

  // ---------- cuerpo agrupado por curso ----------
  const grupos = agruparPorCurso(estudiantes);
  const body: unknown[] = [];
  let n = 0;
  const estiloGrupo = {
    font: 'helvetica' as const,
    fontStyle: 'bold' as const,
    fontSize: 8,
    halign: 'left' as const,
    fillColor: GRIS,
  };
  for (const g of grupos) {
    body.push([{ content: nombreCurso(g.grado), colSpan: 7, styles: estiloGrupo }]);
    body.push([{ content: `Paralelo : ${g.paralelo || '—'}`, colSpan: 7, styles: estiloGrupo }]);
    for (const it of g.items) {
      n += 1;
      body.push([
        String(n),
        it.codigo_sie_cee || '—',
        `${it.tipo_documento || ''} ${it.numero_documento || ''}`.trim() || '—',
        it.nombre_completo || '—',
        it.sexo || '—',
        formatoFechaNacimiento(it.fecha_nacimiento),
        normalizarEstado(it.estado_inscripcion) === 'pendiente' ? 'PENDIENTE' : 'EFECTIVO',
      ]);
    }
  }

  const colNo = 24;
  const colCodigo = 74;
  const colCarnet = 76;
  const colGenero = 42;
  const colFecha = 78;
  const colMatricula = 58;

  autoTable(doc, {
    startY: y,
    margin: { left: margenL, right: margenR, bottom: 46 },
    head: [['No', 'Código SIE', 'Carnet', 'Nombre Completo', 'Género', 'Fecha Nacimiento', 'Matrícula']],
    body: body as never,
    theme: 'grid',
    headStyles: {
      font: 'helvetica',
      fontStyle: 'bold',
      fontSize: 8,
      textColor: INK,
      fillColor: GRIS,
      lineColor: BORDE_GRIS,
      lineWidth: 0.1,
      halign: 'left',
    },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      textColor: INK,
      lineColor: BORDE_GRIS,
      lineWidth: 0.1,
      cellPadding: 2.5,
      overflow: 'linebreak',
      valign: 'middle',
    },
    bodyStyles: { fillColor: 255 },
    alternateRowStyles: { fillColor: 255 },
    columnStyles: {
      0: { cellWidth: colNo, halign: 'center' },
      1: { cellWidth: colCodigo },
      2: { cellWidth: colCarnet },
      4: { cellWidth: colGenero, halign: 'center' },
      5: { cellWidth: colFecha, halign: 'center' },
      6: { cellWidth: colMatricula, halign: 'center' },
    },
  });

  // ---------- pies de página ----------
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    const pie = `${UNIDAD_EDUCATIVA.replace('UNIDAD EDUCATIVA: ', '')} · Sistema de Información Educativa${
      filtro ? ` · Curso: ${filtro}` : ''
    } · Generado el ${hoy}`;
    doc.text(pie, margenL, pageH - 24);
    doc.text(`Página ${p} de ${total}`, pageW - margenR, pageH - 24, { align: 'right' });
  }

  return doc;
}

export function exportarListadoEstudiantesPDF(props: ListadoPdfProps): void {
  construirListadoEstudiantesPDF(props).save(escrituraListado(props.filtro));
}