# Reto de servicios: climatización en una sola sede

Se toma como contraste el expediente público del SAE Málaga
[CONTR_2026_78982, PCAP](https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/444485)
y su [rectificación del PPT de 24/11/2026](https://www.juntadeandalucia.es/haciendayadministracionpublica/apl/pdc_sirec_documentacion/rest/descargar/documento/446159).
La rectificación sustituyó referencias a varios edificios por una única sede.
El PCAP separa el preventivo mensual del correctivo a precios unitarios; aplica
la DA 33.ª a la parte correctiva en ese expediente concreto. No se convierte
esa decisión de un expediente en una regla automática general.

## Prueba reproducible

```bash
npm ci
npx vitest run tests/contrata-reto-servicio-climatizacion.test.ts
```

La variante ficticia está en `tests/contrata-reto-servicio-climatizacion.test.ts`.
Usa una sola sede, doce meses, 14.400 € de preventivo y un máximo correctivo de
4.800 € (100 horas estimadas × 48 €), ambos sin IVA. Se toma 19.200 € de valor
estimado y 23.232 € de PBL con IVA como hipótesis de prueba, sin decisión
administrativa sobre DA 33.ª, modificaciones ni otras condiciones pendientes.
Se crea expediente vacío y se usan las peticiones HTTP del formulario local,
sin tocar Render. No es una prueba con interacción visual completa.

- En la referencia de código anterior, la descripción obtenía un código
  genérico de mantenimiento y candidatos de aviación, informática y
  cementerios; la propuesta de no división hablaba de suministro. Se
  corrigen esas propuestas y se mantiene la validación humana del CPV.
- Se conserva el procedimiento abierto simplificado abreviado propuesto con
  los datos simulados. Al cambiar la sede y confirmar la nueva evidencia,
  cambia la huella del expediente. Las dos modalidades de precio y pago se
  conservan como evidencia independiente de la sede.
- El generador derivado LB96 proyecta la sede validada a PCAP, Memoria y PPT,
  y el acuerdo de pago al PCAP. Esto no transforma ese PCAP en uno oficial;
  esta prueba comprueba la proyección desde la evidencia, no la terna física
  de esta variante.

## Pendiente antes de habilitar exportación

El flujo LB103 sigue bloqueando la terna abreviada autofinanciada de servicios.
Existe un [modelo oficial ODT](https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/10/2026_10_16_pcap_servicios_abierto_simplificado_abreviado_autofinanciada.odt)
(huella observada `46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835`).
Falta mapear sus destinos físicos autorizados y dar cobertura a la Memoria y
al PPT de este perfil. No registrar el ODT como disponible sin ese mapeo.

La prueba final debe comprobar los tres ODT tras cambiar la sede, sin datos ni
referencias a anexos de un expediente anterior. En el Anexo V debe haber campos
distintos para el precio del preventivo y la tarifa del correctivo, sin rellenar
la oferta del licitador. En PCAP y Memoria los importes deben conciliar con la
base, el IVA y el PBL, y el pago debe distinguir conformidad mensual del
preventivo y unidades ejecutadas del correctivo. El PPT debe describir la
prestación y verificación, no incorporar las ofertas económicas. No se ha
generado ni dado por publicable un pliego de servicios en este ensayo.
