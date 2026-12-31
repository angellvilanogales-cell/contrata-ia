"""Prueba ciega de la terna Lentisco. Lee SOLO los ODT exportados y ofertas inventadas.
No aplica causas de exclusión, bajas anormales ni adjudica contratos reales.
"""
import argparse, io, json, re, zipfile
from decimal import Decimal, ROUND_HALF_UP
from xml.etree import ElementTree as ET

p=argparse.ArgumentParser()
p.add_argument("package")
args=p.parse_args()
ns={"text":"urn:oasis:names:tc:opendocument:xmlns:text:1.0","table":"urn:oasis:names:tc:opendocument:xmlns:table:1.0"}
def visible(e):
    def go(x):
        if x.tag==f"{{{ns['text']}}}s": return " "*int(x.attrib.get(f"{{{ns['text']}}}c","1"))
        if x.tag==f"{{{ns['text']}}}line-break": return " "
        return (x.text or "")+"".join(go(c)+(c.tail or "") for c in x)
    return re.sub(r"\s+"," ",go(e)).strip()
with zipfile.ZipFile(args.package) as z:
    with zipfile.ZipFile(io.BytesIO(z.read("PCAP_BORRADOR.odt"))) as f:
        root=ET.fromstring(f.read("content.xml"))
    manifest=json.loads(z.read("manifest.json"))
    assert manifest["productionReady"] is False
pars=[visible(e) for e in root.iter() if e.tag in (f"{{{ns['text']}}}p",f"{{{ns['text']}}}h")]
def section(start,end):
    a=max(i for i,s in enumerate(pars) if s==start)
    b=next(i for i,s in enumerate(pars) if i>a and s==end)
    return pars[a:b]
annex=section("ANEXO I","ANEXO II"); offer=section("ANEXO V","ANEXO VI")
assert any("Máximo de lotes adjudicables a una misma persona licitadora: 1." in s for s in annex)
assert any("mayor puntuación" in s and "preferencia" in s for s in annex)
pref=next(t for t in root.findall(".//table:table",ns) if t.attrib.get(f"{{{ns['table']}}}name")=="Tabla6")
rows=[[visible(c) for c in r.findall("table:table-cell",ns)] for r in pref.findall(".//table:table-row",ns)]
assert rows[0]==["Lote","Denominación","Orden de preferencia"]
assert [r[0] for r in rows[1:]]==["A","B"] and all(r[2]=="" for r in rows[1:])
def cents(m):return int(Decimal(m.replace(".","").replace(",","."))*100)
facts={}
for lid in ("A","B"):
    key=f"Lote [{lid}]"
    price=next(s for s in annex if s.startswith(key+" · Precio:"))
    pts=int(re.search(r": (\d+) puntos",price).group(1))
    assert "menor importe de comparación admitido del lote" in price and "importe de comparación de la oferta del lote" in price
    quality=next(s for s in annex if s.startswith(key+" · Criterio 1:"))
    qpts=int(re.search(r": (\d+) puntos",quality).group(1))
    assert pts+qpts==100 and "0" in quality
    limits=[]
    for s in annex:
        if s.startswith(key+" · Prestación "):
            if "Cantidad estimada" in s:
                m=re.search(r"Cantidad estimada (\d+).*?máximo unitario ([\d.,]+) €",s)
                limits.append((int(m.group(1)),cents(m.group(2))))
            elif "Tanto alzado" in s:
                m=re.search(r"Tanto alzado: ([\d.,]+) €",s)
                limits.append((1,cents(m.group(1))))
    assert limits
    base=next(s for s in annex if s.startswith(key+" · PBL:"))
    net=cents(re.search(r"base ([\d.,]+) €",base).group(1))
    start=next(i for i,s in enumerate(offer) if s.startswith(key+" · Lote "))
    end=next((i for i,s in enumerate(offer) if i>start and re.match(r"Lote \[[AB]\] · Lote ",s)),len(offer))
    assert any("Total de la oferta sin IVA" in s for s in offer[start:end])
    assert any("Sí o No al compromiso" in s for s in offer[start:end])
    facts[lid]=(pts,qpts,limits,net)
# Four independent synthetic offers, assumed admitted after real-case checks.
# Unit amounts (cents) are intentionally independent of the intake fixture.
bids={"A":{"X":[1080000,4500],"Y":[1150000,4500]},"B":{"X":[1220000],"Z":[1300000]}}
scores={}
for lid,offers in bids.items():
    pts,qpts,limits,net=facts[lid]
    totals={}
    for bidder,prices in offers.items():
        assert len(prices)==len(limits)
        assert all(0<price<=maximum for price,(_,maximum) in zip(prices,limits))
        total=sum(price*qty for price,(qty,_) in zip(prices,limits))
        assert total<=net
        totals[bidder]=total
    minimum=min(totals.values())
    scores[lid]={bidder:str((Decimal(pts)*minimum/total+qpts).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)) for bidder,total in totals.items()}
assert scores=={"A":{"X":"100.00","Y":"96.50"},"B":{"X":"100.00","Z":"96.00"}}
# Single cap: same bidder leads both equally; compare its only valid signed
# preference. Absent or contradictory declaration cannot decide.
def allocation(declarations):
    if len(declarations)!=1 or sorted(declarations[0])!=["A","B"]:return "REVISION_MANUAL"
    keep=declarations[0][0]
    return {"A":"Y","B":"X"} if keep=="B" else {"A":"X","B":"Z"}
assert allocation([["B","A"]])=={"A":"Y","B":"X"}
assert allocation([["A","B"]])=={"A":"X","B":"Z"}
assert allocation([])=="REVISION_MANUAL"
assert allocation([["A","B"],["B","A"]])=="REVISION_MANUAL"
print(json.dumps({"scores":scores,"preference_B":allocation([["B","A"]]),"preference_A":allocation([["A","B"]]),"missing_or_contradictory":"REVISION_MANUAL","productionReady":False},ensure_ascii=False))
