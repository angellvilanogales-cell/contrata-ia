# Cobertura verificable del generador de Contrata-IA

Estado de partida auditado: 2026-12-16, versión activa `7741327`. Render ejecuta
`agent/lb91-universalizacion-operativa` y despliega los commits de esa rama.
Un borrador de cambio no modifica esa instancia ni expedientes guardados.

## Resultado de este cambio

- Una nueva tramitación no presupone límite, presupuesto de ejemplo, justificación
  ni respuesta sobre cantidades. La migración local elimina solo la precarga
  intacta y conserva los datos y validaciones que la persona registró.
- En la decisión de procedimiento se informa de la cobertura para cada fuente
  de financiación, usando el mismo selector de la comprobación documental. No
  altera ni restringe el procedimiento jurídico que pueda elegir la persona.
- El ZIP de servicios conserva las huellas si no cambian los datos, el modelo ni
  los documentos. Un PCAP derivado se puede descargar para revisión y no se puede
  aceptar como oficial. Los controles de aceptación y de huellas se mantienen.

## Qué puede materializar hoy el recorrido

| Combinación del procedimiento guiado | Cobertura verificada en el código |
|---|---|
| Suministro abierto simplificado abreviado, autofinanciado o fondos europeos | Existe selección de la terna. Revalidar y sustituir el PCAP oficial catalogado de 17/12/2025 antes de dar por cubierta la versión recomendada de 16/10/2026. |
| Otros procedimientos de suministro | Fuera de la generación integrada de esta ruta. |
| Servicios abierto simplificado ordinario y fondos europeos | Terna derivada de borrador, sin autorización para presentar el PCAP como oficial. |
| Servicios abierto simplificado ordinario y autofinanciado | Memoria y PPT seleccionables; falta el PCAP homologado en esta selección. |
| Obras, concesiones y mixtos | Hay módulos y pruebas de perfiles separados. No equivalen a generación integrada en /adaptive. |
| Contrato menor u otra ruta especial | Determinar la documentación que proceda según el caso. No trasplantar el PCAP ordinario ni forzar una variante por disponibilidad técnica. |

## Criterios para incorporar un perfil nuevo

1. **Calificación jurídica primero.** Identificar tipo, procedimiento, financiación,
   órgano, modalidad y circunstancias. Si se trata de un supuesto especial o de
   una tramitación para la que no procede el PCAP ordinario, indicar su ruta en
   vez de forzar el generador. La [LCSP consolidada][lcsp] y la norma sectorial
   vigente priman sobre ejemplos y guías.
2. **Plantilla física verificada.** Registrar un modelo recomendado aplicable
   cuando exista, con URL, fecha, huella y edición. Comparar portada, anexos,
   notas, casillas, tabla de oferta y clausulado frente al original. Si no
   existe un modelo general, un modelo específico exige validación jurídica
   expresa y no debe etiquetarse como oficial por semejanza. La variante de
   16/10/2026 no se activa cambiando únicamente el nombre del archivo.
3. **Datos únicos y pautas de redacción.** Reutilizar de los expedientes reales
   los patrones de motivación, estructura de tablas y comprobación técnica,
   nunca cifras, condiciones, firmas ni decisiones del expediente anterior.
   En suministro, cruzar Anexo I, catálogo técnico y oferta; en servicios,
   verificar insuficiencia de medios cuando proceda y prestaciones y control.
   En obras, distinguir la documentación técnica del proyecto y las
   prescripciones contractuales. En concesiones, verificar subtipo, riesgo
   operativo y viabilidad; en mixtos, clasificar prestaciones y régimen.
4. **Prueba antes de activar.** Abrir y verificar los documentos editables
   con un expediente nuevo del mismo perfil, con la salida real publicada
   reservada hasta la comparación. Comprobar cambios, salidas parciales,
   integridad, aceptación nominativa y ZIP exacto en /adaptive. Un caso
   sintético o un módulo aislado no acreditan el perfil.
5. **Promoción controlada.** Incorporar primero suministro abreviado con
   modelos actualizados (cantidades firmes y DA 33.ª como casos distintos);
   después los servicios prioritarios, los demás procedimientos y las
   familias especiales. Publicar la cobertura efectiva y mantener visible
   cualquier documento o validación que todavía falte.

Fuentes: [modelos recomendados de la Junta de Andalucía][junta], [LCSP][lcsp].
La validación de fuentes, modelo y redacción debe repetirse al avanzar de perfil.

[junta]: https://www.juntadeandalucia.es/temas/contratacion-publica/gestion/comision-consultiva/paginas/pliegos.html
[lcsp]: https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902
