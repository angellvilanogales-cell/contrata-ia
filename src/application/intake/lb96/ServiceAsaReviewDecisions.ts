import type { ServicePriceComponent } from "./ServiceAsaDraftEconomics";

type Dict=Record<string,unknown>;
const obj=(x:unknown,name:string):Dict=>{
  if(!x||typeof x!=="object"||Array.isArray(x))throw new Error("Complete "+name+".");
  return x as Dict;
};
const txt=(x:unknown,name:string)=>{
  if(typeof x!=="string"||!x.trim()||x.length>1800||/^[_ .-]+$/u.test(x))throw new Error("Complete "+name+".");
  return x.trim();
};
const optionalText=(x:unknown,name:string)=>x===undefined||x===""?"":txt(x,name);
const num=(x:unknown,name:string,min=0,max=100_000_000_00)=>{
  if(typeof x!=="number"||!Number.isSafeInteger(x)||x<min||x>max)throw new Error("Importe o número no válido: "+name+".");
  return x;
};
const bool=(x:unknown,name:string)=>{
  if(typeof x!=="boolean")throw new Error("Confirme Sí/No: "+name+".");
  return x;
};
function array<T>(x:unknown,name:string,min:number,max:number,project:(v:unknown)=>T):T[] {
  if(!Array.isArray(x)||x.length<min||x.length>max)throw new Error("Complete "+name+".");
  return x.map(project);
}
const unique=(xs:readonly string[])=>new Set(xs.map(x=>x.toLocaleLowerCase("es-ES"))).size===xs.length;

export function parseServiceAsaReview(value:unknown){
  const r=obj(value,"las decisiones del borrador de servicios");
  const b=obj(r.budget,"el desglose presupuestario");
  const direct=num(b.directCents,"costes directos",1), indirect=num(b.indirectCents,"costes indirectos"), other=num(b.otherCents,"otros gastos y margen");
  const annualities=array(b.annualities,"las anualidades",1,12,x=>{
    const a=obj(x,"una anualidad");
    return {year:num(a.year,"ejercicio",2020,2100),gross:num(a.grossCents,"importe anual con IVA",1),budgetCode:txt(a.budgetCode,"aplicación presupuestaria")};
  });
  if(!unique(annualities.map(a=>String(a.year))))throw new Error("No repita ejercicios en el reparto de anualidades.");
  if(b.processing!=="Ordinaria"&&b.processing!=="Anticipada")throw new Error("Indique si la tramitación del gasto es ordinaria o anticipada.");
  const award=obj(r.award,"los criterios de adjudicación");
  const pricePoints=num(award.pricePoints,"ponderación del precio",1,100);
  const guidedPriceMethod=award.guidedPriceMethod===undefined?undefined:txt(award.guidedPriceMethod,"la fórmula de precio validada en el paso 3");
  const quality=array(award.quality,"los criterios automáticos de calidad",0,2,x=>{
    const q=obj(x,"el criterio de calidad");
    return {name:txt(q.name,"nombre del criterio"),points:num(q.points,"puntos",1,99),method:txt(q.method,"fórmula o baremo objetivo"),proof:txt(q.proof,"prueba de la mejora"),link:txt(q.link,"vinculación con el objeto")};
  });
  if(!unique(quality.map(q=>q.name))||pricePoints+quality.reduce((s,q)=>s+q.points,0)!==100)throw new Error("Los criterios deben ser distintos y sumar 100 puntos.");
  const singleJustification=quality.length?"":txt(award.singleJustification,"la justificación del criterio único");
  const abnormal=txt(award.abnormal,"los parámetros objetivos de anormalidad aplicables a la oferta");
  const condition=obj(r.condition,"la condición especial de ejecución");
  const technical=obj(r.technical,"el alcance técnico");
  const tasks=array(technical.tasks,"las tareas, frecuencias, plazos y comprobación",1,24,x=>{
    const t=obj(x,"la tarea técnica");
    return {scope:txt(t.scope,"prestación y alcance"),frequency:txt(t.frequency,"frecuencia o hecho que activa la prestación"),deadline:txt(t.deadline,"plazo de ejecución o respuesta"),proof:txt(t.proof,"evidencia de cumplimiento"),
      method:optionalText(t.method,"desarrollo y método de la tarea"),means:optionalText(t.means,"medios y materiales específicos"),
      acceptance:optionalText(t.acceptance,"criterios de conformidad de la tarea")};
  });
  const inventory=txt(technical.inventory,"el inventario o la descripción inicial comprobable del alcance");
  const m=obj(r.modification,"el régimen de modificación");
  const reductionPercent=num(m.reductionPercent,"porcentaje máximo de reducción por estabilidad presupuestaria (0 si no se prevé)",0,20);
  const needsBasedComponents=m.needsBasedComponents===undefined?undefined:
    array(m.needsBasedComponents,"el alcance de la contratación por necesidades (DA 33.ª)",0,12,x=>txt(x,"prestación sujeta a la DA 33.ª"));
  if(needsBasedComponents&&!unique(needsBasedComponents))throw new Error("No repita prestaciones sujetas a la DA 33.ª.");
  let increase:null|{component:string; extraUnits:number; cause:string; procedure:string}=null;
  if(m.increase!==null) {
    const i=obj(m.increase,"la modificación al alza (o indique expresamente que no procede)");
    increase={component:txt(i.component,"prestación sujeta a modificación"),extraUnits:num(i.extraUnits,"límite de unidades adicionales",1),cause:txt(i.cause,"causa objetiva de mayores necesidades"),procedure:txt(i.procedure,"procedimiento de modificación")};
  }
  const s=obj(r.subrogation,"la decisión de subrogación");
  const required=bool(s.required,"subrogación");
  const reason=txt(s.reason,required?"norma, convenio o acuerdo de subrogación":"motivación de no subrogación");
  const source=required?txt(s.source,"referencia a la información recibida del empleador"):"";
  const informationPenalty=required&&s.informationPenalty!==undefined?
    txt(s.informationPenalty,"la penalidad por incumplir el deber de información sobre subrogación"):"";
  const staff=array(s.staff,"las condiciones laborales del Anexo XIV",required?1:0,required?100:0,x=>{
    const w=obj(x,"la fila de condiciones laborales");
    return {code:txt(w.code,"referencia no nominativa"),agreement:txt(w.agreement,"convenio"),category:txt(w.category,"categoría"),contract:txt(w.contract,"tipo de contrato"),hours:txt(w.hours,"jornada"),seniority:txt(w.seniority,"antigüedad"),expiry:txt(w.expiry,"vencimiento o no procede"),salary:num(w.annualGrossCents,"salario bruto anual",1),contribution:num(w.monthlyContributionCents,"base mensual de cotización",1),terms:txt(w.terms,"pactos aplicables o no constan")};
  });
  if(!unique(staff.map(w=>w.code)))throw new Error("No repita referencias de personal en el Anexo XIV.");
  return {
    budget:{direct,indirect,other,annualities,processing:b.processing,pricingEvidence:txt(b.pricingEvidence,"el estudio de precios o su fuente"),labour:txt(b.labour,"el desglose laboral aplicable o su justificación")},
    award:{pricePoints,quality,singleJustification,abnormal,guidedPriceMethod},
    condition:{text:txt(condition.text,"la condición especial"),verification:txt(condition.verification,"la comprobación de la condición especial")},
    technical:{inventory,tasks}, modification:{reductionPercent,needsBasedComponents,increase,extensionCents:num(m.extensionCents,"valor previsto de las prórrogas")},
    subrogation:{required,reason,source,staff,informationPenalty},
  };
}

export function reconcileServiceAsaReview(
  value:ReturnType<typeof parseServiceAsaReview>, base:number,gross:number,estimated:number,extensions:number,components:readonly ServicePriceComponent[],
){
  const {budget,modification:m}=value;
  if(budget.direct+budget.indirect+budget.other!==base)throw new Error("Los costes directos, indirectos y restantes no suman la base sin IVA.");
  if(budget.annualities.reduce((s,a)=>s+a.gross,0)!==gross)throw new Error("Las anualidades no suman el PBL con IVA.");
  if((m.extensionCents>0)!==(extensions>0))throw new Error("El importe de prórrogas no coincide con el plazo de prórroga validado.");
  const target=m.increase?components.find(p=>p.label===m.increase?.component):undefined;
  if(m.increase&&target?.mode!=="UNIT")throw new Error("La previsión de mayores necesidades debe identificar una prestación estimada a precio unitario.");
  if(m.needsBasedComponents?.some(name=>!components.some(p=>p.label===name&&p.mode==="UNIT"))){
    throw new Error("La DA 33.ª solo puede asignarse aquí a prestaciones declaradas a precio unitario. Revise las denominaciones y el alcance.");
  }
  if((m.needsBasedComponents?.length??0)>1){
    throw new Error("Este borrador solo admite una prestación por necesidades con su modificación. No se generará una cláusula de la DA 33.ª que deje prestaciones sin cubrir.");
  }
  if(m.needsBasedComponents?.length&&!m.increase){
    throw new Error("La DA 33.ª requiere definir la modificación prevista al alza para la prestación por necesidades.");
  }
  if(m.increase&&!m.needsBasedComponents?.includes(m.increase.component)){
    throw new Error("Antes de prever mayores necesidades, confirme en la DA 33.ª la prestación unitaria que podrá modificarse.");
  }
  const increaseCents=m.increase?m.increase.extraUnits*target!.rateCents!:0;
  if(increaseCents*5>base)throw new Error("La previsión al alza excede el 20 % del precio inicial sin IVA.");
  if(base+m.extensionCents+increaseCents!==estimated)throw new Error("El valor estimado no concilia con la base, las prórrogas y la modificación prevista.");
  const comparison=components.map(p=>p.mode==="FIXED"?`importe ofertado de «${p.label}»`:`${p.quantity} × precio ofertado por ${p.unit} de «${p.label}»`).join(" + ");
  return {increaseCents,target,comparison};
}
