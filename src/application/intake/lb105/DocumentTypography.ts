import { readOdtZip, writeOdtZip, type OdtZipEntry } from "../lb23/OdtPackageCodec";

/** Editorial profile for the delivered draft; the accredited source assets
 * remain byte-identical. Headings, numeric tables and footnotes retain their
 * defined roles and typefaces. */
export const DOCUMENT_BODY_FONT_SIZE_PT = 10.5;
export const DOCUMENT_HYPHENATION = "false" as const;

const HYPHENATION_ENABLED = /\bfo:hyphenate\s*=\s*(?:"true"|'true')/g;
const SOFT_HYPHEN = /\u00ad|&#(?:0*173|x0*ad);/gi;

// Soft hyphens are discretionary formatting, unlike real hyphens in CPV,
// catalogue identifiers, URLs and legal text. Strip only text-node values.
function removeDiscretionaryHyphens(xml: string): string {
  if(!xml.includes("\u00ad")&&!/&#(?:0*173|x0*ad);/i.test(xml))return xml;
  return xml.replace(/(^|>)([^<]*)(?=<|$)/g, (_match, prefix:string, text:string) => prefix + text.replace(SOFT_HYPHEN, ""));
}

function setAttribute(tag: string, key: string, value: string): string {
  const pattern=new RegExp(String.raw`\b${key}\s*=\s*(?:"[^"]*"|'[^']*')`);
  if(pattern.test(tag)) return tag.replace(pattern,`${key}="${value}"`);
  return tag.replace(/\s*(\/?>)$/, ` ${key}="${value}"$1`);
}

/** Explicit typography for already defined, named narrative-body styles. */
function normalizeBodyStyles(xml: string, bodyStyles: readonly string[]): string {
  return xml.replace(/<style:style\b(?![^>]*\/>)[^>]*>[\s\S]*?<\/style:style>/g, block => {
    const opening=block.slice(0,block.indexOf(">")+1);
    if (!/\bstyle:family="paragraph"/.test(opening)) return block;
    const name=opening.match(/\bstyle:name="([^"]+)"/)?.[1];
    if(!name||!bodyStyles.includes(name))return block;
    let out=block;
    if(/<style:paragraph-properties\b/.test(out))
      out=out.replace(/<style:paragraph-properties\b[^>]*>/,tag=>setAttribute(tag,"fo:text-align","justify"));
    else out=out.replace(opening,`${opening}<style:paragraph-properties fo:text-align="justify"/>`);
    const size=`${DOCUMENT_BODY_FONT_SIZE_PT}pt`;
    const properties=(tag:string) => setAttribute(setAttribute(setAttribute(setAttribute(tag,"fo:font-size",size),"style:font-size-asian",size),"style:font-size-complex",size),"fo:hyphenate",DOCUMENT_HYPHENATION);
    if(/<style:text-properties\b/.test(out))out=out.replace(/<style:text-properties\b[^>]*>/,properties);
    else out=out.replace("</style:style>",`${properties("<style:text-properties/>")}</style:style>`);
    return out;
  });
}

/** Apply only to generated copies after checking the exact source template.
 * Existing explicit hyphenation settings (including inherited table styles)
 * are disabled throughout. Explicit font sizing/justification is limited to
 * narrative styles; all other layout and font families stay unchanged. */
export function applyDocumentTypographyEntries(entries:readonly OdtZipEntry[], bodyStyles:readonly string[]=[]):OdtZipEntry[]{
  return entries.map(entry => {
    if(entry.name!=="content.xml"&&entry.name!=="styles.xml")return entry;
    const original=Buffer.from(entry.bytes).toString("utf8");
    // Match style attributes only, not text quoting an ODF attribute.
    const normalized=removeDiscretionaryHyphens(normalizeBodyStyles(original.replace(/<style:text-properties\b[^>]*>/g,tag=>tag.replace(HYPHENATION_ENABLED,'fo:hyphenate="false"')),bodyStyles));
    return normalized===original?entry:{...entry,bytes:Buffer.from(normalized,"utf8")};
  });
}
export function applyDocumentTypography(bytes:Uint8Array, bodyStyles:readonly string[]=[]):Uint8Array{
  return writeOdtZip(applyDocumentTypographyEntries(readOdtZip(bytes),bodyStyles));
}

/** The audit checks the actual generated ODT rather than CSS or preview. */
export function auditDocumentHyphenationEntries(entries:readonly OdtZipEntry[]):string[]{
  const errors:string[]=[];
  for(const entry of entries.filter(e=>e.name==="content.xml"||e.name==="styles.xml")){
    const xml=Buffer.from(entry.bytes).toString("utf8");
    if([...xml.matchAll(/<style:text-properties\b[^>]*>/g)].some(m=>/\bfo:hyphenate\s*=\s*(?:"true"|'true')/.test(m[0])))errors.push(`${entry.name}: división silábica automática activada.`);
    if(removeDiscretionaryHyphens(xml)!==xml)errors.push(`${entry.name}: contiene guiones discrecionales.`);
  }
  return errors;
}

export function auditDocumentHyphenation(bytes:Uint8Array):string[]{
  return auditDocumentHyphenationEntries(readOdtZip(bytes));
}
