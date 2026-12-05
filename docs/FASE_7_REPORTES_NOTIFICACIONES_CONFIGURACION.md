# Fase 7 — Reportes, notificaciones y configuración

## Incorporado

- Endpoint de resumen de dashboard para administradores y empleados.
- Resumen limitado al propio alumno cuando la sesión tiene rol `student`.
- Reporte financiero agrupado por fecha, medio de pago y moneda, con filtros opcionales `from` y `to` (solo owner/admin).
- Edición controlada de la configuración del gimnasio (solo owner/admin).
- Centro de notificaciones con destinatario opcional por usuario, lectura y eliminación.
- Restricción de destinatarios al mismo gimnasio mediante validación de API y FK compuesta.
- Índices para notificaciones, vencimientos de membresías, deudas y movimientos de caja.
- Métodos correspondientes en `client/api-client.js`.
- Middleware de errores trasladado al final de las rutas para que cubra también las rutas incorporadas posteriormente.

## Rutas

- `GET /api/dashboard/summary`
- `GET /api/reports/financial?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `PATCH /api/settings/gym`
- `GET /api/notifications`
- `POST /api/notifications`
- `POST /api/notifications/:id/read`
- `DELETE /api/notifications/:id`

## Consideraciones

La aplicación todavía no se considera lista para producción. Esta fase amplía el backend y el cliente API, pero no conecta automáticamente todas las pantallas del HTML heredado. La migración `006_notifications_and_reporting.sql` debe ejecutarse sobre PostgreSQL antes de usar las rutas nuevas. No se han ejecutado pruebas de integración contra un servidor PostgreSQL en este entorno.
