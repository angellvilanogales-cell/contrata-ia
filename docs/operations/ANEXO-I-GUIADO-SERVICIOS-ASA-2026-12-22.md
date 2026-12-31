# Anexo I guiado (piloto servicios ASA, sin lotes, fondos propios)

El Anexo I debe surgir de las decisiones del expediente, no de un formulario final de casillas desconectadas. Se incorpora un panel en el paso de origen (después de validar su decisión principal), ayuda jurídica, opciones explícitas y texto editable cuando procede. El estado se obtiene del servidor; nunca se confirma una opción por defecto. Un cambio relevante en la evidencia invalida la respuesta anterior; no se reutiliza sin confirmar. D20 identifica las preguntas pendientes y devuelve a sus pasos de origen. Se mantiene la descarga de borradores y NO PUBLICABLE; la revisión técnica no es aprobación.

## Cobertura añadida
- Portada: código NUTS contrastado; no inferir por nombre del centro.
- §1: régimen sectorial específico; §2: variación por objetivos (art. 102.6) separada de revisión de precios (art. 103); §3: plazos parciales/preaviso, reutilizando plazo total y prórrogas. Las revisiones afirmativas requieren hechos estructurados del paso 4.5, fórmula y fuentes coherentes; se muestran como borrador sujeto a revisión jurídica/financiera.
- §§4–5: aclaraciones vinculantes, compensación no-adjudicación/desistimiento, bastanteos y art.129.1; se mantiene compensación legal si no se fija cuantía (art.152.2).
- §6: requisitos ENS adicionales solo si aplica; las reservas provienen de Procedimiento y Aptitud.
- §8: otras condiciones, consecuencias explícitas, condiciones de tratamiento aplicables al escenario. No confundir penalidad porcentual con infracción grave.
- §9: medidas de seguridad, consecuencias art.215.3, pagos directos y comprobación, reserva de ejecución; servidor/servicio asociado según datos.
- §§10–13: demora, incumplimientos, abonos preparatorios, programa, confidencialidad, seguro, cesión, propiedad intelectual/industrial y suspensión. Se reutiliza cesión validada; si se excluyó, motivo específico.
- §14: conserva 0 % por estabilidad y modificaciones previstas sin duplicar decisiones.
- §15: si PROCESSOR, preguntas A–E sobre finalidad, responsable, actividades, colectivos, datos, operaciones, sensibles, servidores, subencargo, transferencias, destino, seguridad y riesgos. Reutiliza propuestas de hechos validados en Datos y seguridad; las declaraciones de empresa no se rellenan. No se afirma que la EIPD o el DPD hayan intervenido. Si no hay tratamiento por cuenta, se elimina la plantilla incompatible.
- Borrador editorial: deja explícito qué no procede; no rellena formularios/firma de persona licitadora o adjudicataria ni inventa certificados de crédito.

## Fuentes
- Modelo oficial de servicios ASA autofinanciado 16/10/2026, SHA-256 46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835.
- LCSP consolidada BOE: https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902 (arts. 29, 65, 99–103, 122, 129, 133, 138, 152, 192–194, 198, 201–202, 208, 214–217, 308, DA 4, 25, 48, 51).
- RGPD: https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679 (arts. 9, 10, 28, 32, 35, 44–49); LOPDGDD: https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673 (art.33); ENS: https://www.boe.es/buscar/act.php?id=BOE-A-2022-7191 (arts.2,3,38); Eurostat NUTS: https://ec.europa.eu/eurostat/web/nuts/legislation.
- Perfil acotado: otros tipos de contrato, lotes, procedimientos y modelos requieren comprobar su plantilla y condiciones. El piloto no acredita inscripción, firma ni publicación.

## Pruebas y verificaciones
Los tests de módulo contrastan anclas, respuestas negativas/afirmativas, inconsistencias, tipos de compensación, prórroga, medidas y escenarios de datos. El script `CONTRATA_GUIDED_ANNEX=1` completa las decisiones en sus pasos de origen, prueba la propuesta técnica y el ZIP D20. La auditoría de anclas debe comprobar que no quedan espacios de cumplimentación del órgano activos en el Anexo I resuelto, sin modificar los formularios reservados a terceros.

Comprobación local de la integración: 43 preguntas nuevas condicionadas al supuesto (25 aplicables en la simulación ordinaria de Arrayán). 29 pruebas focalizadas superadas; TypeScript y auditoría de imports. El recorrido guiado completo completó 25 decisiones adicionales en ocho bloques y generó los tres ODT con suplemento de variantes, huellas y revisión técnica. La extracción de texto del Anexo I del caso ordinario (2.845 palabras) no contiene marcadores de blancos, «Sí/No» sin resolver ni «Pendiente de confirmar». Se mantienen pendientes la revisión jurídica/técnica y el contraste de la proposición y texto de variantes en plataforma; no se ha publicado ni firmado.
