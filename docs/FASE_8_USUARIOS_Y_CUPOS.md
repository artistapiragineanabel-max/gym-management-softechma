# Fase 8 — Gestión de usuarios y cupos de licencia

## Endpoints agregados

- `GET /api/users`: lista usuarios del gimnasio autenticado (solo owner/admin). No devuelve hashes de contraseña.
- `POST /api/users`: crea usuario de rol `admin`, `employee`, `instructor` o `student`. Exige contraseña de al menos 12 caracteres.
- `PATCH /api/users/:id`: actualiza nombre, correo, permisos, estado activo o contraseña. No permite cambiar roles en caliente; para cambiar roles debe existir un flujo administrativo auditado específico.

## Reglas

- Todas las consultas limitan por `gym_id` obtenido del JWT validado.
- El cupo de usuarios activos se valida dentro de transacción con advisory lock y bloqueo de la licencia.
- Las cuentas de alumno requieren `studentId` perteneciente al mismo gimnasio y que todavía no tenga cuenta vinculada.
- Se impide editar desde este endpoint la cuenta propietaria de otro usuario.
- La contraseña nunca se devuelve y se almacena con bcrypt.
- Se registran altas y modificaciones en auditoría.

## Limitaciones pendientes

- Falta ejecutar pruebas de integración contra PostgreSQL real, incluidos dos intentos concurrentes de ocupar el último cupo.
- La interfaz HTML todavía requiere integración visual completa con estos endpoints.
- Los permisos granulares por módulo requieren middleware de autorización por acción; el control actual de esta fase es por rol.
- La administración de usuarios no sustituye una auditoría externa de seguridad antes de producción.
