-- =====================================================================
-- CORRECCIÓN DE CONFLICTOS DE HORARIO (datos de demostración)
-- =====================================================================
-- El horario de ejemplo se cargó repitiendo los mismos docentes y aulas en
-- todos los paralelos a la misma hora, lo que genera cientos de choques:
-- un docente en dos cursos a la vez y un aula ocupada por dos cursos.
--
-- Este script reasigna, para cada curso, un docente propio y un aula propia,
-- de modo que ninguna clase se cruce. No borra clases ni cambia horarios:
-- solo actualiza las columnas "docente" y "aula".
--
-- Uso:
--   psql -h localhost -U postgres -d bdd_definitiva -f corregir_conflictos_horarios.sql
--
-- Es idempotente: se puede ejecutar varias veces.
-- =====================================================================

BEGIN;

WITH docentes (orden, nombre) AS (
    VALUES
        (1,  'Prof. Rojas'),
        (2,  'Prof. Mamani'),
        (3,  'Prof. Quispe'),
        (4,  'Prof. Condori'),
        (5,  'Prof. Nina'),
        (6,  'Prof. Flores'),
        (7,  'Prof. Vaca'),
        (8,  'Prof. López'),
        (9,  'Prof. Cruz'),
        (10, 'Prof. Villarroel'),
        (11, 'Prof. Choque'),
        (12, 'Prof. Ticona')
),
cursos AS (
    SELECT
        c."id_curso",
        c."grado",
        UPPER(BTRIM(c."paralelo")) AS paralelo,
        ROW_NUMBER() OVER (ORDER BY c."gestion", c."grado", UPPER(BTRIM(c."paralelo"))) AS orden
    FROM "Curso" c
)
UPDATE "Horario" h
   SET "docente" = d.nombre,
       "aula"    = 'Aula ' || cu."grado" || cu.paralelo
  FROM cursos cu
  JOIN docentes d ON d.orden = cu.orden
 WHERE h."id_curso" = cu."id_curso";

-- Verificación rápida: debe devolver 0.
SELECT COUNT(*) AS conflictos_restantes
FROM "Horario" a
JOIN "Horario" b
  ON a."id_horario" < b."id_horario"
 AND a."dia_semana" = b."dia_semana"
 AND a."hora_inicio" < b."hora_fin"
 AND b."hora_inicio" < a."hora_fin"
JOIN "Curso" ca ON ca."id_curso" = a."id_curso"
JOIN "Curso" cb ON cb."id_curso" = b."id_curso"
WHERE ca."gestion" = cb."gestion"
  AND (
        (BTRIM(COALESCE(a."docente", '')) <> ''
         AND LOWER(BTRIM(a."docente")) = LOWER(BTRIM(b."docente")))
     OR (BTRIM(COALESCE(a."aula", '')) <> ''
         AND LOWER(BTRIM(a."aula")) = LOWER(BTRIM(b."aula")))
  );

COMMIT;
