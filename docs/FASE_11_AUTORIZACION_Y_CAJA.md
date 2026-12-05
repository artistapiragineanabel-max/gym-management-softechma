# Alpha 11 — autorización granular y consultas de caja

## Incorporado

- Middleware de autorización por módulo y acción en el servidor.
- Compatibilidad con permisos heredados por módulo (`students`, `cash`) y permisos granulares (`students:read`, `students:write`).
- Los roles `owner` y `admin` conservan acceso completo; los demás roles requieren concesiones explícitas.
- El portal `student` queda limitado a consultas de módulos con datos propios; se bloquean por defecto caja, usuarios, auditoría, reportes y escrituras.
- Consulta de caja abierta mediante `GET /api/cash/current`, con efectivo esperado calculado a partir de apertura y movimientos.
- Consulta de movimientos y resumen de una caja mediante `GET /api/cash/:id/movements`.
- Métodos del cliente API para consultar caja, movimientos, asistencia y auditoría.
- Límite de intentos para activación de licencia y bootstrap.
- Respuestas HTTP específicas para validaciones Zod, JSON malformado y conflictos de unicidad.
- Pruebas unitarias de autorización ejecutables con `npm test`.

## Consideraciones de integración

La autorización del backend no reemplaza el filtrado de datos por gimnasio ni los filtros por alumno. Las rutas existentes siguen aplicando esos filtros y las reglas transaccionales específicas.

La interfaz legacy no está migrada automáticamente. Debe conectarse a `client/api-client.js`, reemplazando los accesos a `localStorage` por operaciones API módulo por módulo.

## Verificación

- `node --check` sobre los archivos JavaScript.
- `npm test` sobre las pruebas unitarias sin necesidad de PostgreSQL.
- Las migraciones y pruebas de integración/aislamiento siguen requiriendo una instancia PostgreSQL real.
