import { describe, expect, it } from "vitest";
import type { EvidenceField } from "../src/domain/expediente/EvidenceField";
import { narrativeUsesRetiredExecutionLocation, withExecutionLocationHistory } from "../src/application/intake/lb52/ExecutionLocationHistory";

const field=(value:string[],validated=true):EvidenceField<unknown>=>({
  key:"technical.executionLocations",value,humanValidated:validated,humanValidationRequired:true,
  status:validated?"HUMAN_VALIDATED":"SOURCE_DECLARED",sources:[],
});

describe("historial de sedes de ejecución",()=>{
  it("solo retira una sede al validar, sin perder cambios anteriores ni retirar la sede recuperada",()=>{
    const existing=field(["Sede Encinar","Sede Almez"]); // expediente anterior al historial
    const proposal=withExecutionLocationHistory(field(["Sede Madroño","Sede Almez"],false),existing);
    expect(proposal.executionLocationHistory).toEqual({lastValidated:existing.value,retired:[]});
    const relocated=withExecutionLocationHistory(field(["Sede Madroño","Sede Almez"]),proposal);
    expect(relocated.executionLocationHistory?.retired).toEqual(["Sede Encinar"]);
    const repeated=withExecutionLocationHistory(field(["sede ALMEZ","sede Madroño"]),relocated);
    expect(repeated.executionLocationHistory?.retired).toEqual(["Sede Encinar"]);
    const restored=withExecutionLocationHistory(field(["Sede Encinar","Sede Almez"]),repeated);
    expect(restored.executionLocationHistory?.retired).toEqual(["sede Madroño"]);
  });
  it("encuentra referencias al nombre completo con variaciones, pero no dentro de una sede vigente",()=>{
    const current=["Sede Encinar Norte","Sede Almez"];
    const retired=["Sede Encinar"];
    expect(narrativeUsesRetiredExecutionLocation("Zona: SÉDE  ENCINAR, planta baja.",current,retired)).toBe(true);
    expect(narrativeUsesRetiredExecutionLocation("Zona: Sede Encinar Norte; Sede Almez.",current,retired)).toBe(false);
    expect(narrativeUsesRetiredExecutionLocation("Zona: Sede Encinares.",current,retired)).toBe(false);
    expect(narrativeUsesRetiredExecutionLocation("Sede Encinar Norte y después Sede Encinar.",current,retired)).toBe(true);
  });
});
