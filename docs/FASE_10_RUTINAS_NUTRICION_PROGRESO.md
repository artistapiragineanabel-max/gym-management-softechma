# Fase 10 — Rutinas, nutrición y seguimiento del progreso

Esta fase incorpora endpoints de dominio para administrar rutinas, planes nutricionales y registros de evolución física con separación por gimnasio.

## Endpoints

- `GET /api/routines` — lista rutinas; el alumno solo ve las propias y el instructor ve las asignadas a su cuenta o sin instructor asignado.
- `POST /api/routines` — crea una rutina, valida alumno e instructor dentro del gimnasio y registra auditoría.
- `PATCH /api/routines/:id` — permite editar título, objetivo, fechas y contenido; el instructor solo modifica rutinas asignadas a él.
- `GET /api/nutrition-plans` — lista planes nutricionales; el portal de alumno solo consulta los propios.
- `POST /api/nutrition-plans` — asigna un plan a un alumno activo del mismo gimnasio.
- `PATCH /api/nutrition-plans/:id` — actualiza título y contenido.
- `GET /api/progress` — consulta registros de evolución, limitados al alumno autenticado cuando corresponde.
- `POST /api/progress` — registra mediciones, métricas estructuradas y notas con auditoría.

Las escrituras genéricas de `/api/resources/:resource` quedan bloqueadas para `routines`, `nutrition` y `progress`, de modo que las operaciones pasen por validaciones específicas.

## Datos y seguridad

La migración `008_training_nutrition_progress.sql` agrega `updated_at` a planes nutricionales, `created_by` a registros de progreso, claves e índices compuestos para reforzar integridad por gimnasio.

Los objetos `content` y `metrics` son JSONB estructurados. La API valida que sean objetos y limita la cantidad de propiedades, pero la semántica de cada ejercicio, nutriente o métrica debe validarse también en la interfaz y en futuras reglas de negocio.

## Límites de verificación

Se verificó sintaxis JavaScript con `node --check` y la estructura del ZIP. No se ejecutó PostgreSQL en este entorno, por lo que la migración y los endpoints aún requieren pruebas de integración, pruebas de autorización por rol y pruebas multiempresa antes de producción.
