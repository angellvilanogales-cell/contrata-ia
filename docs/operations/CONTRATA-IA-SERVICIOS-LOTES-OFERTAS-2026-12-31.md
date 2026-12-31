# Servicios ASA por lotes — fichas económicas intermedias (31-12-2026)

## Modelos y encaje
- Modelo oficial de servicios ASA autofinanciado (16-10-2026): SHA-256 `46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835`.
- Modelo oficial de servicios ASA fondos europeos (16-10-2026): SHA-256 `74ba187922a8fe3c542f72c40819ecfc1bb00834f77ffdace3bfeee5fd02d3a6`.
- Ambos descargados de la [página oficial de modelos de la Junta](https://www.juntadeandalucia.es/temas/contratacion-publica/gestion/comision-consultiva/paginas/pliegos.html) y comprobados contra las huellas ya acreditadas. El Anexo I, 1.A distingue lotes, límites de presentación/adjudicación, regla objetiva y ofertas integradoras. La nota del modelo de Anexo V prevé una proposición separada por lote. En el modelo autofinanciado, su inicio físico corresponde al párrafo 1215; en FFE, al 1266; no se reutilizan automáticamente las anclas de lote único.
- [LCSP consolidada](https://www.boe.es/eli/es/l/2017/11/08/9/con), arts. 99.3–5, 101, 145–149 y 159.6. Límites justificados, reglas objetivas y cálculo del valor estimado agregado; no se aplica el umbral a cada lote por separado.

## Cobertura
D20 recupera los lotes, CPV, importe neto, IVA, PBL y componentes del VE validados en D107/D108; no modifica ni sustituye estos datos. Registra por lote sus componentes fijos/unitarios y condiciones de pago; comprueba exactamente cada base inicial; solicita límites y regla de adjudicación si se necesita; las decisiones previas ya validadas se muestran sin volver a pedirlas. Guarda respuestas con la revisión de sus dependencias; los cambios relevantes invalidan la ficha sin borrar lo contestado. Los cambios ajenos al contexto no la invalidan. El servidor exige validación humana y el rol revisor. La descarga es ODT intermedio, individualiza cada lote y usa formato 10,5, texto justificado y no separación de palabras. Los campos para que licite la empresa son intencionadamente editables y no equivalen a huecos sin resolver de la Administración.

Si se admiten ofertas integradoras se conserva el sí, pero no se presenta fraudulentamente una ficha separada como solución. No se convierte el expediente a lote único. El paquete PCAP+Memoria+PPT y el consentimiento de publicación permanecen bloqueados para este perfil hasta materializar y auditar los criterios de adjudicación y demás condiciones específicas, las preferencias del Anexo II, las reservas por lote, los anexos y la correspondencia física en ambos modelos oficiales. La ficha no es el Anexo V oficial ni un pliego publicable.

## Simulación Lentisco (datos ficticios)
- Lote A, climatización: neto 23.750,00 €, IVA 4.987,50 €, PBL 28.737,50 €, opción 2.000 €, VE 25.750,00 €. Preventivo fijo 18.750 € y correctivo 100 horas × 50 €/h.
- Lote B, limpieza: neto 16.250,00 €, IVA 3.412,50 €, PBL 19.662,50 €, VE 16.250,00 €. Precio fijo.
- Agregado: PBL 48.400,00 €, VE 42.000,00 €. Máximo dos ofertas por lotes, una adjudicación, regla objetiva motivada; no integradoras.
- Ensayos: desajuste de un céntimo en B; oferta correcta A por 22.500 €; total erróneo de media cantidad de horas; tarifa 50,01 €/h aun con total inferior al máximo; uso de una prestación de A en B; cambio posterior del plazo; negativa a generar la terna antes de la cobertura física. Prueba de la interfaz normal mediante Chromium y descarga ODT.

Segundo supuesto, tres lotes de formación y logística (simulación de importes sin pronunciamiento tributario): PBL 62.200 €, VE 59.999,99 €; dos lotes con idéntico CPV válido, reparto de IVA diferente y opción únicamente en el tercero. Con un céntimo adicional de opción el VE llega a 60.000 € y se bloquea el procedimiento abreviado.
