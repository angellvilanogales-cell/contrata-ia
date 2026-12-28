# Precisión de la navegación de epígrafes (28 de diciembre de 2026)

## Defecto reproducido y reparación

En la versión de ensayo 7aed06c, la fila «Localización» combinaba centros y municipio: aunque el servidor conocía el dato pendiente y su editor (D17 o D20), el cliente mostraba siempre la pregunta compuesta y priorizaba D20. Ahora el mapa utiliza `answerPaths` y `evidenceOrigins`: solicita por separado solo los centros de ejecución o la localidad principal si falta uno; ofrece ambos destinos si faltan los dos; no ofrece completar ninguno si los dos están validados. Con los otros epígrafes sin etiquetas individuales conserva la pregunta de referencia y dirige solo a las fases que contienen evidencias pendientes cuando están identificadas. No se repite el formulario ni se valida automáticamente.

El enlace de centros enfoca el control de D17 cuando está abierto; si la fase está validada, señala su control de revisión sin invalidar las fases posteriores automáticamente. El enlace de localidad enfoca el campo de D20 y, si el recorrido ya permite esa fase, abre su formulario de revisión sin guardar. Las decisiones previas y las puertas de validación/publicación no cambian.

## Verificación

- TypeScript y compilación correctos. 36 pruebas de matriz, interfaz y servidor HTTP superadas.
- `scripts/test-question-location-browser.mjs`: cuatro estados de un servicio ficticio persistido, sin modificar la evidencia durante la consulta; página normal /adaptive y API real, Chromium.
- Recorrido guiado de Arrayán, hasta D20: en D17, el botón de centros lleva el foco al editor real; tras validar centros y el resto de fases, solo aparece el botón de localidad y abre D20 enfocando el municipio. No se generaron ODT en esta prueba específica.
- El nuevo código no se desplegó en Render durante esta comprobación. El ensayo anterior conserva su versión; producción no cambia.

## Caso siguiente: exportación real de servicios por lotes (pendiente)

Simulación propia y sin oferta integradora: lote 1 con 23.750,00 EUR de base y 4.987,50 EUR de IVA, lote 2 con 16.250,00 EUR de base y 3.412,50 EUR de IVA. PBL total 48.400,00 EUR. Una opción de 2.000,00 EUR solo en el lote 1 produce VE agregado 42.000,00 EUR. Distinguir prestaciones, entregables, plazos y criterios automáticos de cada lote; documentar regla objetiva de asignación si una empresa lidera ambos pero solo puede adjudicarse uno. Inyectar una discrepancia de plazo del lote 2 en el PPT y exigir identificación del lote y bloqueo. Comparar ofertas desde los documentos físicos, no solo el reparto económico. Hasta verificar el PCAP oficial, Memoria, PPT y Anexo V por lote, este perfil debe seguir bloqueado para generación física y publicación. IVA mixto e integradoras serán perfiles adicionales, no resultados de esta prueba.
