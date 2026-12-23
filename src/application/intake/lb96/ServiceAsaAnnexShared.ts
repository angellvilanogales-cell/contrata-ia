import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
export type AnnexBlock = "lb107"|"lb108"|"lb109"|"lb110"|"lb111"|"lb112"|"lb113"|"lb114"|"lb115"|"lb116"|"lb117"|"lb118"|"lb119";
export type AnnexFieldDescriptor = {
  key:string; block:AnnexBlock; title:string; prompt:string; help:string; legal:string;
  options:readonly {value:string;label:string;detailRequired?:boolean;suggestion?:string}[];
  detailPrompt?:string; processorOnly?:boolean; nonProcessorOnly?:boolean; extensionOnly?:boolean; ensOnly?:boolean;
};
export type AnnexValidatedAnswer = {choice:string;detail?:string};
export type AnnexRenderChange = {index:number;through?:number;paragraphs:readonly string[];append?:boolean};
export function annexConfirmed(fields:UniversalEvidenceRecord["fields"],key:string):unknown {
  const x=fields[key];
  return x?.status==="HUMAN_VALIDATED"&&x.humanValidated&&x.humanValidation?.by&&x.humanValidation.at?x.value:undefined;
}
