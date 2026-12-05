# Auditoría técnica inicial — GYM MANAGEMENT

**Archivo auditado:** `legacy/GYM_MANAGEMENT_referencia.html`  
**Tamaño:** 272.035 caracteres aprox.  
**Tipo:** aplicación monolítica HTML/CSS/JavaScript de cliente.

## Inventario confirmado en el código

- 16 módulos de navegación: Dashboard, Acceso, Alumnos, Instructores, Planes y membresías, Pagos y cuotas, Apertura y cierre de caja, Rutinas, Nutrición, Seguimiento, Estadísticas e informes, Auditoría, Notificaciones, Asistente de gestión, Usuarios y Configuración.
- Portales y roles manejados en el cliente: administrador, empleado y alumno (el código también contempla instructor en algunos puntos).
- Persistencia principal mediante `localStorage`, clave `gym_management_demo_v1`; tema visual en otra clave local.
- Datos iniciales de demostración definidos en JavaScript (`seed()`), con usuarios de prueba `admin/demo123` y `empleado/demo123`.
- La autenticación compara contraseñas almacenadas en el objeto local del navegador; no existe verificación contra servidor.
- El control de prueba de 72 horas se ejecuta en JavaScript y usa `localStorage`; puede manipularse o reiniciarse desde el navegador.
- Generación de rutinas y propuestas nutricionales implementada con lógica/reglas locales; no es un modelo generativo conectado.
- Los módulos y las reglas actuales están mezclados en un único archivo; las operaciones de lectura/escritura dependen de un objeto global `db` y de `save()`.

## Riesgos que impiden comercializar el HTML actual como producto seguro

1. **Sin backend:** los datos solo existen en el navegador que los creó; no hay sincronización ni respaldo central.
2. **Credenciales inseguras:** contraseñas de usuarios y alumnos comparadas en texto plano dentro de almacenamiento accesible desde el cliente.
3. **Licencia no protegida:** el período de prueba se calcula en el navegador, no se valida con una autoridad confiable.
4. **Permisos cliente:** ocultar o mostrar módulos en JavaScript no constituye autorización de servidor.
5. **Integridad de caja y cobros:** reglas de negocio críticas deben validarse en transacciones del servidor, no confiar en el importe o estado enviado por el navegador.
6. **Multiempresa inexistente:** no hay identidad de gimnasio ni aislamiento de datos entre instalaciones.
7. **Auditoría local:** los registros pueden alterarse o borrarse desde el navegador.
8. **Privacidad y continuidad:** no hay política de copias de seguridad, retención, recuperación ni gestión de archivos del lado servidor.
9. **Asistente y generadores:** no deben venderse como IA generativa conectada mientras sigan basados en reglas locales.

## Estrategia de conversión

- Conservar el HTML como referencia funcional y visual, no como arquitectura final.
- Migrar las entidades a PostgreSQL y las reglas críticas al backend.
- Aplicar aislamiento por `gym_id`, autorización por rol y permisos en cada endpoint.
- Sustituir las credenciales locales por contraseñas con hash seguro y sesiones/tokens de corta duración.
- Crear licenciamiento de pago único por instalación, con activación y estado comprobados por servidor. La clave se almacena como hash.
- Migrar módulo por módulo y probar equivalencia funcional antes de retirar cada parte del prototipo.

## Estado de esta entrega

Esta primera entrega es una **base de arquitectura y backend alpha**, no una versión comercial terminada. Incluye esquema relacional inicial, autenticación de servidor, activación inicial de licencia y endpoints CRUD iniciales acotados. Aún falta completar autorización fina por módulo, validaciones de pertenencia de todas las relaciones, operaciones transaccionales de negocio, integración de la interfaz existente, emisión/gestión central de licencias, pruebas automatizadas y despliegue endurecido.
