# Revisión editorial y siguiente ampliación a servicios por lotes

## Reglas de entrega

- Redacción ordinaria y validada: negro. Títulos y epígrafes en negrita.
- En la copia de trabajo: rojo solo cuando un hecho está sin conocer; azul para propuestas y verificaciones pendientes. El color no valida una decisión ni sustituye el consentimiento nominativo.
- Cuerpo narrativo 10,5 pt justificado; se conserva jerarquía, orientación de tablas y pies, campos de licitadores, identidad visual y enlaces. No se dividen palabras mediante guiones discrecionales.
- La fuente oficial no se modifica. La transformación se aplica al ODT generado, precedida de la comprobación legal y de procedencia. Las huellas de revisión y descarga se calculan sobre la copia transformada.
- Suministros: los datos de unidad promotora y título competencial pendientes se muestran en rojo en la Memoria y se recuperan en D20. No se puede registrar consentimiento final mientras falten, o mientras el inventario de Anexo I tenga incidencias.
- Servicios ASA: todos los paquetes siguen siendo borradores de revisión. Informe de operatividad en manifest.json asociado a huellas de cada documento y decisiones; solo simula funciones identificables y deja las reglas particulares sin interpretar para revisión humana.

## Identidad de financiación europea

Se usan únicamente recursos acreditados del Manual de Identidad Visual de Fondos Europeos Andalucía 2021–2027 (v6.03, noviembre de 2025) o de las fuentes PRTR indicadas en el manifiesto. El identificador se resuelve por denominaciones exactas, no por una coincidencia parcial ni por el objeto. Si no existen recursos específicos acreditados o falta el emblema de la autoridad concreta de la operación PRTR, se conserva el estado pendiente. El organismo debe comprobar la correspondencia con el acto de financiación, incluido el eventual Ministerio/entidad gestora y requisitos adicionales de visibilidad.

Fuente oficial del manual: https://www.juntadeandalucia.es/organismos/economiahaciendayfondoseuropeos/areas/fondos-europeos-andalucia/comunicacion/logos-manuales/periodos-2021-27/logos-21-27.html

## Servicios por lotes: cobertura aún no acreditada físicamente

El recorrido inicial ya registra:
- D107: `lots.lots` (ID, denominación y descripción), `lots.cpvAssignments` (códigos y denominación oficial), `cpvMain`.
- D108: `lots.pblAllocations`, con PBL de cada lote IVA incluido, conciliado con `economic.initialPblVatIncludedCents` global.

Ahora D20 distingue expresamente este supuesto, comprueba los datos anteriores y conserva la división validada. No se habilita el generador sin lotes para un expediente por lotes. La siguiente integración física debe:
1. Extender prestaciones y precios mediante ID de lote, incluir PBL sin IVA, IVA y VE individualizados y sumar globalmente sin duplicar prórrogas, modificaciones u opciones.
2. Modelar condiciones comunes y excepciones por lote, incluidas solvencia/habilitación, criterios/ponderaciones/formulaciones, puntuación, duración, modificaciones, límites de oferta/adjudicación e integradoras con reglas expresas y motivación cuando procedan.
3. Trasladar a PCAP oficial (dos perfiles 16/10/2026, versiones y hashes acreditados) la estructura de Anexo I, ofertas y anexos aplicables por lote; Memoria y PPT deben disponer de tablas por lote y mantener una identificación común.
4. Probar expedientes negativos (CPV ajeno, PBL descuadrado, límites incompatibles, criterios incoherentes, campos sin validar), un caso de criterios comunes y otro con diferencias por lote, en ambas financiaciones. Comprobar la terna por la pantalla normal y los formularios realmente exigibles.

LCSP: artículos 99.3–5 (división, límites y ofertas integradoras), 100–101 (PBL y VE global), 145–149 y 159.6: https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902

El modelo de servicios distintos del ASA, obras y otros contratos permanece separado hasta acreditar el modelo oficial y el itinerario completo. Nunca recomendar cambiar la elección jurídicamente correcta para adaptarse a las limitaciones del aplicativo.
