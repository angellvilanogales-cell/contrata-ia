# Matriz de preguntas, evidencias y epígrafes (revisión 27/12/2026)

## Ámbito y contrato

La proyección `buildDocumentQuestionMatrix(fields)` consulta, sin modificarlo, el inventario de evidencias del expediente. Se aplica a suministros ASA y al perfil de borrador de servicios ASA sin lotes, tanto con fondos propios como europeos. No declara disponible el modelo físico de un procedimiento no acreditado ni el modelo de servicios con lotes. La identificación del perfil no certifica que las cláusulas estén correctas ni que el expediente sea publicable.

La matriz reúne:

* Campos nucleares de la portada, Anexo I y Anexo V, enlazados a su decisión del recorrido.
* Todos los controles de los manifiestos residuales de suministro y todos los descriptores del Anexo I de servicios, incluidos protección de datos, ENS, decisiones adicionales y la penalidad obligatoria de igualdad/transparencia retributiva.
* Los 19 epígrafes comunes de Memoria y los 12 epígrafes comunes de PPT del canon interno, además de especialidades seleccionadas por familia, financiación y subfamilia. El canon no se hace pasar por un modelo transversal oficial.
* Origen, pregunta en español, fundamento jurídico, razón, estado y dependencias de aplicabilidad. El bloque de edición actual (`block`) puede ser D20 cuando el dato se materializa allí, aunque el bloque de referencia (`sourceBlock`) sea anterior. `evidenceOrigins` identifica el editor de cada ruta concreta. Ejemplo: los costes directos e indirectos de D108 pueden alimentar los datos del borrador de servicios en D20, pero no implican que su revisión final esté ya guardada.

## Estados y reglas

* `VALIDATED`: evidencia aportada y validada expresamente por una persona, con su registro de validación.
* `PENDING`: dato desconocido (`editorialState: MISSING`), propuesta, revisión por realizar o condición previa no decidida (`REVIEW`).
* `NOT_APPLICABLE`: decisión explícita de no aplicación, o exclusión por una condición previamente validada. Una falta de respuesta no equivale a «No».
* `BLOCKED`: contradicción o perfil físico no cubierto. Una nueva fila del manifiesto sin metadatos específicos queda marcada como bloqueo de mapeo, jamás como validada.

`requiresNewAnswer` y `answerPaths` separan los datos que aún se necesitan de los trasladables. Los caminos idénticos no se solicitan dos veces al recorrer la matriz: los siguientes epígrafes indican que se reutiliza el dato. Las deducciones no se promueven a validadas por su mera presencia; las recuperaciones D19/D20 conservan la necesidad de revisar el traslado cuando corresponda. En servicios, el estado del Anexo I se obtiene del validador real del bloque, incluida la detección de respuestas que han perdido vigencia al cambiar su base. Una propuesta libre de penalidad obligatoria (`REVISAR:`) no habilita estado validado.

La interfaz puede filtrar, mostrar la procedencia y abrir el bloque correspondiente. Una fila de Memoria o PPT no constituye un formulario nuevo ni origina por sí sola un nuevo campo persistente. Las preguntas del recorrido siguen siendo la autoridad de edición, no una copia de ellas. El estado agregado es **cobertura de evidencias, no porcentaje de calidad jurídica**. Los estados de borrador, auditoría de tablas y casillas, operatividad de ofertas, control de cierre y validación humana final permanecen independientes.

## Pruebas

`tests/lb121-document-question-matrix.test.ts`: cobertura total de controles de manifiestos; cobertura de epígrafes comunes; condiciones negativas frente a falta de respuesta; revisión de datos derivados; deduplicación de rutas; ausencia de valores sensibles en el JSON; contradicciones y perfiles no disponibles; invalidez sobre bases alteradas; nuevo régimen de penalidades de igualdad, precio unitario vinculante, financiación y campos de calidad por tarea. No se exportan textos de expedientes ni valores de respuestas desde esta proyección.

Esta versión no acredita el conjunto universal de procedimientos. Una ampliación de la cobertura documental a otros procedimientos requiere plantilla y mapeos acreditados, y posteriores pruebas end-to-end.
