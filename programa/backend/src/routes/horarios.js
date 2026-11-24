import { Router } from 'express';
import { q, withTx } from '../db.js';
import { generarHorarioPDF } from '../services/horarioPdf.service.js';
import { emitirCambio } from '../services/eventos.js';
import { requiereSesion } from '../services/sesion.service.js';
import {
  auditarHorarios,
  detectarConflictos,
  formatearConflictos,
  normalizarFilaBD,
  validarItems,
} from '../services/horarioValidacion.js';

const r = Router();

// Consultar y modificar horarios requiere una sesión válida.
r.use(requiereSesion);

const SELECT_HORARIOS = `
  SELECT h."id_horario", h."id_curso", h."dia_semana", h."hora_inicio", h."hora_fin",
         h."id_materia", h."materia_custom", h."docente", h."aula", h."observacion",
         m."nombre_materia", c."grado", c."paralelo", c."gestion"
    FROM "Horario" h
    JOIN "Curso" c ON c."id_curso" = h."id_curso"
    LEFT JOIN "Materia" m ON m."id_materia" = h."id_materia"`;

function leerParametros(req) {
  const gestion = Number(req.params.gestion);
  const grado = Number(req.params.grado);
  const paralelo = String(req.params.paralelo || '').trim();
  const valido =
    Number.isInteger(gestion) && gestion > 0 &&
    Number.isInteger(grado) && grado > 0 &&
    paralelo !== '';
  return { gestion, grado, paralelo, valido };
}

// GET /api/horarios/catalogos
r.get('/catalogos', async (_req, res) => {
  try {
    const materias = await q(`SELECT "id_materia", "nombre_materia" FROM "Materia" ORDER BY "nombre_materia"`);
    res.json({ materias: materias.rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/horarios/auditar?gestion=2026 -> conflictos ya guardados
r.get('/auditar', async (req, res) => {
  try {
    const gestion = req.query.gestion ? Number(req.query.gestion) : null;
    if (req.query.gestion && (!Number.isInteger(gestion) || gestion <= 0)) {
      return res.status(400).json({ error: 'La gestión debe ser un número entero positivo.' });
    }
    const { rows } = gestion
      ? await q(`${SELECT_HORARIOS} WHERE c."gestion" = $1`, [gestion])
      : await q(SELECT_HORARIOS);
    const conflictos = auditarHorarios(rows);
    res.json({
      ok: conflictos.length === 0,
      revisados: rows.length,
      total: conflictos.length,
      conflictos,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/horarios/validar -> verifica un horario sin guardarlo
r.post('/validar', async (req, res) => {
  try {
    const { gestion, grado, paralelo } = req.body || {};
    const g = Number(gestion);
    const gr = Number(grado);
    const p = String(paralelo || '').trim();
    if (!Number.isInteger(g) || g <= 0 || !Number.isInteger(gr) || gr <= 0 || p === '') {
      return res.status(400).json({ error: 'Complete gestión, grado y paralelo.' });
    }

    const { items, errores } = validarItems((req.body || {}).items);
    if (errores.length > 0) {
      return res.json({ ok: false, errores, conflictos: [] });
    }

    const curso = await q(
      `SELECT "id_curso" FROM "Curso" WHERE "gestion"=$1 AND "grado"=$2 AND LOWER(BTRIM("paralelo"))=LOWER(BTRIM($3)) LIMIT 1`,
      [g, gr, p]
    );
    const idCurso = curso.rows[0]?.id_curso ?? null;
    const existentes = idCurso
      ? (await q(`${SELECT_HORARIOS} WHERE c."gestion" = $1 AND h."id_curso" <> $2`, [g, idCurso])).rows
      : (await q(`${SELECT_HORARIOS} WHERE c."gestion" = $1`, [g])).rows;
    const conflictos = detectarConflictos(items, existentes.map(normalizarFilaBD));

    if (conflictos.length > 0) {
      return res.json({
        ok: false,
        error: `El horario tiene ${conflictos.length} conflicto(s):\n${formatearConflictos(conflictos)}`,
        errores: [],
        conflictos,
      });
    }
    res.json({ ok: true, errores: [], conflictos: [], total: items.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/horarios/:gestion/:grado/:paralelo/pdf  -> PDF (LaTeX) del horario
r.get('/:gestion/:grado/:paralelo/pdf', async (req, res) => {
  try {
    const { gestion, grado, paralelo, valido } = leerParametros(req);
    if (!valido) {
      return res.status(400).json({ error: 'Parámetros inválidos' });
    }
    const pdf = await generarHorarioPDF(gestion, grado, paralelo);
    if (!pdf) {
      return res.status(404).json({ error: 'No existe un horario para ese curso.' });
    }
    const nombre = `horario_${grado}${paralelo.replace(/[^A-Za-z0-9_-]+/g, '')}_${gestion}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.send(pdf);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/horarios/:gestion/:grado/:paralelo
r.get('/:gestion/:grado/:paralelo', async (req, res) => {
  try {
    const { gestion, grado, paralelo, valido } = leerParametros(req);
    if (!valido) {
      return res.status(400).json({ error: 'Parámetros inválidos' });
    }
    const curso = await q(
      `SELECT "id_curso" FROM "Curso" WHERE "gestion"=$1 AND "grado"=$2 AND LOWER(BTRIM("paralelo"))=LOWER(BTRIM($3)) LIMIT 1`,
      [gestion, grado, paralelo]
    );
    const idCurso = curso.rows[0]?.id_curso || null;
    if (!idCurso) {
      // Un GET no debe crear datos: el curso se crea al guardar el horario.
      return res.json({ id_curso: null, creado: false, items: [] });
    }
    const items = await q(
      `SELECT h."id_horario", h."id_curso", h."dia_semana", h."hora_inicio", h."hora_fin",
              h."id_materia", h."materia_custom", h."docente", h."aula", h."observacion",
              m."nombre_materia"
         FROM "Horario" h
    LEFT JOIN "Materia" m ON m."id_materia" = h."id_materia"
        WHERE h."id_curso" = $1
     ORDER BY CASE h."dia_semana"
                WHEN 'LUNES' THEN 1 WHEN 'MARTES' THEN 2 WHEN 'MIERCOLES' THEN 3 WHEN 'JUEVES' THEN 4 WHEN 'VIERNES' THEN 5 WHEN 'SABADO' THEN 6 ELSE 7 END,
              h."hora_inicio", h."hora_fin"`,
      [idCurso]
    );
    res.json({ id_curso: idCurso, creado: false, items: items.rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /api/horarios/:gestion/:grado/:paralelo  -> reemplaza el horario del curso
r.put('/:gestion/:grado/:paralelo', async (req, res) => {
  try {
    const { gestion, grado, paralelo, valido } = leerParametros(req);
    if (!valido) {
      return res.status(400).json({ error: 'Parámetros inválidos' });
    }

    const { items, errores } = validarItems((req.body || {}).items);
    if (errores.length > 0) {
      return res.status(400).json({
        error: `No se guardó el horario. Revise los siguientes datos:\n${errores.map((m) => `• ${m}`).join('\n')}`,
        errores,
        conflictos: [],
      });
    }

    const result = await withTx(async (client) => {
      // Serializa las escrituras por gestión para que dos usuarios no puedan
      // guardar a la vez un mismo docente/aula en la misma franja.
      await client.query('SELECT pg_advisory_xact_lock($1, $2)', [7311, gestion]);

      const cur = await client.query(
        `SELECT "id_curso" FROM "Curso" WHERE "gestion"=$1 AND "grado"=$2 AND LOWER(BTRIM("paralelo"))=LOWER(BTRIM($3)) LIMIT 1`,
        [gestion, grado, paralelo]
      );
      let idCurso = cur.rows[0]?.id_curso;
      if (!idCurso) {
        const nc = await client.query(
          `INSERT INTO "Curso"("gestion","grado","paralelo") VALUES($1,$2,$3) RETURNING "id_curso"`,
          [gestion, grado, paralelo]
        );
        idCurso = nc.rows[0].id_curso;
      }

      // Se comparan las filas nuevas contra el resto de cursos de la gestión
      // (el horario actual de este curso se reemplaza por completo).
      const { rows: existentes } = await client.query(
        `${SELECT_HORARIOS} WHERE c."gestion" = $1 AND h."id_curso" <> $2`,
        [gestion, idCurso]
      );
      const conflictos = detectarConflictos(items, existentes.map(normalizarFilaBD));
      if (conflictos.length > 0) {
        const err = new Error(
          `No se guardó el horario: se encontraron ${conflictos.length} conflicto(s).\n${formatearConflictos(conflictos)}`
        );
        err.status = 409;
        err.conflictos = conflictos;
        throw err;
      }

      await client.query(`DELETE FROM "Horario" WHERE "id_curso"=$1`, [idCurso]);
      for (const it of items) {
        await client.query(
          `INSERT INTO "Horario"("id_curso","dia_semana","hora_inicio","hora_fin","id_materia","materia_custom","docente","aula","observacion")
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [idCurso, it.dia, it.inicio, it.fin, it.id_materia, it.materia_custom, it.docente, it.aula, it.observacion]
        );
      }
      return { idCurso, total: items.length };
    });

    res.json({ ok: true, id_curso: result.idCurso, total: result.total });
    emitirCambio('horarios', { gestion, grado, paralelo, id_curso: result.idCurso });
  } catch (e) {
    if (e.status === 409) {
      return res.status(409).json({ error: e.message, conflictos: e.conflictos || [] });
    }
    res.status(500).json({ error: e.message });
  }
});

export default r;
