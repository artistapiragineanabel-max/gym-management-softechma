# Fase 2 — API transaccional y aislamiento multi-gimnasio

## Implementado en esta entrega

- Migración `002_tenant_integrity.sql`: agrega claves únicas compuestas e integridad referencial compuesta para impedir relaciones entre gimnasios distintos en alumnos, membresías, pagos, caja, asistencias, rutinas, nutrición, progreso y deudas.
- El ejecutor de migraciones aplica los archivos SQL numerados en orden.
- CRUD controlado para actualizar y eliminar (baja lógica de alumnos) alumnos, instructores y planes; eliminación administrativa para rutinas y planes de nutrición.
- Operaciones de asistencia con validación de alumno activo, control de ingreso duplicado y egreso de un ingreso abierto.
- Caja: apertura única por gimnasio, movimientos y cierre con cálculo del efectivo esperado y diferencia.
- Cobros: valida alumno y membresía dentro del mismo gimnasio; los cobros en efectivo requieren caja abierta y generan movimiento de caja en la misma transacción.
- Consulta de estado de licencia desde sesión autenticada.
- Se bloqueó la creación genérica de pagos, caja, movimientos, asistencias, deudas y membresías para forzar los endpoints transaccionales.

## Endpoints añadidos

- `PUT /api/resources/students/:id`
- `PUT /api/resources/instructors/:id`
- `PUT /api/resources/plans/:id`
- `DELETE /api/resources/:resource/:id`
- `POST /api/attendance/entry` `{ "studentId": "uuid" }`
- `POST /api/attendance/:id/exit`
- `POST /api/cash/open` `{ "openingAmount": 0 }`
- `POST /api/cash/:id/movements` `{ "kind": "income|expense", "amount": 1, "concept": "..." }`
- `POST /api/cash/:id/close` `{ "countedAmount": 0 }`
- `POST /api/payments` `{ "studentId": "uuid", "amount": 100, "method": "efectivo", "cashSessionId": "uuid" }`
- `GET /api/license/status`

## Restricciones y pendientes

- Esta entrega todavía no conecta el HTML legado con la API; el prototipo sigue operando con `localStorage` hasta completar el adaptador y migrar cada flujo.
- La migración de integridad puede fallar si la base ya contiene referencias cruzadas o huérfanas. Antes de producción hay que ejecutar un diagnóstico y corregir esos datos.
- Falta probar las migraciones contra una instancia PostgreSQL real y realizar pruebas automatizadas de aislamiento entre dos gimnasios.
- Falta una consola central de SOFTECHMA para emitir, revocar, transferir y recuperar licencias, además de un mecanismo de activación offline firmado si se requiere operar sin Internet.
- Faltan flujos completos de membresías, pagos parciales con generación automática de deuda, cobranza de saldos, reembolsos, cierres contables y conciliación.
- Faltan pruebas de penetración, recuperación de backups, monitoreo, logs centralizados y despliegue TLS.

## Verificación realizada

- `node --check server/src/index.js`: correcto.
- `node --check server/src/migrate.js`: correcto.
- No se afirma validación de ejecución real, integración de PostgreSQL ni pruebas de navegador en esta entrega.
