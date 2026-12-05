# Fase 4 — Licencias comerciales SOFTECHMA

## Incorporado
- Emisión de claves de licencia de un solo uso mediante `POST /api/softechma/licenses`.
- Consulta de licencias emitidas mediante `GET /api/softechma/licenses`.
- Suspensión/revocación de claves aún no activadas mediante `PATCH /api/softechma/licenses/:id`.
- Activación de una clave mediante `POST /api/license/activate`; crea el gimnasio, la cuenta propietaria y el registro de licencia dentro de una transacción.
- Claves almacenadas como SHA-256; la clave en claro se devuelve una sola vez al emitirla.
- El token JWT ahora incluye el identificador de alumno cuando la cuenta está vinculada al portal.
- Cliente JavaScript HTTP reutilizable en `client/api-client.js`.

## Migración requerida
Ejecutar `npm run db:migrate` con la base de datos configurada. La migración `004_commercial_license_keys.sql` crea el inventario de claves de licencia.

## Administración privada
Configurar `PLATFORM_ADMIN_KEY` con un secreto aleatorio de al menos 32 caracteres. Enviar su valor como cabecera `X-Platform-Admin-Key`. Nunca incluir esta clave en el frontend, HTML, aplicación del gimnasio o repositorio público.

## Emisión
`POST /api/softechma/licenses`

```json
{ "edition": "STANDARD", "maxUsers": 25, "notes": "Venta directa - cliente" }
```

La respuesta incluye `licenseKey` una sola vez. Guardarla en un gestor seguro y entregarla al comprador por un canal privado.

## Activación
`POST /api/license/activate`

```json
{
  "licenseKey": "CLAVE-ENTREGADA-AL-CLIENTE",
  "gymName": "Gimnasio Ejemplo",
  "slug": "gimnasio-ejemplo",
  "username": "administrador",
  "fullName": "Administrador del gimnasio",
  "password": "Una-clave-larga-y-unica-2026",
  "currency": "ARS"
}
```

## Limitaciones pendientes
- Esta fase no entrega todavía un panel visual de administración; las rutas son API privadas.
- La limitación `max_users` debe aplicarse en la creación/activación de usuarios en una fase posterior.
- No hay todavía transferencia de licencia entre instalaciones ni mecanismo de recuperación de activación.
- El cliente API es una capa reutilizable, no implica que los módulos del HTML heredado ya estén conectados.
- Antes de producción se requieren pruebas de integración con PostgreSQL, revisión de autorización, rotación de secretos, copias de seguridad y pruebas de restauración.
