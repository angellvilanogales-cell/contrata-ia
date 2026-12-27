# Comprobación física de la proposición económica por precios unitarios

**Ensayo, no publicable, sin datos ni decisiones administrativas reales.**

Se separan el precio unitario de referencia del catálogo, el eventual tope
vinculante de cada artículo, el importe económico de comparación de una oferta
y el presupuesto máximo del suministro por necesidades. El órgano debe
confirmar expresamente si los importes unitarios del catálogo constituyen
límites máximos individuales; una estimación no crea por sí sola una causa de
inadmisión. El sistema no da una respuesta por defecto.

En el Anexo I figura la política validada; en el Anexo V se muestran referencia,
cantidad del periodo inicial completo, tope o precio de referencia, precio
unitario ofertado sin IVA e importe ofertado sin IVA. Se identifica el límite
presupuestario total (o por lote cuando corresponda), la regla de suma y la
distinción respecto de cantidades pedidas/recibidas y pagos. La Memoria
justifica la misma comparación y el PPT identifica el alcance temporal de las
cantidades técnicas. Las líneas de la tabla mantienen el encabezado en páginas
sucesivas y no deben partirse; se ha clonado el estilo de entrega de 10,5 pt sin
modificar el modelo original.

## Simulación Alhelí

- 80 cajas a 25 € y 40 bolsas a 10 €. Presupuesto inicial sin IVA: 2.400 €.
- Oferta A: 20 €/8 €, cantidades completas, total 1.920 €, aritmética coherente.
- Oferta B: 23 €/9 €, cantidades reducidas a la mitad, 1.100 € declarado
  frente a 2.200 € de cálculo diagnóstico. Se marca discrepancia; no se
  corrige, ni se reconstruye la proposición en nombre de la empresa.
- Oferta C: 26 €/4 €, total 2.240 €, dentro del presupuesto global. Si se
  confirmó límite individual, el primer precio lo supera. Si se confirmó
  importe de referencia no vinculante, no se etiqueta por ese único motivo.
- La presunción de anormalidad requiere aplicar separadamente los parámetros
  de la licitación y el conjunto de ofertas (art. 149 LCSP); ninguno de estos
  controles constituye por sí solo decisión automática sobre la admisión.

La prueba lee el PCAP ODT generado, extrae el Anexo V y simula la cumplimentación
desde sus datos visibles sin consultar las respuestas de entrada del expediente.
Contrasta además filas económicas y técnicas de la Memoria, del PPT y del Anexo
I. Se verifican las dos decisiones (Sí y No) y la ausencia de elección para
expedientes a precios unitarios. Se generó la terna física en entorno de ensayo
local y se convirtió mediante LibreOffice: PCAP (86 páginas), Memoria (7),
PPT (4); la tabla de la oferta económica cumplimentada, sin identidad ni firma,
se comprobó en la página 74, con texto 10,5 pt y encabezados en negrita.
No se afirma que la contratación esté aprobada ni que el ODT sea publicable.

Prueba: `tests/lb95-blind-unit-offer.test.ts`; los activos originales tienen
la huella SHA-256 registrada. Referente del riesgo práctico, sin replicar
el expediente real: [acta pública de la mesa de 27/10/2026](https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/439333).
