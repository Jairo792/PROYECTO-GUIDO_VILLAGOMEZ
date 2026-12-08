import { q } from '../db.js';

// Migraciones idempotentes que se aplican al iniciar el servidor.
// Permiten actualizar bases de datos ya existentes sin borrar información.
const MIGRACIONES = [
  `
  ALTER TABLE "Control_Inscripcion"
    ADD COLUMN IF NOT EXISTS "aprobado_por" VARCHAR(150),
    ADD COLUMN IF NOT EXISTS "fecha_aprobacion" TIMESTAMP,
    ADD COLUMN IF NOT EXISTS "observacion" VARCHAR(255);
  `,
  // Los registros históricos ("INSCRITO") ya estaban admitidos: se marcan
  // como aprobados para que no aparezcan como pendientes de admisión.
  `
  UPDATE "Control_Inscripcion"
     SET "estado" = 'Aprobado',
         "aprobado_por" = COALESCE("aprobado_por", 'Registro previo'),
         "fecha_aprobacion" = COALESCE("fecha_aprobacion", "fecha"::timestamp)
   WHERE UPPER(BTRIM("estado")) IN ('INSCRITO', 'APROBADO')
     AND ("estado" <> 'Aprobado' OR "aprobado_por" IS NULL);
  `,
];

export async function ejecutarMigraciones() {
  for (const sql of MIGRACIONES) {
    await q(sql);
  }
}
