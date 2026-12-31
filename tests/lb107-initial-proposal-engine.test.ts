import { describe, expect, it } from "vitest";
import { CPVEntry } from "../src/domain/cpv/CPVEntry";
import { createInitialProposal, loadProjectCpvCatalog } from "../src/application/intake/lb107/InitialProposalEngine";

const cpv = (codigo: string, descripcion: string): CPVEntry => Object.assign(new CPVEntry(), {
  codigo, descripcion, nivel: "DETALLE", activo: true, palabrasClave: [], sinonimos: [],
});

describe("LB107 · bloque inicial propuesto y validado por una persona", () => {
  it("propone suministro, CPV ordenados y motivaciones desde una única descripción", () => {
    const result = createInitialProposal(
      "Necesitamos adquirir artículos y materiales de ferretería para pequeñas reparaciones en edificios públicos.",
      [
        cpv("44316400-2", "Artículos de ferretería"),
        cpv("90911200-8", "Servicios de limpieza de edificios"),
        cpv("44316000-8", "Ferretería"),
      ],
    );
    expect(result.contractType.recommended).toBe("SUPPLY");
    expect(result.objectDraft).toMatch(/^Suministro de /);
    expect(result.needDraft).toContain("La Administración necesita");
    expect(result.cpvCandidates[0]).toMatchObject({ code: "44316400-2", suggestedRole: "PRIMARY" });
    expect(result.legalBasisByDecision.contractType.map(item => item.article)).toEqual(["12", "16", "17"]);
    expect(result.legalBasisByDecision.lots[0]?.relevantOfficialExcerpt).toContain("división en lotes");
    expect(result.humanValidationRequired).toBe(true);
    expect(result.productionReady).toBe(false);
  });

  it("propone servicio cuando predomina una prestación de hacer", () => {
    const result = createInitialProposal(
      "Se necesita un servicio de limpieza, mantenimiento higiénico y control de calidad de varias oficinas.",
      [cpv("90919200-4", "Servicios de limpieza de oficinas")],
    );
    expect(result.contractType.recommended).toBe("SERVICE");
    expect(result.objectDraft).toMatch(/^Servicio de /);
    expect(result.cpvCandidates[0]?.code).toBe("90919200-4");
  });

  it("propone lotes completos y editables cuando identifica prestaciones diferenciadas", () => {
    const result = createInitialProposal(
      "Formación lingüística del personal técnico en inglés, portugués y español como lengua extranjera. Orientación y acompañamiento grupal para personas beneficiarias del proyecto.",
      [cpv("80580000-3", "Provisión de cursos de idiomas")],
    );
    expect(result.lots.recommended).toBe(true);
    expect(result.lots.suggestedDefinitions).toEqual([
      expect.objectContaining({ name: expect.stringContaining("Formación lingüística"), description: expect.stringContaining("inglés") }),
      expect.objectContaining({ name: expect.stringContaining("Orientación y acompañamiento grupal"), description: expect.stringContaining("beneficiarias") }),
    ]);
    expect(result.lots.noDivisionJustificationDraft).toContain("unidad funcional");
    expect(result.lots.noDivisionJustificationDraft).toContain("no procede la división en lotes");
    expect(result.lots.noDivisionJustificationDraft).not.toContain("provisionalmente");
  });

  it("respeta la familia semántica de formación en idiomas y excluye formación sectorial ajena", () => {
    const result = createInitialProposal(
      "Formación lingüística del personal técnico en inglés, portugués y español como lengua extranjera mediante aula virtual.",
      [
        cpv("80580000-3", "Provisión de cursos de idiomas"),
        cpv("80511000-9", "Servicios de formación del personal"),
        cpv("34962230-9", "Formación para el control del tráfico aéreo"),
        cpv("37451730-0", "Material de formación para fútbol"),
        cpv("37452740-0", "Material de formación para tenis"),
      ],
    );
    expect(result.cpvCandidates[0]?.code).toBe("80580000-3");
    expect(result.cpvCandidates[0]?.explanation).toContain("cursos de idiomas");
    expect(result.cpvCandidates[0]?.explanation).toContain("principal");
    expect(result.cpvCandidates.map(item => item.code)).not.toContain("34962230-9");
    expect(result.cpvCandidates.map(item => item.code)).not.toContain("37451730-0");
    expect(result.cpvCandidates.map(item => item.code)).not.toContain("37452740-0");
  });

  it("prioriza orientación profesional y excluye familias ajenas para acompañamiento de empleabilidad", () => {
    const result = createInitialProposal(
      "Orientación y acompañamiento grupal coaching para mejorar la empleabilidad y la movilidad laboral transfronteriza.",
      [
        cpv("79634000-7", "Servicios de orientación profesional"),
        cpv("85312310-5", "Servicios de orientación"),
        cpv("34994100-2", "Alumbrado para orientación e iluminación fluvial"),
        cpv("90731200-2", "Servicios de gestión o control de la contaminación atmosférica transfronteriza"),
      ],
    );
    expect(result.cpvCandidates[0]?.code).toBe("79634000-7");
    expect(result.cpvCandidates[0]?.explanation).toContain("empleabilidad");
    expect(result.cpvCandidates.map(item => item.code)).toEqual(["79634000-7", "85312310-5"]);
  });

  it("clasifica el material publicitario por su familia y no por palabras genéricas", () => {
    const result = createInitialProposal(
      "Suministro de material divulgativo, soportes publicitarios y artículos de merchandising destinados a reforzar la imagen corporativa del consorcio EURES-T AA.",
      [
        cpv("22462000-6", "Material de publicidad"),
        cpv("39294100-0", "Productos de información y promoción"),
        cpv("44212313-6", "Soportes"),
        cpv("39225000-5", "Encendedores, artículos de material combustible, de pirotecnia, cerillas y combustibles líquidos o de gas licuado"),
        cpv("37400000-2", "Artículos y material deportivo"),
        cpv("45216114-6", "Edificios destinados al Parlamento y a reuniones públicas"),
        cpv("79341000-6", "Servicios de publicidad"),
      ],
    );
    expect(result.contractType.recommended).toBe("SUPPLY");
    expect(result.cpvCandidates.map(item => item.code)).toEqual(["22462000-6", "39294100-0"]);
    expect(result.cpvCandidates[0]?.explanation).toContain("material de publicidad");
  });

  it("no propone una familia contractual incompatible aunque comparta vocabulario", () => {
    const result = createInitialProposal(
      "Suministro de equipos de limpieza industrial para edificios públicos.",
      [
        cpv("42995000-7", "Máquinas de limpieza diversas"),
        cpv("90911200-8", "Servicios de limpieza de edificios"),
      ],
    );
    expect(result.contractType.recommended).toBe("SUPPLY");
    expect(result.cpvCandidates.map(item => item.code)).not.toContain("90911200-8");
  });

  it("carga el catálogo completo aportado y no la antigua lista de ejemplos", () => {
    const catalog = loadProjectCpvCatalog();
    expect(catalog.length).toBe(9454);
    expect(catalog.find(item => item.codigo === "44316400-2")?.descripcion).toBe("Artículos de ferretería");
    expect(catalog.find(item => item.codigo === "48761000-0")?.descripcion).toBe("Paquetes de software antivirus");
  });

  it("rechaza descripciones insuficientes en lugar de inventar el expediente", () => {
    expect(() => createInitialProposal("Comprar cosas", [])).toThrow(/más de detalle/);
  });
});

it("no convierte frases sobre medios y duración de una misma sede de mantenimiento en falsos lotes",()=>{
  const text="Servicio de mantenimiento preventivo y correctivo de la climatización del Centro Cívico Arrayán. Un único centro, con seis unidades interiores y dos bombas de calor. Revisiones trimestrales, registro de incidencias y reparación por horas ante avisos. Duración inicial de doce meses.";
  const result=createInitialProposal(text);
  expect(result.lots.recommended).toBe(false);
  expect(result.lots.suggestedDefinitions).toEqual([]);
  expect(result.cpvCandidates[0]?.code).toBe("50730000-1");
});

it("no interpreta un encabezado editorial como una prestación ni lo traslada al objeto",()=>{
 const a=createInitialProposal("ENSAYO FICTICIO. Servicio de mantenimiento preventivo y correctivo de equipos de climatización de la sede de formación Albor, durante doce meses, con revisiones mensuales y atención de averías, según el inventario de equipos.");
 expect(a.sourceDescription).toContain("ENSAYO FICTICIO");
 expect(a.objectDraft).toMatch(/^Servicio de mantenimiento/);
 expect(a.needDraft).not.toMatch(/ensayo ficticio/i);
 expect(a.lots.suggestedDefinitions).toEqual([]);
 const b=createInitialProposal("Objeto del contrato: Formación lingüística del personal técnico en inglés y portugués. Orientación y acompañamiento grupal para personas beneficiarias del proyecto.");
 expect(b.lots.suggestedDefinitions).toHaveLength(2);
 expect(b.lots.suggestedDefinitions[0]?.description).toMatch(/^Formación lingüística/);
});

it("prioriza las sillas ante términos accesorios o negados y no crea lotes por plazos",()=>{
 const a=createInitialProposal("Suministro de 100 sillas de oficina ergonómicas para la sede administrativa ficticia Azalea en Sevilla, incluyendo entrega y puesta a disposición en un único emplazamiento, sin montaje complejo, sin instalación eléctrica ni servicios asociados. Entrega en 2 meses desde formalización.");
 expect(a.contractType.recommended).toBe("SUPPLY");
 expect(a.cpvCandidates[0]?.code).toBe("39112000-0");
 expect(a.cpvCandidates.every(c=>c.code.startsWith("391"))).toBe(true);
 expect(a.lots.suggestedDefinitions).toEqual([]);
 const b=createInitialProposal("Suministro de mobiliario: cien sillas giratorias y asientos individuales para puestos de trabajo de la sede Azalea");
 expect(b.cpvCandidates[0]?.code).toBe("39111100-4");
 expect(b.cpvCandidates.every(c=>c.code.startsWith("391"))).toBe(true);
});
it("respeta el tipo contractual seleccionado al recomputar CPV",()=>{
 const r=createInitialProposal("Servicios asociados de entrega y montaje de sillas de oficina ergonómicas",undefined,"SUPPLY");
 expect(r.cpvCandidates.length).toBeGreaterThan(0);
 expect(r.cpvCandidates.every(c=>c.code.startsWith("391"))).toBe(true);
});
it("no convierte frecuencias ni superficies en lotes de una sola biblioteca",()=>{
 const r=createInitialProposal("Servicio de limpieza periódica de oficinas, zonas comunes y aseos de la Biblioteca Municipal ficticia Acacia en Sevilla. Una sola sede: 320 metros cuadrados de oficinas, 80 de espacios comunes y tres aseos. Limpieza diaria de superficies y aseos en días hábiles, limpieza semanal de cristales interiores, control de consumibles y registro de incidencias. Doce meses con abono mensual a tanto alzado. La unidad promotora no dispone de medios propios suficientes.");
 expect(r.lots.recommended).toBe(false);expect(r.lots.suggestedDefinitions).toEqual([]);expect(r.cpvCandidates[0]?.code).toBe("90911200-8");
});
