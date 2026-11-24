-- Aprobación de inscripción/admisión a un grado/paralelo.
-- Aplica estos cambios sobre una base de datos ya existente (no borra datos).
-- El backend también los aplica automáticamente al iniciar.

BEGIN;

ALTER TABLE "Control_Inscripcion"
    ADD COLUMN IF NOT EXISTS "aprobado_por" VARCHAR(150),
    ADD COLUMN IF NOT EXISTS "fecha_aprobacion" TIMESTAMP,
    ADD COLUMN IF NOT EXISTS "observacion" VARCHAR(255);

-- Registros históricos: ya estaban admitidos.
UPDATE "Control_Inscripcion"
   SET "estado" = 'Aprobado',
       "aprobado_por" = COALESCE("aprobado_por", 'Registro previo'),
       "fecha_aprobacion" = COALESCE("fecha_aprobacion", "fecha"::timestamp)
 WHERE UPPER(BTRIM("estado")) IN ('INSCRITO', 'APROBADO')
   AND ("estado" <> 'Aprobado' OR "aprobado_por" IS NULL);

COMMIT;
