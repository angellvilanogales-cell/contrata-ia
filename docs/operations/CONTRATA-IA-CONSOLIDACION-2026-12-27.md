# Consolidación documental y del espacio de trabajo · 27/12/2026

**Alcance:** mejora de la rama de ensayo. No se aprueba ningún expediente ni se modifica el modelo oficial de origen. Todos los ejemplos son ficticios, no publicables y no acreditan validez jurídica individual.

## Qué cambia y cómo se controla

| Área | Cambio y evidencia |
|---|---|
| Actualización jurídica | RDL 39/2026, DF 2.ª (arts. 201, 211.1.j y 212.1 LCSP), sobre los cuatro PCAP oficiales de octubre. Actualización versionada sobre la copia transformada, régimen específico de penalidades proporcionadas y control de ejecución, sin porcentajes preestablecidos. Una respuesta genérica negativa no sustituye la obligación. Las alternativas sin validar conservan pendiente y bloquean el cierre; la resolución nunca es automática. |
| Preguntas y epígrafes | Matriz read-only de PCAP, Memoria y PPT basada en manifest y descriptores reales; cada fila expone pregunta, razón, fundamento, procedencia, dependencias, estado y si requiere nueva respuesta. Las respuestas ya acreditadas se reutilizan; un estado de evidencia no es una decisión de aprobación. |
| Interfaz | Fases a la izquierda; trabajo central; mapa documental y, cuando existe, metadatos de la terna comprobada a la derecha. Filtros por documento/estado, navegación al paso de origen y diseño adaptable. Rojo: falta respuesta; azul: revisión/traslado; negro: evidencia validada; gris: no aplicable. La matriz **no es** una previsualización ODT ni una certificación. |
| Memoria / PPT | Datos económicos, anualidades, tareas, plazos, evidencias y recepción en tablas editables y texto específico. La financiación validada se mantiene con programa, régimen, referencia y porcentaje; el PPT vincula comprobaciones por prestación o artículo sin inventar hechos. |
| Lotes | Conciliación de CPV/descriptores, base, IVA, PBL y valor estimado agregado (incluidas opciones, prórrogas y modificaciones) con cada lote. El criterio ASA de servicios usa el VE global sin IVA estrictamente inferior a 60.000 €. Reparto proporcional solo como propuesta a solicitud de la persona, o desglose específico acreditado. |
| Fondos europeos | No se elige una identidad de Andalucía al leer únicamente “FSE+” o “FEDER”. El programa exacto, modo de gestión y referencia acreditada determinan la selección gráfica; EaSI/directa y datos ambiguos permanecen pendientes sin insertar emblemas por analogía. |
| Anexo V | Formulario diferenciando cantidades de todo el periodo inicial, precio unitario máximo vinculante o referencia, precio ofertado, total de línea y presupuesto global. Revisor independiente con el pliego exportado; no autocorrige ni excluye ofertas. |
| D20 | La recuperación del desglose de Presupuesto acepta la denominación real “Beneficio industrial” (y “Otros gastos” cuando consta); tras corrección del presupuesto, rechaza una versión obsoleta de distribución aun cuando el PBL permanezca igual. |

## Verificaciones con supuestos ficticios

- Local, desde la pantalla normal: un servicio de climatización con recorrido completo de necesidad/CPV, presupuesto, procedimiento, aptitud, adjudicación y ejecución hasta D20; se detectó y corrigió la pérdida de un componente presupuestario. Se rechazó el intento de cambiar un euro del presupuesto ya validado. La revisión de D20 local descargó los tres ODT, con SHA-256 reproducible.
- Suministro por necesidades: cesta de 80 y 40 unidades, máximos de 25 y 10 euros y techo neto de 2.400 euros. Oferta válida: 1.920 euros. Oferta calculada con mitad de cantidades: 1.100 euros declarados (2.200 euros sería la comparación diagnóstica, **no** corrección autorizada). Oferta de 26 y 4 euros: 2.240 euros globales, pero infracción del máximo individual si se ha fijado como vinculante.
- Financiación: control positivo programa regional explícito; control de EaSI directa sin emblema regional y con asunto pendiente. Modelo PRTR conserva validación de autoridad de operación.
- Lotes de servicio: prueba negativa de descriptores CPV duplicados, descuadre de un céntimo, VE de 59.999,99 y 60.000 euros incluidas opciones. D20 identifica perfil no soportado sin perder la elección validada.
- Controles negativos del documento: alteración de una cantidad de la oferta o del importe de una tabla de Memoria se detecta por la auditoría física; estado jurídico incompleto impide consentir la descarga definitiva.

## Criterio de aceptación

La calidad debe medirse con casos de prueba originales ciegos, coherencia física de las tres piezas, preguntas trazables, revisión humana y actualización normativa. Los recuentos de pruebas automatizadas no son un porcentaje de calidad jurídica. Se mantiene la barrera de cierre: generación de borrador, evidencia comprobada y aceptación administrativa son tres cosas diferentes.

## Límites deliberados

Los servicios con varios lotes tienen ya datos y conciliación pero **no** una terna física acreditada; faltan condiciones y criterios por lote, reglas de adjudicación e integradoras, anexos y formularios oficiales. La generación física de servicios en procedimientos distintos del abreviado, obras y otros tipos necesita su itinerario y modelos propios. No se recomienda alterar el procedimiento correcto para acomodarlo al aplicativo. Las fórmulas particulares no comprobables automáticamente permanecen para revisión; la aplicación de una penalidad, la conformidad, la adjudicación y las decisiones definitivas son humanas.

Documentos técnicos complementarios: [actualización jurídica](CONTRATA-IA-ACTUALIZACION-LEGAL-RDL39-2026.md), [matriz](CONTRATA-IA-MATRIZ-PREGUNTAS-EPIGRAFES-2026-12-27.md), [lotes y financiación](CONTRATA-IA-CONTROL-LOTES-Y-FINANCIACION-2026-12-27.md), [prueba de oferta ciega](CONTRATA-IA-ANEXO-V-OFERTA-CIEGA-2026-12-27.md).

## Resultado de la regresión integrada local

- Suite de regresión: **1.680 pruebas superadas y 5 omitidas**, 380 archivos de prueba, sin fallos, con las seis fuentes verificadas y plazo de pruebas físicas ampliado a 60 segundos. La primera pasada concurrente señaló discrepancias del contrastador de tablas y de una matriz aún en edición; se corrigieron y se repitió la suite.
- Compilación, comprobación TypeScript y auditoría de imports relativas sin errores. Tras el último ajuste de interfaz, se repitieron 38 pruebas focalizadas (todas superadas).
- Dos recorridos completos en Chromium local: servicio a D20 y reapertura de un suministro previamente incompleto por transparencia retributiva. En éste se mantuvieron las decisiones anteriores, cambió la huella al confirmarse la corrección y se verificó la descarga de la nueva terna, sin consentimiento definitivo.
- Caso guiado de climatización: las preguntas adicionales del Anexo I quedaron resueltas; la simulación anterior al control retributivo independiente tenía cero discrepancias operativas, con las cinco reglas restantes sujetas a revisión humana.

El resultado describe el estado técnico de ensayo, no una aprobación institucional ni una garantía universal de calidad.
