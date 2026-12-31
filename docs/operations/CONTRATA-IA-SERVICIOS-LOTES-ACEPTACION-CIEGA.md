# Aceptación documental ciega de servicios ASA por lotes

**Alcance:** siguiente fase experimental, no publica ni adjudica. El ensayo económico Lentisco ya genera fichas separadas, no el PCAP completo. Este protocolo prueba que una regla de adjudicación puede aplicarse usando exclusivamente la documentación exportada y ofertas simuladas, sin consultar las respuestas privadas del recorrido.

## Ubicación comprobada del requisito
El 31-12-2026 se descargaron y verificaron por SHA-256 los modelos oficiales de la Junta de Andalucía de 16-10-2026, [autofinanciado](https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/10/2026_10_16_pcap_servicios_abierto_simplificado_abreviado_autofinanciada.odt) y [fondos europeos](https://www.juntadeandalucia.es/sites/default/files/inline-files/%5Bdate%3Acustom%3AY%5D/%5Bdate%3Acustom%3Am%5D/2026_10_16-pcap_servicios_abierto_simplificado_abreviado_ffee.odt). Huellas: `46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835` y `74ba187922a8fe3c542f72c40819ecfc1bb00834f77ffdace3bfeee5fd02d3a6`.

Los índices de párrafo siguientes son de la enumeración física completa (base cero) de elementos text:p/text:h del content.xml original, incluyendo notas, antes de editar. No representan números de página. Anexo II contiene en ambos modelos la misma Tabla6, con tres columnas (identificación de lote, denominación y orden), una cabecera y **exactamente dos filas vacías**. Para tres o más lotes se debe expandir la tabla conservando su estilo y sin rellenar la preferencia del licitador. Comprobar el nombre y la sección, no una coincidencia textual global.

| Ubicación | Autofinanciado | FFE |
|---|---:|---:|
| Cláusula 9.2.1, declaración de preferencia | 214–215 | 230–231 |
| Anexo II, inicio | 1083 | 1137 |
| Declaración quinta | 1104 | 1158 |
| Tabla6, cabeceras | 1105–1107 | 1159–1161 |
| Tabla6, dos filas originales vacías | 1108–1113 | 1162–1167 |
| Declaración sexta, límite posterior | 1115 | 1169 |
| Anexo V, inicio | 1215 | 1266 |

[Art. 99.4 LCSP](https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902#a99): la limitación se anuncia y consta en el PCAP; las reglas de asignación son objetivas y no discriminatorias. La elección concreta exige validación humana. Una igualdad de puntuación de un mismo licitador en distintos lotes no es el desempate entre licitadores de un mismo lote (art. 147 LCSP). No inferir preferencias a partir del orden de subida, filas, lotes o documentos.

## Prueba de aceptación
1. Preparar expediente simulado de dos lotes mediante la pantalla normal, con límite de presentación de dos y máximo adjudicable de uno. Validar expresamente una regla de prioridad por puntuación, luego por orden de preferencia. Conservar otras reglas legalmente válidas como alternativas; no reconocer esta regla a partir de texto libre ni imponerla por defecto.
2. Materializar la decisión coherentemente: Anexo I §1.A, anuncio, Anexo II (única declaración firmada de preferencias), Anexo V por lote con precio y campos de criterios automáticos de cada lote, Anexo I §7, Memoria con motivación, PPT con alcance y plazos propios. Usar las decisiones previas como fuente; no pedir dos veces la misma evidencia.
3. En Anexo II, dejar claro qué filas corresponden a los lotes ofertados y permitir consignar su rango; distinguir una fila de lote no ofertado de una declaración incompleta. Si corresponde preferencia, verificar la referencia a Anexo II desde los modelos de proposición y la regla de asignación. Si no corresponde, no exigirla ni simular confirmación. Para variantes, integradoras, máximos diferentes o reglas de prioridad distintas, utilizar su propio supuesto validado o conservar bloqueo.
4. Entregar a la persona revisora únicamente los documentos exportados y las ofertas ficticias, **no la respuesta esperada ni datos de entrada internos**. Comparar después sus resultados con `tests/fixtures/service-lot-blind-cap.json`. La prueba separa las dos igualdades distintas; nunca automatizar exclusión ni subsanación, que dependen del caso real y su pliego.
5. Invertir el orden de las filas y de las ofertas: no puede cambiar el resultado. Declaración ausente, repetida, contradictoria o con lote ajeno cuando se necesita: identificar revisión manual, sin elegir arbitrariamente. Si dos empresas empatan dentro del mismo lote, no usar la preferencia entre lotes como desempate.
6. Inyectar un cambio únicamente en el plazo del lote B del PPT (48→72 horas). La auditoría debe identificar lote y epígrafe, bloquear cierre y conservar el plazo de evidencia validado sin autocorregir el documento. Repetir con discrepancia económica de un céntimo originada en cantidad × precio: mantener el importe validado hasta revisar fuente, detectar todas las piezas afectadas y no inventar un precio que cuadre. El dato en la fixture es puramente ficticio.
7. Regenerar ambos ODT de fuente, comprobar la expansión real de Tabla6 con tres lotes y el caso sin preferencia. Probar documento físico, interfaz normal, estado editorial y no publicación. Verificar los resultados con una auditoría independiente que lea los ODT/PDF, no solo el JSON de entrada.

El script `node scripts/check-service-lot-blind-fixture.mjs` comprueba la coherencia de los resultados esperados en un oráculo independiente de **solo dos lotes** y cap uno, incluso reordenando filas. No es una prueba de que el aplicativo aplique la regla, ni un motor jurídico de adjudicación. La cobertura real queda pendiente de la materialización de los epígrafes y de las tres piezas.
