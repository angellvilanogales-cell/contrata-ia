# Redacción sustantiva de los borradores de servicios ASA

## Diagnóstico del caso Albor (Render 0501a59)
- El ZIP real descargado el 22/12 contiene un PCAP de ~34.960 palabras (principalmente cláusulas del modelo oficial), una Memoria de 750 y un PPT de 156 palabras, extraídos con pandoc. Contar palabras no mide por sí solo la calidad: el problema es que el PPT era una lista de campos y la Memoria no razonaba las decisiones.
- Conservar la plantilla PCAP oficial. Desarrollar las decisiones particulares en el Anexo I, sin rellenar formularios del licitador.
- El PPT debe distinguir alcance e inventario, actuaciones, método, medios cuando procedan, frecuencia/activación, plazo, evidencias, aceptación y seguimiento. Separar prestaciones programadas y bajo aviso si esa distinción consta en el expediente.
- La Memoria debe justificar necesidad e insuficiencia, objeto, lotes, presupuesto/valor estimado, procedimiento, criterios y condiciones de ejecución, no sustituir la evidencia ni tratar estimaciones como precios acreditados.
- D20 admite tres campos adicionales por tarea: método, medios y criterio de conformidad, opcionales para seguir generando borradores; si faltan, se marcan explícitamente en PPT y lista de pendientes. La propuesta editable se construye a partir del alcance y evidencia de la fila. No se insertan datos sectoriales de un expediente previo de forma automática. Los datos dudosos siguen sujetos a revisión.
- La coletilla de unidades estimadas se aplica solo al precio unitario o mixto; una condición especial y su evidencia conservan su correspondencia; 0 % por estabilidad no equivale por sí solo a confirmar ausencia de modificaciones previstas.
- La Memoria y el PPT no son nuevos modelos oficiales, y el control no habilita publicación.

## Referencias oficiales contrastadas (22/12/2026)
- PCAP Mijas, mantenimiento: https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/444485 (lotes, criterios, penalidades).
- PPT Mijas: https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/444484 (preventivo/correctivo, comprobación e informes).
- Memoria Algeciras, limpieza: https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/440903 (insuficiencia, procedimiento, costes).
- PPT Algeciras: https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/440897 (zona, método, frecuencia, comprobación).
- LCSP consolidada: https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902 — arts. 28, 99.3, 100–102, 116.4, 124–126, 130, 145, 149, 159.6, 202, 203–207.
- No se importan horas, importes, perfiles, penalidades, personas, equipos ni obligaciones de los ejemplos oficiales. Los ensayos se nutren de datos ficticios específicos y el generador los conserva separados.

## Comprobación reproducible
Con el ODT oficial acreditado (SHA-256 46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835), las pruebas físicas de Encinar (climatización) y Almez (limpieza) conservan cifras y separación documental. La comparación con la versión anterior del mismo caso se realizó con pandoc: Encinar PPT 222→708 palabras y Memoria 968→1649; Almez PPT 166→554 y Memoria 805→1436. Los datos técnicos adicionales son hipótesis sintéticas expresamente suministradas a las pruebas, no inferencias del generador. El aumento de palabras es orientativo: se comprueban alcance, método, evidencias, aceptación, coherencia, no contaminación entre sectores y señalización de campos ausentes. No sustituye una revisión de suficiencia técnica para un contrato real.
