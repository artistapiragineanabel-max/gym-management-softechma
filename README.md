# GYM MANAGEMENT — SOFTECHMA

Producto propio de gestión de gimnasios con modelo comercial de licencia perpetua de pago único.

## Stack

- Node.js 20+
- Express 4
- PostgreSQL 16
- JWT para autenticación de API (sesiones de 8 horas)
- bcryptjs para hash de contraseñas
- Zod para validación de entrada

## Inicio local

1. Copiar `.env.example` a `.env` y generar secretos aleatorios fuertes para `JWT_SECRET`, `BOOTSTRAP_SECRET` y `PLATFORM_ADMIN_KEY`.
2. Configurar `POSTGRES_PASSWORD` y `DATABASE_URL`.
3. Ejecutar `docker compose up -d postgres`.
4. Ejecutar `npm install`.
5. Ejecutar `npm run db:migrate`.
6. Ejecutar `npm start`.

La API escucha en el puerto 4000 por defecto. `GET /api/health` informa el estado de PostgreSQL.

## Migraciones

Las migraciones SQL numeradas se ejecutan en orden por `npm run db:migrate`. Están escritas para poder volver a ejecutarse en la mayoría de sus sentencias (`IF NOT EXISTS`). Ejecutarlas primero en un entorno de prueba y mantener backup de la base.

## Estructura

- `legacy/`: HTML de referencia original, preservado.
- `server/src/`: API y conexión PostgreSQL.
- `server/sql/`: esquema y migraciones.
- `client/api-client.js`: cliente HTTP reutilizable.
- `installer/`: pantalla inicial de activación de licencia.
- `platform-admin/`: interfaz de administración de licencias SOFTECHMA.
- `docs/`: auditorías y notas por fase.

## Estado

Alpha 12: se completa la API de administración central SOFTECHMA para resumen, listado y suspensión/reactivación de gimnasios/licencias; se endurece la validación de pagos en efectivo y membresías; se ajusta el alcance de rutinas para instructores; se agrega cliente HTTP privado para la consola SOFTECHMA y apagado ordenado del servidor. La interfaz HTML heredada aún no está conectada de punta a punta. No desplegar en producción ni entregar a clientes hasta completar integración, pruebas de seguridad, pruebas de integración, copias de seguridad, recuperación, documentación de instalación y validación operativa. Ver `docs/ALPHA_12_CIERRE_BACKEND.md`.

## Seguridad operativa

- No reutilizar los secretos de ejemplo.
- No exponer `PLATFORM_ADMIN_KEY` en el navegador.
- Servir frontend y API bajo HTTPS.
- Configurar CORS con orígenes explícitos.
- Restringir PostgreSQL a la red privada; no publicar el puerto 5432 en producción.
- Mantener backups automáticos y probar restauraciones.
- La licencia perpetua no implica hosting incluido: el alojamiento, las actualizaciones y el soporte deben definirse en las condiciones comerciales de SOFTECHMA.


## Alpha 8 — Gestión de usuarios y cupos

Se incorporan endpoints protegidos para listar, crear y actualizar usuarios. La creación y reactivación validan el límite de usuarios activos de la licencia dentro de transacciones con bloqueo por gimnasio para evitar sobrepasos concurrentes. Las cuentas de alumno deben vincularse a un perfil existente del mismo gimnasio. Ver `docs/FASE_8_USUARIOS_Y_CUPOS.md`.

La API requiere pruebas funcionales y de concurrencia contra PostgreSQL real antes de producción. La interfaz legacy aún no está conectada de punta a punta.


## Fase 9 — Membresías, deudas y pagos

La Alpha 9 agrega endpoints transaccionales para alta/cancelación y consulta de membresías, alta/consulta de deudas y consulta de pagos. Una membresía puede generar automáticamente una deuda pendiente, que se cobra mediante el endpoint de pagos, incluso en pagos parciales. Se valida que no se superpongan membresías activas del mismo alumno.

La migración `007_memberships_debts.sql` agrega metadatos e índices. El ejecutor de migraciones ahora conserva un registro SHA-256 y no vuelve a aplicar migraciones ya ejecutadas; si detecta que se modificó un archivo aplicado, detiene el proceso y exige una migración nueva.

**Verificación de esta entrega:** sintaxis JavaScript comprobada con `node --check`. PostgreSQL no fue iniciado en este entorno; por tanto, no se afirma que las migraciones ni los flujos de cobro hayan sido probados en una base real.

## Fase 10 — Rutinas, nutrición y progreso

La Alpha 10 incorpora endpoints específicos para crear, consultar y actualizar rutinas y planes nutricionales, además de registrar y consultar mediciones de progreso. El portal de alumnos queda limitado a sus propios registros; las operaciones de escritura genéricas para estos recursos se deshabilitan para forzar el uso de validaciones específicas. Ver `docs/FASE_10_RUTINAS_NUTRICION_PROGRESO.md`.

La migración `008_training_nutrition_progress.sql` debe ejecutarse en una base de pruebas antes de producción. Esta fase todavía no conecta automáticamente el HTML heredado a la API.


## Alpha 11 — autorización y caja

Se incorporó autorización por módulo/acción, compatibilidad con permisos heredados y endpoints de consulta de caja. Ejecutar `npm test` para las pruebas unitarias de autorización. La integración de interfaz y la validación contra PostgreSQL real siguen pendientes.
