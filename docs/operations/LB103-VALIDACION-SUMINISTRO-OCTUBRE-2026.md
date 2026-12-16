# Validación de la generación de suministro abreviado

## Alcance

Corrección de los fallos de la [prueba de expedientes reales modificados](RETO-CONTRATA-IA-CASOS-REALES-2026-12-16.md), que documenta el estado anterior del piloto. Esta revisión accede al registro simulado de una ficha nueva y al servidor local que expone las mismas rutas documentales que /adaptive. No es una validación de expedientes administrativos reales ni de todos los procedimientos.

## Qué se corrige

- PCAP: portada y títulos de formularios identificados, catálogo de Anexo I con importes individualizados y total conciliado, y Anexo V adaptado al criterio de precio global o de precios unitarios. Se conservan en blanco los campos de identificación, firma y oferta de la parte licitadora. El control de cierre busca referencias en ambos anexos y rechaza residuos de obras en la oferta de suministro.
- Coherencia: una modalidad técnica de cantidades firmes no puede seguir validada para un suministro por necesidades. Si el régimen de pago es ambiguo, se detecta antes de renderizar; una formulación inequívoca de pagos por remesa no exige un prefijo artificial.
- Modelo oficial: el recorrido general selecciona las dos versiones de 16/10/2026 recomendadas por la Junta (autofinanciado y fondos europeos). Los binarios se comprueban con SHA-256 y huella de estilo; si no están persistidos, se consulta exclusivamente el archivo acreditado de la sede oficial. No se usa un modelo anterior como sustitución silenciosa. Los pilotos históricos mantienen sus activos de regresión cuando los necesitan.
- El control de aceptación no puede dar por oficial un PCAP derivado de servicios. Este cambio no amplía la cobertura física a obras, contratos mixtos ni servicios abiertos.

## Casos que completan el recorrido

| Supuesto de suministro abreviado ficticio | Resultado de la prueba |
|---|---|
| 540 envases firmes en dos remesas, autofinanciado | Base 5.760,00 €, IVA 1.209,60 €, PBL 6.969,60 €. Se materializan ambos anexos sin exigir precio ofertado por artículo cuando la oferta es global. |
| 270 envases estimados por necesidades, autofinanciado | PBL 3.484,80 €; VEC 3.168,00 € sin IVA con modificación simulada del 10 %. PCAP, Memoria y PPT coherentes con pedidos sucesivos. |
| 270 envases estimados por necesidades, cofinanciación ficticia | Mismas magnitudes, modelo de fondos europeos distinto y el campo de cofinanciación informado como supuesto. |

En cada variante: preflight, generación de los tres ODT, descarga de revisión, bloqueo antes de la aceptación simulada y verificación del mismo ZIP tras la aceptación. También se vuelven a probar importes, oferta sin rellenar, ausencia de residuos y bloqueos esperados con pago ambiguo o contradicción de modalidad. Se revisó la maquetación de la portada y de los anexos clave en PDF. No implica que los datos inventados sean evidencia administrativa ni que el sistema sustituya la revisión jurídica, presupuestaria o técnica.

## Reproducción

```bash
npm ci
ASSETS="$(mktemp -d)"
OUT="$(mktemp -d)"
node scripts/prepare-reto-assets.mjs "$ASSETS"
CONTRATA_RETO_ASSETS="$ASSETS" CONTRATA_RETO_OUT="$OUT" npm test
```

[Catálogo oficial de modelos de la Junta de Andalucía](https://www.juntadeandalucia.es/temas/contratacion-publica/gestion/comision-consultiva/paginas/pliegos.html) · [LCSP consolidada](https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902).
