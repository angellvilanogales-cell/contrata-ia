# Reto: expedientes reales con hechos modificados

## Alcance

Se usa el código de la rama del piloto que ejecutaba Render, commit
`774132727f8802565912a540fcd5c0891a67480b`. Los expedientes nuevos son
simulaciones. No se alteran los expedientes de referencia; ningún importe,
órgano, código administrativo, validación o documento de la prueba debe
usarse para licitar.

Se comprueban las rutas HTTP de un servidor local del mismo código. Los
casos se introducen como datos ya estructurados con validación simulada;
no se evalúa la conversación inicial desde un texto libre. El servidor de
prueba reemplaza el transporte del almacén, no los ODT: los cuatro activos
de suministro se comprueban byte a byte frente a los SHA-256 del runtime.
El motor protegido de servicios se prueba aparte con sus activos versionados.
Los ZIP no se publican en el repositorio.

## Referencias y cambios

- **Ferretería, CONTR/2026/240267.** El PCAP publicado contempla suministro por
  necesidades. Se ensayan 540 envases firmes y dos remesas; por separado,
  270 envases estimados con modificación simulada del 10 %, pedidos sucesivos
  y dos criterios. La variante sin previsión de modificación es un control
  negativo, no una recomendación jurídica.
- **Licencias de protección, CONTR 2025 466864 (AVRA).** Se ensayan 640
  suscripciones por 12 meses y una base de 83.200 €, preservando como punto
  de partida el procedimiento abierto simplificado ordinario del referente.
- **Limpieza, CONTR/2025/468715 (SAE Huelva).** Se cambian de cuatro a tres
  centros ficticios, plazo a 18 meses con seis de prórroga, inspección
  semanal y PBL de 232.784,64 €. Se prueba con procedimiento abierto en el
  flujo general y después en el motor protegido separado.
- **Limpieza y consumibles, CONTR/2024/636510 (CARL).** Se ensaya un contrato
  mixto de 14 meses y base de 126.000 €, con sede e importes ficticios.

## Resultados observados y límites

| Prueba | Resultado del aplicativo |
|---|---|
| Ferretería, cantidades firmes | Tras normalizar el pago se obtiene PCAP + Memoria + PPT, PBL de 6.969,60 €. El Anexo I deja vacías las filas de artículos; en el Anexo V quedan sin volcar el título y las referencias, y subsisten texto de obras y una frase duplicada. |
| Ferretería por necesidades, subfamilia anterior sin sincronizar | Obtiene la terna, PBL de 3.484,80 € y VEC de 3.168,00 €. El PCAP sí recoge los dos criterios y la modificación. El PPT acepta contradictoriamente la modalidad previa de cantidades determinadas y precio global. |
| Mismo caso, subfamilia técnica sincronizada | El PPT deja de contener esa contradicción. El Anexo V contiene las referencias y deja la oferta en blanco; las filas del Anexo I siguen sin rellenarse. |
| Ferretería por necesidades sin previsión de modificación | La comprobación bloquea antes de generar. Es un resultado esperado del control negativo de la [DA 33.ª LCSP][lcsp]. |
| Licencias, simplificado ordinario | El flujo general no selecciona ninguno de los tres modelos para esta combinación. |
| Limpieza, abierto | El flujo general no selecciona la terna. El motor protegido, que no es el recorrido general ni usa un PCAP oficial, sí genera tres ODT pero la Memoria conserva sedes del original que contradicen la variante. |
| Mixto de limpieza y consumibles | El flujo general rechaza la familia MIXED antes de seleccionar modelos. |

Con texto libre de pagos parciales previamente validado en los dos suministros,
el preflight devuelve listo pero D20 devuelve 409: el renderizador exige una
etiqueta exacta. La misma decisión, con el prefijo reconocido por el formulario,
permite probar el resto. Eso aísla un fallo de coherencia entre comprobación y
renderizado; no demuestra que la pantalla siempre produzca el texto libre.

En los suministros que llegan al final se verifica que falta de consentimiento
bloquea la exportación, que la aceptación simulada permite descargar y que
el ZIP final coincide byte por byte con el revisado. Esa comprobación técnica
no prueba calidad editorial, validez jurídica ni aceptación por persona real.
Los activos oficiales de suministro del runtime ensayado son de diciembre de
2025; el [catálogo de la Junta][junta] publica la versión de octubre de 2026.

## Reproducción

```bash
npm ci
# Sin red: comprueba clasificación, bloqueos y motor protegido.
npx vitest run tests/contrata-reto-expedientes-reales.test.ts

# Matriz física con cuatro activos públicos, fijados por huella:
ASSETS="$(mktemp -d)"
OUT="$(mktemp -d)"
node scripts/prepare-reto-assets.mjs "$ASSETS"
CONTRATA_RETO_ASSETS="$ASSETS" CONTRATA_RETO_OUT="$OUT" \
  npx vitest run tests/contrata-reto-expedientes-reales.test.ts
```

Pasar las pruebas significa reproducir tanto los aciertos como los
hallazgos de la versión auditada. No significa que los casos sean publicables.
Cuando se corrija un defecto, convertir la comprobación correspondiente en
una prueba que exija el comportamiento correcto.

Fuentes de contraste: PCAP publicado y triada de Ferretería; extracción
estructurada del expediente AVRA; compilaciones de PCAP, Memorias y PPT de
la Biblioteca del Asistente de documentación en contratos (casos Huelva y
CARL); legislación consolidada y modelos oficiales de la Junta.

[lcsp]: https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902#da-33
[junta]: https://www.juntadeandalucia.es/temas/contratacion-publica/gestion/comision-consultiva/paginas/pliegos.html
