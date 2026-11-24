import { Router } from 'express';
import { q } from '../db.js';

const r = Router();

// Información de un curso por gestión/grado/paralelo: incluye cuántos
// estudiantes están registrados en ese curso (control de inscripción + cupo).
r.get('/curso', async (req, res) => {
  try {
    const gestion = Number(req.query.gestion);
    const grado = Number(req.query.grado);
    const paralelo = String(req.query.paralelo ?? '').trim();
    const valido =
      Number.isInteger(gestion) &&
      gestion > 0 &&
      Number.isInteger(grado) &&
      grado > 0 &&
      paralelo !== '';
    if (!valido) {
      return res.json({ curso: null, estudiantes_registrados: 0 });
    }
    const { rows } = await q(
      `SELECT c."id_curso", c."gestion", c."grado", c."paralelo",
              (SELECT COUNT(*) FROM "Control_Inscripcion" ci
                 JOIN "Cupo" cu ON cu."id_cupo" = ci."id_cupo"
                WHERE cu."id_curso" = c."id_curso") AS "estudiantes_registrados"
         FROM "Curso" c
        WHERE c."gestion"=$1 AND c."grado"=$2 AND LOWER(BTRIM(c."paralelo"))=LOWER(BTRIM($3))
        ORDER BY c."id_curso" LIMIT 1`,
      [gestion, grado, paralelo]
    );
    const curso = rows[0] || null;
    res.json({
      curso: curso
        ? {
            id_curso: curso.id_curso,
            gestion: curso.gestion,
            grado: curso.grado,
            paralelo: curso.paralelo,
          }
        : null,
      estudiantes_registrados: curso ? Number(curso.estudiantes_registrados) : 0,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

r.get('/', async (_req, res) => {
  try {
    const idiomas = await q(
      `SELECT "id_idioma", "nombre_idioma" FROM "Idioma" ORDER BY "nombre_idioma"`
    );
    const servicios = await q(
      `SELECT "id_servicio", "nombre_servicio" FROM "Servicio_Multidisciplinario" ORDER BY "nombre_servicio"`
    );
    res.json({
      idiomas: idiomas.rows,
      servicios: servicios.rows,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default r;
