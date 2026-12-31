# Reto: servicios abreviados y suministro dividido en lotes

## Casos reales de contraste

- [SAE de Málaga, climatización del CIO Mijas, CONTR_2026_78982](https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/444485).
  Su [rectificación del PPT](https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/446159) corrigió referencias a varios edificios. En la variante ficticia Encinar se prueban un edificio, 12 meses, 14.400 € de preventivo a tanto alzado y 4.800 € de correctivo a 48 €/hora para 100 horas estimadas. Base 19.200 €, PBL 23.232 € y VEC 19.680 € con previsión ficticia de 480 € pendiente de motivación. El cambio de sede a Madroño invalida la huella anterior y sustituye los datos en los tres ODT.
- [Limpieza, CONTR 2026 180379](https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/440898).
  El caso real tiene obligaciones de subrogación. La prueba ficticia Almez no copia personal ni decisiones laborales: genera un borrador de un precio alzado, por 18.000 € de base y 21.780 € de PBL; subrogación y demás decisiones administrativas deben revisarse separadamente. También se ensayan errores de clasificación del servicio en la entrada libre.
- [Papelería de Huelva, CONTR/2026/137523](https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/429265).
  La variante ficticia cambia los tres lotes de referencia a dos lotes de cantidades firmes, por 8.400 € de base y 10.164 € con IVA. Llega a la revisión D20 y comprueba físicamente el Anexo V. Se corrige la nota para distinguir una oferta por lote y el tope de su propio presupuesto.

## Alcance del borrador de servicios

La entrada y el botón normal de generación no se abren para una terna definitiva.
La ruta experimental `POST /api/adaptive/cases/{id}/service-asa-draft` está apagada
por defecto. Para una instalación de ensayos, activar `CONTRATA_IA_SERVICE_ASA_DRAFT=1`,
persistir y validar los datos, incluido `service.priceComponents`, y enviar el
`snapshotSha256` vigente. No acepta valores del caso en la petición de descarga.
No admite lotes ni otros perfiles (procedimiento o financiación).
La memoria y el PPT son borradores editables propios; el PCAP parte del
[modelo oficial de octubre de 2026](https://www.juntadeandalucia.es/temas/contratacion-publica/gestion/comision-consultiva/paginas/pliegos.html)
con huella binaria fijada. No modifica estilos. Los campos mapeados están
limitados a identificación, lugar, objeto y CPV, precio, plazos, órgano, pago
y oferta. Quedan pendientes las restantes opciones, fórmulas, anexos,
justificaciones específicas y la revisión jurídica. Los tres ODT se marcan
como **NO PUBLICABLES**, y no se cambia el consentimiento D20 ni el selector
institucional. El PPT no incluye los precios ni el modelo de oferta.

El modelo original contiene una mención a obras en el Anexo V de servicios.
Se sustituye solo esa fórmula de oferta en el borrador, dejando en blanco
identidad y precios del licitador y distinguiendo tanto alzado y tarifa unitaria.
No se copia un pliego cumplimentado ni se extraen datos personales.

## Reproducción

```bash
node scripts/prepare-reto-assets.mjs /tmp/contrata-supply
curl -fL 'https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/10/2026_10_16_pcap_servicios_abierto_simplificado_abreviado_autofinanciada.odt' -o /tmp/servicios-junta.odt
CONTRATA_SERVICE_ASA_ODT=/tmp/servicios-junta.odt CONTRATA_SERVICE_ASA_OUT=/tmp/ternas-servicios \
  CONTRATA_RETO_ASSETS=/tmp/contrata-supply CONTRATA_RETO_OUT=/tmp/ternas-suministro \
  npm test
```

La terna no se escribe si hay incoherencia entre base, IVA, PBL y componentes
o no coincide la huella del modelo. El último test arranca un servidor local,
crea un expediente por HTTP, valida las evidencias, descarga el borrador y
comprueba que el endpoint de exportación final no lo admite.

### Cambio aislado de sede: comprobación de coherencia en servicios

Reproducción: validar la sede Encinar en el lugar estructurado, en el objeto y en el texto de prescripciones y seguimiento; validar solo el nuevo lugar (Madroño). Antes de la corrección, la huella antigua se rechazaba, pero la huella vigente permitía un ZIP contradictorio. Ahora se conservan los nombres retirados al validar el cambio y el borrador nombra los apartados que aún los contienen. No se sustituye texto validado. Si se recupera una sede, deja de tratarse como retirada. La comprobación compara nombres completos conocidos (no infiere alias o lugares nunca registrados) y no sustituye la revisión material. El servicio sigue siendo borrador experimental; no se habilita generación final ni cambia el despliegue.

### Revisión prioritaria: presupuesto, oferta, modificación, PPT y subrogación

El dato estructurado `service.asaReviewDecisions` es obligatorio en la salida experimental y requiere validación humana. Los hechos proceden del expediente de prueba, no se heredan del contrato publicado. El control impide obtener el ZIP si faltan decisiones estructuradas o no concilian las sumas. No habilita el cierre D20, una pantalla de edición nueva, ni despliegue. El perfil sigue limitado a servicios abiertos simplificados abreviados autofinanciados sin lotes.

- Presupuesto y anualidades: directos + indirectos + otros gastos y margen = base sin IVA; anualidades = PBL con IVA. Se escribe la fuente de precios y el tratamiento laboral declarado, sin certificar suficiencia de la evidencia. La base, la parte de prórrogas y la modificación prevista al alza concilian exactamente con el VEC.
- Oferta: el precio global de comparación suma tantos alzados y cantidades estimadas multiplicadas por la tarifa ofertada; es común a Anexo I y Anexo V. El ejemplo usa puntuación inversa y criterios automáticos declarados; verifica ponderaciones, pero no declara legalmente apropiada la fórmula ni interpreta los parámetros de anormalidad. Se aclara la base del IVA y los límites.
- Mayores necesidades: en el ensayo, solo 10 horas correctivas adicionales, 480 euros sin IVA, no extendidas al preventivo. Contrastar la causa y límites con arts. 101, 204 y DA 33.ª LCSP; el ensayo no sustituye esta revisión. La reducción por estabilidad presupuestaria del modelo oficial sigue siendo un supuesto separado.
- PPT: se exige descripción/inventario de partida y tareas con frecuencia, plazo y evidencia. La lista no sustituye una inspección o estudio técnico real.
- Subrogación: distingue Sí/No motivado; si Sí, exige referencia a la información recibida y filas de condiciones, incluido convenio, categoría, tipo, jornada, antigüedad, vencimiento, salario y base de cotización, y pactos; se materializan solo en el PCAP. Para limpieza se usaron exclusivamente datos ficticios. La comprobación de la obligación y el tratamiento de los datos siguen a cargo del expediente real.

### D20: revisión de borradores desde la pantalla habitual

Con el modo de ensayos de servicios habilitado, /adaptive ofrece «D20 · Revisar borrador de servicios» junto a «Nuevo expediente». El formulario recupera las decisiones ya guardadas, permite completar los datos con apartados y filas (sin escribir JSON), calcula PBL y VEC a partir de las prestaciones y avisa cuando un control impide preparar el borrador. Nunca cambia el tipo, procedimiento o financiación de un expediente incompatible. Esta salida de revisión no marca D01–D19 como completados ni registra el consentimiento final de D20. El resto del recorrido y la salida ordinaria conservan sus propios bloqueos.

En la revisión de servicios, el ZIP descargado y la confirmación técnica nominativa se vinculan a la misma huella y a la versión vigente de los datos. La confirmación exige la descarga por el mismo usuario revisor y la declaración expresa de haber revisado los tres ODT. Cualquier cambio en la evidencia exige una nueva vista previa, descarga y revisión. El control de publicación no se activa. El ensayo de navegador usa un expediente nuevo del Centro técnico Olivo, con cifras inventadas; reproduce una anualidad descuadrada, su corrección, la descarga y confirmación, persistencia al recargar, y la invalidación tras cambiar la ponderación, con una segunda descarga aprobada para revisión técnica.

Para repetirlo localmente, compilar y ejecutar `scripts/test-service-d20-browser.mjs` con `CONTRATA_SERVICE_ASA_ODT` (plantilla oficial contrastada por huella), `playwright-core` y `CONTRATA_CHROMIUM` (ruta a Chromium si difiere de /usr/bin/chromium). Opcionalmente usar `CONTRATA_PLAYWRIGHT_MODULE` para indicar una instalación externa de Playwright y `CONTRATA_SERVICE_D20_OUT` para conservar las pruebas y el ZIP. No requiere Render ni expediente real.

### Ensayo del recorrido guiado completo: Centro Cívico Arrayán

Se partió de «Nuevo expediente» en /adaptive y se confirmaron en Chromium los bloques de necesidad y objeto, presupuesto, procedimiento, capacidad/solvencia, criterios, garantías, condiciones especiales, subcontratación, modificación, revisión de precios, ejecución, PPT y seguridad antes de abrir D20. La copia del recorrido anterior reproducía: división sugerida por cada frase a pesar de describir un solo centro de mantenimiento coordinado; valor estimado de 0 € en subcontratación con 14.400 € ya validados; financiación solicitada por primera vez en D20; pérdida de la fórmula de calidad y de la sede confirmada para la revisión.

Se ajustó la sugerencia de lotes solo para el supuesto explícito preventivo/correctivo en un ámbito único, se conservó el VEC para subcontratación, se movió la elección de financiación de servicios al análisis de procedimiento y se reutilizaron decisiones validadas al abrir revisión desde D20. El ensayo rechaza cambiar de forma indirecta el presupuesto guiado (introduciendo una prestación por 14.399 €), luego corrige a 14.400 € sin IVA / 17.424 € con IVA y registra la revisión técnica del ZIP coincidente. Los datos no pedidos antes (p. ej., partida, alcance técnico detallado y evidencia del criterio) se completan sin inventar decisiones en el generador. El cierre administrativo no se habilita y no hay despliegue.

Regresión reproducible: compilar y ejecutar `scripts/test-service-guided-d20-browser.mjs` con las mismas variables del ensayo de navegador anterior. El caso, sus importes y sus decisiones son simulados.

Durante la repetición del caso a velocidad de navegador se observó otro fallo: el refresco periódico de inicialización podía borrar la metodología de valoración, la cifra y el archivo seleccionado en un formulario económico que ya estaba abierto. El refresco se ignora en ese formulario si corresponde al mismo expediente; la regresión dispara el evento y verifica que se conservan los datos y el justificante.

### Regresión de la fórmula de precio y del abono mixto

El primer ensayo Arrayán utilizó una sola fila a tanto alzado, aunque la descripción inicial aludía a reparaciones por horas. Probó navegación y revisión; no demostró que unos precios mixtos llegaran intactos a los documentos. A partir de esta corrección, el paso 3 confirma si el precio es fijo, unitario o mixto, y D20 conserva la fórmula de precio de ese paso de forma literal, sin reemplazarla por una fórmula proporcional por defecto. El PCAP separa la base para totalizar la oferta y calcular el IVA de la regla de puntuación; el Anexo V remite a la fórmula del Anexo I. El motor bloquea una modalidad distinta o un borrador guardado con una fórmula anterior, aunque los puntos y el PBL coincidan. No interpreta ni certifica la validez jurídica de la fórmula libre; sigue siendo borrador.

El ensayo normal en navegador conserva el caso fijo y añade, con `CONTRATA_GUIDED_MIXED_PRICE=1`, 9.600 € fijos más 100 horas a 48 €, mismo PBL de 17.424 € con IVA. Caso negativo: una única fila fija con la misma suma no genera ZIP. Tras confirmar las dos filas, se revisa el primer ZIP. Se vuelve al paso 3 y se cambia la regla sin mover los 85 puntos del precio: el ZIP anterior queda invalidado, no se puede previsualizar con la regla guardada anterior y los nuevos ODT conservan la fórmula exacta, el preventivo mensual, las horas correctivas y el plazo urgente de cuatro horas del ensayo. La publicación continúa bloqueada.

### Revisión editorial y nuevas simulaciones

- **Archivo Azahar:** limpieza a precio fijo, dos ejercicios y subrogación simulada, sin datos personales. Base de 18.000 €, PBL de 21.780 € (10.890 € por ejercicio). La fila de condiciones laborales solo se materializa en el anexo XIV del PCAP, no en la Memoria ni en el PPT.
- **Centro Lentisco:** inspección de climatización en una campaña única de tres meses. Hasta 40 inspecciones estimadas a 480 €; base de 19.200 €, PBL de 23.232 €. Precio unitario y pago único tras conformidad; el Anexo V deja en blanco el precio que consigna el licitador.
- Se separa el título breve del objeto desarrollado y el municipio de la sede; cuando no se ha confirmado municipio o forma de pago, el PCAP los señala como pendientes. El PPT desarrolla sus propias prescripciones, sin replicar la motivación de la memoria. Frecuencia, plazo y verificación se presentan como apartados de cada tarea. Se conservaron los estilos del modelo oficial en el PCAP; se eliminan campos de lotes incompatibles con la decisión validada de no dividir y se compacta la tabla del Anexo XIV sin omitir sus datos.
- Se volvió a probar Arrayán en Chromium en las modalidades fija y mixta. D20 pide un título breve para un objeto extenso, lleva al campo desde el aviso y conserva el objeto. Un refresco tardío del mismo expediente no borra la elección de financiación en el paso de procedimiento. Se mantiene la invalidación de la revisión cuando cambian datos validados. Regresiones documentales en `tests/contrata-service-asa-draft.test.ts`; los resultados son borradores y siguen sujetos a revisión.

### Cambios del expediente después de revisar D20

La simulación de Arrayán reproduce que el ZIP podía salir con los 15 puntos de calidad condicionados a dos horas, aunque el criterio guiado vigente ya exigía una hora. D20 muestra los criterios automáticos de calidad vigentes y solo permite completar la acreditación; si cambia la regla, solicita acreditación de nuevo. El generador rechaza discrepancias entre la regla vigente y la guardada en D20, aunque no cambien sus puntos, el precio ni el plazo ordinario de cuatro horas del PPT.

El paso de Ejecución conserva la modalidad de pago seleccionada del servicio además de la cláusula validada. D20 recupera ambas; si es pago único, usa exclusivamente esa cláusula y no un calendario anterior guardado por prestación. Si son pagos parciales, conserva la cláusula general y permite detallar el abono de cada prestación. No intenta interpretar prosa libre ni deducir una modalidad no registrada. Los expedientes guiados antiguos sin modalidad guardada deben volver a Ejecución para confirmarla.

El recorrido de navegador prueba ambos cambios, con rechazo del borrador anterior y comprobación del PCAP y de la Memoria regenerados. Se mantiene la revisión técnica del borrador, sin cierre administrativo ni habilitación de publicación.

### Una misma cantidad para puntuar y totalizar la oferta

En Arrayán se reprodujo en navegador un ZIP incoherente: el criterio conservaba 100 horas pero el modelo de oferta usaba 120. Cambiar 100 × 48 € por 120 × 40 € no alteraba los 14.400 € de base; dos ofertas admisibles cambiaban de orden con ese ajuste. Ahora se confirma en Criterios una lista de prestaciones unitarias (nombre, unidad y cantidad) y D20 exige correspondencia con todas ellas. Los expedientes antiguos con precios unitarios deben volver a confirmar esos datos.

En la opción de puntuación proporcional al total, el Anexo I y la Memoria usan el mismo importe de referencia que el Anexo V, construido a partir de las prestaciones y sus cantidades confirmadas. La opción de puntuación separada mantiene la fórmula por componentes; las mismas cantidades se usan para totalizar la oferta, pero no se presentan como regla de puntuación. El motor no interpreta ni certifica fórmulas libres. Se mantiene la revisión de borradores sin publicación.

### Inventario de cierre del PCAP (21 de diciembre)

El [inventario por apartados y anexos](INVENTARIO-PCAP-SERVICIOS-ASA-2026-12-21.tsv) separa las decisiones del órgano, las condicionales, los formularios del licitador y las mejoras de presentación. Cubre la cabecera, los 15 apartados del Anexo I y los anexos II–XIV, para servicios autofinanciados por abierto simplificado abreviado sin lotes. Se contrastó con el modelo oficial y ejemplos publicados de Mijas y Algeciras, sin copiar datos de otros expedientes.

La primera intervención hace explícito en D20 el alcance de la DA 33.ª: no se presupone por usar precios unitarios; las prestaciones incluidas se identifican y una modificación al alza por necesidades no puede apuntar a una partida ajena. El piloto admite una prestación bajo la DA 33.ª y exige su modificación prevista; no genera un borrador incompleto para varias prestaciones bajo ese régimen. El Anexo I §1.C y la Memoria recogen el mismo alcance y §14 concreta, en su caso, la modificación. El formulario admite por separado la penalidad validada por incumplir el deber de información sobre subrogación. Si falta en un caso con subrogación, el borrador señala expresamente el Anexo I §10 como pendiente; no propone ni fija su cuantía automáticamente.

La revisión técnica sigue siendo de borradores. Antes del piloto completo quedan, entre otros, aptitud/habilitación, tramitación, suministro de datos de facturación y el volcado condicionado de protección de datos, además de actualización del índice. No se toca Render ni se habilita publicación.

En el recorrido normal se reprodujo además un refresco tardío que borraba la descripción todavía no analizada. El primer paso preserva el texto cuando sigue siendo el mismo expediente y no ha cambiado su estado inicial; la regresión dispara ese evento antes de analizar y continúa hasta D20.

### Decisiones del recorrido que ya se materializan en el PCAP de servicios

- **Anexo I §5:** tramitación ordinaria o urgente desde la decisión validada en Procedimiento. No se imprimen las dos opciones a la vez. La fecha de resolución urgente, si consta, se registra en Procedimiento; una fecha ausente o inválida deja aviso en el borrador. El tratamiento presupuestario del gasto sigue siendo una decisión separada.
- **Anexo I §6:** el Sí/No de habilitación y el texto revisado se guardan desde Aptitud y se reproducen sin pedirlos de nuevo en D20. No se reutiliza el texto de solvencia para justificar habilitación.
- **Anexo I §9:** las decisiones sobre tareas críticas e información de oferta se trasladan junto con los textos de régimen general, comunicación/autorización y control de pagos. El texto sobre facultad de comprobación no se transforma en un «Sí» injustificado. Servidores, pagos directos, reserva y demás decisiones condicionadas no resueltas se mantienen pendientes en el perfil.
- El borrador lee evidencia validada. Si faltan decisiones estructuradas, D20 muestra el aviso y lleva a la pantalla de origen, conservando el borrador. No transforma un dato ausente en «No». Los expedientes antiguos pueden requerir confirmar en su paso una decisión que no se guardaba de forma estructurada; no se exige transcribirla a D20.

### Auditoría de los huecos del PCAP de Arrayán

Se revisaron el ODT generado y el modelo físico, incluidos los anexos del licitador. La [matriz de 33 puntos](AUDITORIA-HUECOS-PCAP-ARRAYAN-2026-12-21.tsv) documenta cada grupo, su titular y lo que continúa pendiente. Se completan las cabeceras de expediente y título en los formularios; no se rellenan DNI, NIF, precio ni firma del licitador.

En el Anexo I se reutilizan el régimen sin revisión de precios y el plazo de garantía confirmados, y los textos de facturación y conformidad. Los datos DIR3 se confirman en Ejecución: cada par nombre/código facilitado se conserva y los pendientes no heredan la oficina contable del modelo. Los escenarios de Datos y seguridad resuelven qué secciones de encargo proceden y trasladan solo la categoría ENS validada; cuando existe encargo real, el detalle de §15.A–E permanece pendiente. Se distingue de cualquier aprobación administrativa y no se habilita publicación.

D20 nombra los apartados que faltan y enlaza a Revisión de precios, Garantías, Ejecución o Datos y seguridad cuando falta evidencia de esos pasos. La matriz conserva separados los campos todavía sin integración, como mesa, reservas, variantes, reglas de desempate y varias consecuencias contractuales.

### Mesa, reservas, variantes, desempate y consecuencias

- Procedimiento registra mesa, reservas de las DA 4.ª y 48.ª y variantes. D20 distingue ausencia de decisión de «No». Si hay una reserva DA 4.ª, el PCAP identifica el tipo de entidad y la totalidad del contrato y adapta su título. La DA 48.ª mantiene un aviso de elegibilidad; la ruta sin lotes no admite declarar ambas para el contrato entero. Las variantes requieren detalle y se bloquean con precio único; cuando se admiten, quedan pendientes modelo de oferta y anuncio.
- El Anexo I §7.C conserva las preferencias del modelo autonómico. Añade el criterio específico validado o, si se eligió el régimen legal supletorio, indica que se aplica cuando persiste el empate tras las reglas precedentes.
- El Anexo I §8 reutiliza la obligación, su comprobación y su consecuencia desde Condiciones especiales. Escribe por separado las obligaciones esenciales, infracciones graves y penalidades. Una penalidad genérica sigue marcada como pendiente; nunca se rellena con un porcentaje inventado. No se modifican las restantes penalidades del §10.
- Los controles se prueban en el recorrido guiado y con ODT físicos en las variantes afirmativas y negativas. No se habilita cierre definitivo ni publicación.
