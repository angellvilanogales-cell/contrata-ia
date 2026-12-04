import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { SUPPLY_CATALOGUE_SCRIPT } from "../src/interfaces/lb7/SupplyCatalogueScript";

describe("LB-7 supply catalogue branch", () => {
  it("serves JavaScript that the browser can parse", () => {
    expect(() => new Function(SUPPLY_CATALOGUE_SCRIPT)).not.toThrow();
  });

  it("offers an Excel-compatible template and supply catalogue import", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Descargar plantilla para Excel");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Importar relación cumplimentada");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Referencia;Denominación breve;Descripción técnica mínima;Unidad de medida;Cantidad;Precio unitario sin IVA;Tipo de IVA (%)");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Fuente del precio;Fecha de la fuente;Observaciones");
  });

  it("checks basic catalogue coherence and keeps automatic categories advisory", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("cantidad estimada no válida");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("precio unitario no válido");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("referencia duplicada");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("La propuesta automática solo sirve como ayuda inicial");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Tornillería y elementos de fijación");
  });

  it("accepts ODS without reading its binary ZIP bytes as CSV text", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain(".xlsx,.csv,.ods");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("odsContentXml");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("DecompressionStream");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Precio unitario");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Formato leído");
  });

  it("accepts native XLSX and reads the first worksheet by column names", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("parseXlsx");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("xl/worksheets/sheet1.xml");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("xl/sharedStrings.xml");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain('fromMatrix(xlsxMatrix(sheet,shared),"XLSX")');
  });

  it("reads prices from the named worksheet by article reference", () => {
    const script = SUPPLY_CATALOGUE_SCRIPT.replace("var storageKey=", "globalThis.priceReferences=xlsxPriceReferences;var storageKey=");
    const context: any = {document: {getElementById: () => ({addEventListener: () => {}}), addEventListener: () => {}}};
    vm.runInNewContext(script.slice(0, script.indexOf("var observer=new MutationObserver")) + "})();", context);
    const cell = (column: string, row: number, value: string) => `<c r="${column}${row}" t="inlineStr"><is><t>${value}</t></is></c>`;
    const sheet = ["Referencia", "Precio histórico 2022–2024", "Referencia de mercado 2026 aportada", "Precio propuesto sin IVA"]
      .map((value, i) => cell("ABCD"[i]!, 1, value)).join("");
    const row = ["ART-011", "Sin comparable", "2–3 €/pack", "2,50"]
      .map((value, i) => cell("ABCD"[i]!, 2, value)).join("");
    const refs = context.priceReferences({
      "xl/workbook.xml": '<x:sheet name="Referencias de precio" r:id="rId3"/>',
      "xl/_rels/workbook.xml.rels": '<Relationship Id="rId3" Target="/xl/worksheets/sheet3.xml"/>',
      "xl/worksheets/sheet3.xml": `<row>${sheet}</row><row>${row}</row>`,
    }, []);
    expect(refs[0]).toMatchObject({reference:"ART-011", historicalPriceReference:"Sin comparable", priceSource:"2–3 €/pack"});
    expect(refs[0]).not.toHaveProperty("unitPriceCents");
  });

  it("separates contractual catalogue data from price evidence", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Dos clases de información separadas");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("nunca se copiarán dentro de las celdas del Anexo I");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("function columnMap");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("la denominación es demasiado extensa");
  });

  it("records the imported file identity for D20 traceability", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("sourceFileName");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("sourceSha256");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain('crypto.subtle.digest("SHA-256"');
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("persistCatalogueEvidence");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain('fieldPath:"economic.unitPrices"');
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("requiere revisión y validación humana");
  });

  it("groups articles and subtotals by lot", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Cada lote se muestra y calcula de forma independiente");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Lote 1 — lote único");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Importe estimado total");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("function groupItems");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("function lotTable");
  });

  it("blocks continuation until catalogue and declared budget are reconciled", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Debe conciliarse el presupuesto antes de continuar");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Usar importe de la tabla");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Mantener presupuesto declarado");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("supplyBudgetDifferenceJustified");
  });

  it("opens the award-criteria branch after economic reconciliation", () => {
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("1. Criterios de adjudicación");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("supplyCriteriaMode");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Solo precio");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Varios criterios objetivos cuantificables mediante fórmula");
    expect(SUPPLY_CATALOGUE_SCRIPT).toContain("Rama de suministro avanzada");
  });
});
