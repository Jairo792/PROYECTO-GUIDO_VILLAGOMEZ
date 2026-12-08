import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { q } from '../db.js';

const execFileAsync = promisify(execFile);

const DIAS = [
  { key: 'LUNES', label: 'Lunes' },
  { key: 'MARTES', label: 'Martes' },
  { key: 'MIERCOLES', label: 'Miércoles' },
  { key: 'JUEVES', label: 'Jueves' },
  { key: 'VIERNES', label: 'Viernes' },
  { key: 'SABADO', label: 'Sábado' },
];

function nombreMateria(it) {
  return it.nombre_materia || it.materia_custom || 'Sin materia';
}

// HSL→HEX (mismo criterio de color que la pantalla, en tono claro para impresión).
function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return `${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function colorMateria(nombre) {
  let h = 0;
  for (let i = 0; i < nombre.length; i++) h = (h * 31 + nombre.charCodeAt(i)) % 360;
  return {
    bg: hslToHex(h, 62, 90),
    fg: hslToHex(h, 55, 30),
    bd: hslToHex(h, 55, 72),
  };
}

function esc(valor) {
  const PL = '\u0000';
  return String(valor ?? '')
    .replace(/\\/g, PL)
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(new RegExp(PL, 'g'), '\\textbackslash{}');
}

function nombreDeMateria(it) {
  return it.nombre_materia || it.materia_custom || 'Sin materia';
}

/**
 * Genera un PDF (carta horizontal) del horario de un paralelo usando LaTeX.
 * Devuelve un Buffer con el PDF, o null si el curso no existe.
 */
export async function generarHorarioPDF(gestion, grado, paralelo) {
  const curso = await q(
    `SELECT "id_curso" FROM "Curso" WHERE "gestion"=$1 AND "grado"=$2 AND LOWER(BTRIM("paralelo"))=LOWER(BTRIM($3)) LIMIT 1`,
    [gestion, grado, paralelo]
  );
  const idCurso = curso.rows[0]?.id_curso;
  if (!idCurso) return null;

  const { rows: items } = await q(
    `SELECT upper(h."dia_semana") AS "dia_semana", h."hora_inicio", h."hora_fin",
            m."nombre_materia", h."materia_custom", h."docente", h."aula", h."observacion"
       FROM "Horario" h LEFT JOIN "Materia" m ON m."id_materia" = h."id_materia"
      WHERE h."id_curso"=$1
      ORDER BY h."hora_inicio", h."hora_fin"`,
    [idCurso]
  );

  // Franjas horarias únicas y ordenadas
  const franjasMap = new Map();
  for (const it of items) {
    const ini = String(it.hora_inicio).slice(0, 5);
    const fin = String(it.hora_fin).slice(0, 5);
    const key = `${ini}-${fin}`;
    if (!franjasMap.has(key)) franjasMap.set(key, { ini, fin });
  }
  const franjas = Array.from(franjasMap.values()).sort((a, b) => (a.ini < b.ini ? -1 : a.ini > b.ini ? 1 : 0));

  // Matriz dia|franja -> items[]
  const grid = new Map();
  for (const it of items) {
    const ini = String(it.hora_inicio).slice(0, 5);
    const fin = String(it.hora_fin).slice(0, 5);
    const key = `${it.dia_semana}|${ini}-${fin}`;
    const arr = grid.get(key) || [];
    arr.push(it);
    grid.set(key, arr);
  }

  // Color por materia (orden determinista)
  const nombres = Array.from(new Set(items.map((it) => nombreDeMateria(it)))).sort();
  const colorDe = new Map();
  nombres.forEach((nombre, i) => {
    const col = colorMateria(nombre);
    colorDe.set(nombre, { name: `mat${i}`, fn: `mat${i}f`, hexBg: col.bg, hexFg: col.fg });
  });

  const definiciones = Array.from(colorDe.values())
    .map((c) => `\\definecolor{${c.name}}{HTML}{${c.hexBg}}\n\\definecolor{${c.fn}}{HTML}{${c.hexFg}}`)
    .join('\n');

  const headCols = DIAS.map((d) => `\\textbf{${d.label}}`).join(' & ');

  const filas = franjas.map((f) => {
    const celdas = DIAS.map((d) => {
      const arr = grid.get(`${d.key}|${f.ini}-${f.fin}`) || [];
      if (arr.length === 0) return '';
      return arr
        .map((it) => {
          const nombre = nombreDeMateria(it);
          const c = colorDe.get(nombre);
          const partes = [`\\cellcolor{${c.name}}`];
          partes.push(`\\textcolor{${c.fn}}{\\textbf{${esc(nombre)}}}`);
          if (it.docente) partes.push(`\\newline{\\scriptsize Doc: ${esc(it.docente)}}`);
          if (it.aula) partes.push(`\\newline{\\scriptsize Aula: ${esc(it.aula)}}`);
          if (it.observacion) partes.push(`\\newline{\\scriptsize ${esc(it.observacion)}}`);
          return `{\\raggedright ${partes.join('')}}`;
        })
        .join('\\par\\vspace{1mm}');
    });
    return `\\textbf{${f.ini}--${f.fin}} & ${celdas.join(' & ')} \\\\`;
  });

  const cuerpo = filas.length
    ? filas.join('\n\\hline\n')
    : `\\multicolumn{7}{|c|}{\\textit{Este paralelo aún no tiene horario registrado.}} \\\\`;

  const leyenda = Array.from(colorDe.values())
    .map((c, i) => `\\colorbox{${c.name}}{\\,}\\hspace{1mm}\\textcolor{${c.fn}}{${esc(nombres[i])}}\\hspace{4mm}`)
    .join('');

  const fecha = new Date().toLocaleDateString('es-BO');
  const titulo = `${grado}\\textordmasculine{} ${esc(paralelo)} \\textperiodcentered{} Gestión ${gestion}`;

  const tex = `\\documentclass[10pt,letterpaper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[table]{xcolor}
\\usepackage{geometry}
\\usepackage{array}
\\usepackage{tabularx}
\\usepackage{ragged2e}
\\geometry{letterpaper,landscape,margin=1.4cm}
\\definecolor{headbg}{HTML}{EDEFF2}
${definiciones}
\\setlength{\\parindent}{0pt}
\\renewcommand{\\arraystretch}{1.5}
\\begin{document}
{\\Large\\bfseries HORARIO DE CLASES}\\\\[1mm]
{\\large ${titulo}}\\\\[1mm]
{\\small Generado el ${esc(fecha)}}\\\\[4mm]
\\begin{tabularx}{\\textwidth}{|>{\\centering\\arraybackslash}p{2.2cm}|X|X|X|X|X|X|}
\\hline
\\rowcolor{headbg} \\textbf{HORA} & ${headCols} \\\\ \\hline
${cuerpo}
\\hline
\\end{tabularx}
\\vspace{4mm}
{\\small\\textbf{Materias:}} ${leyenda}
\\end{document}
`;

  const dir = await mkdtemp(path.join(tmpdir(), 'horario-pdf-'));
  const texPath = path.join(dir, 'horario.tex');
  const pdfPath = path.join(dir, 'horario.pdf');
  try {
    await writeFile(texPath, tex, 'utf8');
    await execFileAsync(
      'pdflatex',
      ['-interaction=nonstopmode', '-halt-on-error', '-output-directory', dir, 'horario.tex'],
      { cwd: dir, timeout: 60000, maxBuffer: 10 * 1024 * 1024 }
    );
    return await readFile(pdfPath);
  } catch (e) {
    let detalle = e.message;
    try {
      const log = await readFile(path.join(dir, 'horario.log'), 'utf8');
      detalle = log.split('\n').slice(-25).join('\n');
    } catch {
      /* sin log */
    }
    const err = new Error(`No se pudo compilar el PDF.\n${detalle}`);
    err.causa = e;
    throw err;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
