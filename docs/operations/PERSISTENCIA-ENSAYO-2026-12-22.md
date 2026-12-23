# Persistencia separada de ensayo · 22/12/2026

El disco de Render Free es efímero. El expediente adaptativo (respuestas, catálogo y evidencias validadas D01–D20) se debe guardar fuera del runtime y restaurar con el mismo identificador al arrancar. La descarga de revisión sigue exigiendo las puertas de D20 y los sellos vigentes. No habilita aceptación final ni publicación administrativa.

## Arquitectura

- Variables exclusivas `CONTRATA_IA_REVIEW_CASES_URL` y `CONTRATA_IA_REVIEW_CASES_TOKEN`; nunca usar las variables generales de producción ni el token del almacén de plantillas.
- `scripts/supabase/review-cases-schema.sql`: tres tablas exclusivamente de ensayo, RLS activa y sin permisos de acceso para `anon`/`authenticated`. No se consultan ni modifican las tablas previas del proyecto. El servicio SQL dispone de permisos limitados sobre estas tablas por la lógica de la función.
- `scripts/supabase/review-cases-edge.ts`: desplegar como `contrata-ia-review-cases`, sustituyendo en la copia de despliegue el marcador por el SHA-256 de una credencial aleatoria de 32 bytes. No incorporar la credencial ni su digest al repositorio. Rechaza solicitudes sin token, rutas ajenas, documentos incompletos y alteraciones del SHA. La evidencia económica se guarda en fragmentos y se puede recuperar por expediente e identificador.
- Guardado secuencial por expediente, hidratación paginada y recuperación del catálogo correcto al cambiar de expediente. La ruta de carga de evidencias exige rol operador y expediente existente. El navegador no certifica evidencias recuperadas solamente de copia local.
- Modelos públicos de PCAP de suministro ASA Junta de Andalucía, edición 16/10/2026, incluidos en `knowledge/runtime-templates`. Sus fuentes y huellas están en `JdaSupplyAsaOctober2026Model.ts`; se comprueban bytes y estilo antes de generar. Se elimina en ensayo la dependencia de descargar la Junta en cada generación. Los modelos derivados privados continúan en el almacén de solo lectura.

## Pruebas iniciales

Typecheck, compilación y auditoría de imports correctas; 36 pruebas superadas en 11 suites (2 pruebas físicas dependen de activos privados opcionales y se omiten en la ejecución sin ellos). Prueba real de Supabase con expediente sintético y fichero de 400.000 bytes: dos fragmentos, rechazo de finalización incompleta, recuperación exacta de bytes y SHA-256, rechazo de acceso sin credencial y de ruta ajena, protección de evidencia finalizada. Se comprobó RLS y ausencia de acceso directo público a las tres tablas.

La prueba de aceptación operativa consiste en crear un expediente en la pantalla normal, guardar respuestas, reiniciar exclusivamente el Render de ensayo, reabrir el mismo ID y comprobar la recuperación. No equivale a aprobación humana de pliegos reales. Para volver atrás, retirar las dos variables nuevas y desplegar el commit previo; no eliminar las tablas/evidencias sin autorización.

## Descarga exacta D20

La recuperación del expediente funcionó en Render, pero la descarga volvió a fallar al recalcular el ZIP después de la vista previa. Se incorpora `review-package-schema.sql`: una única copia de revisión vigente por expediente, aislada, identificada por commit y sellos; los bytes se guardan al terminar la vista previa y el servidor vuelve a verificar D01–D19, preflight y SHA antes de devolverlos. No se repite la generación durante la descarga. Si cambian las decisiones, el commit o la huella, es obligatorio reconstruir la vista previa. La pantalla reabre la vista previa persistida solo si los sellos reconstruidos y el commit coinciden.
