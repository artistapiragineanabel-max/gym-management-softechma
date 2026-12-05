# Fase 9 — Membresías, renovaciones y cuentas por cobrar

## Alcance incorporado
- Alta transaccional de membresías asociadas a alumnos y planes del mismo gimnasio.
- Cálculo de fecha de finalización a partir de la duración del plan cuando no se informa `endsOn`.
- Validación de solapamientos de membresías activas para un mismo alumno.
- Creación opcional de una deuda por el importe de la membresía.
- Cancelación administrativa de membresías activas con motivo auditable.
- Consulta de membresías, deudas y pagos con aislamiento por gimnasio y restricción de datos propios para el rol alumno.
- Alta de deudas manuales y consulta filtrada por alumno/estado.
- Métodos nuevos en `client/api-client.js`.

## Endpoints
- `GET /api/memberships?studentId=`
- `POST /api/memberships` — `studentId`, `planId?`, `startsOn`, `endsOn?`, `price?`, `createDebt?`, `description?`.
- `PATCH /api/memberships/:id/cancel` — `reason?`.
- `GET /api/debts?studentId=&status=`
- `POST /api/debts` — `studentId`, `amount`, `description`, `dueDate?`.
- `GET /api/payments?studentId=`

## Migración 007
Agrega fecha de actualización/cancelación a membresías, vinculación de deudas a membresías, vencimiento de deudas e índices de consulta.

## Importante
La creación de una membresía no cobra automáticamente. Si `createDebt` es verdadero (predeterminado), registra el saldo pendiente; el cobro se realiza mediante `POST /api/payments` y puede imputarse parcialmente con `debtId`. Para efectivo se exige una caja abierta. La operación de pago y la actualización del saldo se ejecutan en una transacción.

## Migraciones
El ejecutor ahora registra nombre y SHA-256 de cada migración en `schema_migrations`, aplica cada archivo una sola vez y bloquea ejecuciones concurrentes. No modificar migraciones ya aplicadas: agregar una nueva numerada.

## Validación
Se verificó sintaxis con `node --check`. No se ejecutaron migraciones ni pruebas de integración contra PostgreSQL en este entorno.
