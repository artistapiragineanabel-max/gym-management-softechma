# Alpha 12 — cierre de backend y administración SOFTECHMA

## Cambios realizados

- El servidor puede importarse desde pruebas/herramientas sin abrir un puerto automáticamente; el inicio y apagado controlado quedan reservados a la ejecución directa.
- Se agregó cierre ordenado del pool PostgreSQL ante `SIGTERM` y `SIGINT`.
- Se agregó una respuesta JSON uniforme para endpoints `/api` inexistentes.
- Se completó la consola privada SOFTECHMA con resumen de licencias, gimnasios y usuarios activos, listado de instalaciones y administración del estado operativo del gimnasio y de su licencia.
- Se agregó `client/softechma-admin-client.js`. La clave privada se solicita mediante un proveedor en memoria y no se guarda en `localStorage` ni `sessionStorage`.
- Las rutinas consultadas por un instructor quedan limitadas a las asignadas a ese instructor; no se exponen rutinas sin asignación de otros responsables.
- Los pagos verifican que la membresía corresponda al alumno seleccionado y que toda caja informada pertenezca al gimnasio y continúe abierta.
- Los cobros en efectivo requieren una caja abierta y registran su movimiento dentro de la misma transacción.

## Endpoints nuevos

- `GET /api/softechma/overview`
- `GET /api/softechma/gyms`
- `PATCH /api/softechma/gyms/:id` con `gymStatus` (`active`, `suspended`, `closed`) y/o `licenseStatus` (`active`, `suspended`, `revoked`, `expired`).

Todos requieren `X-Platform-Admin-Key` y un secreto de al menos 32 caracteres configurado exclusivamente en el servidor.

## Pendiente antes de producción

- Integración de punta a punta de `legacy/GYM_MANAGEMENT_referencia.html` con `client/api-client.js`; el HTML legado sigue siendo una referencia y no se debe presentar como frontend conectado.
- Pruebas de integración y concurrencia contra PostgreSQL real.
- Validación de backup y restauración, HTTPS, CORS real, monitoreo y despliegue.
- Revisión de seguridad independiente y prueba de aislamiento entre dos gimnasios.

## Verificación de esta entrega

Se ejecuta `node --check` sobre los archivos JS. Las pruebas unitarias puras se ejecutan con `node --test`. No se declara validada la base PostgreSQL ni el despliegue remoto en esta sesión.
