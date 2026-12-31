// Independent sanity checker for the synthetic two-lot acceptance fixture.
// This is NOT a procurement adjudication engine and does not evaluate real bids.
// A missing/ambiguous decision is not resolved by insertion order.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const fixture=JSON.parse(readFileSync(process.argv[2]??"tests/fixtures/service-lot-blind-cap.json","utf8"));
const manual=reason=>({status:"MANUAL_REVIEW",reason});
function oracle(c) {
  const [a,b]=fixture.lotIds;
  assert.equal(fixture.lotIds.length,2); assert.equal(fixture.awardCap,1);
  assert.equal(fixture.candidateRule,"HIGHEST_SCORE_THEN_DECLARED_PREFERENCE");
  function top(lot,exclude) {
    const rows=c.rankings[lot].filter(x=>x.bidder!==exclude);
    assert.equal(new Set(rows.map(x=>x.bidder)).size,rows.length);
    assert(rows.every(x=>Number.isSafeInteger(x.score)&&x.score>=0&&x.score<=10000));
    if(!rows.length)return {};
    const max=Math.max(...rows.map(x=>x.score)), winners=rows.filter(x=>x.score===max);
    return winners.length===1?{winner:winners[0]}:{tie:true};
  }
  const first=top(a),second=top(b);
  if(first.tie||second.tie)return manual("BIDDERS_TIED_IN_LOT");
  if(!first.winner||!second.winner)return manual("NO_RANKED_BIDDER");
  if(first.winner.bidder!==second.winner.bidder)return {status:"SIMULATED",awards:{[a]:first.winner.bidder,[b]:second.winner.bidder}};
  const bidder=first.winner.bidder;
  let keep,release;
  if(first.winner.score!==second.winner.score){
    [keep,release]=first.winner.score>second.winner.score?[a,b]:[b,a];
  }else{
    const declarations=c.declarations.filter(x=>x.bidder===bidder);
    if(!declarations.length)return manual("MISSING_PREFERENCE");
    if(declarations.length!==1)return manual("CONTRADICTORY_PREFERENCE");
    const r=declarations[0].ranks;
    if(r.length!==2||new Set(r.map(x=>x.lotId)).size!==2||!r.every(x=>fixture.lotIds.includes(x.lotId))||!r.some(x=>x.rank===1)||!r.some(x=>x.rank===2))return manual("INVALID_PREFERENCE");
    keep=r.find(x=>x.rank===1).lotId;
    release=r.find(x=>x.rank===2).lotId;
  }
  const next=top(release,bidder);
  if(next.tie)return manual("BIDDERS_TIED_IN_LOT");
  if(!next.winner)return manual("NO_RANKED_BIDDER");
  return {status:"SIMULATED",awards:{[keep]:bidder,[release]:next.winner.bidder}};
}
for(const c of fixture.cases){
  assert.deepEqual(oracle(c),c.expected,c.id);
  // ensure that rank rows and bid ordering do not create an implicit preference
  const reversed=structuredClone(c);
  Object.values(reversed.rankings).forEach(x=>x.reverse());
  reversed.declarations.forEach(x=>x.ranks.reverse());
  assert.deepEqual(oracle(reversed),c.expected,c.id+" reversed");
}
const x=fixture.centMismatchNegative;
assert.equal(x.unitQuantity*x.unitPriceCents,x.arithmeticNetCents);
assert.equal(x.validatedNetCents-x.arithmeticNetCents,1);
assert.notEqual(fixture.crossDocumentNegative.expectedHours,fixture.crossDocumentNegative.tamperedHours);
console.log("Synthetic fixture: "+fixture.cases.length+" scenarios + reversed inputs; 2 documentary regression inputs checked (not an app test).");
