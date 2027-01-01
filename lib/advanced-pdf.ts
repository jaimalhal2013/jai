import * as pdfLib from "pdf-lib";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import JSZip from "jszip";
import { configure, lock, unlockInPlace } from "pdf-lib-encrypt";
import { createWorker } from "tesseract.js";
import { Buffer } from "buffer";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { P12Signer } from "@signpdf/signer-p12";
import { SignPdf } from "@signpdf/signpdf";
import { validatePdfRedactionRectangle } from "./pdf-redaction";

type Progress=(value:number,message:string)=>void;
const FONT_FILES:Record<string,string>={
 "noto-sans-devanagari":"NotoSansDevanagari.ttf",
 "noto-serif-devanagari":"NotoSerifDevanagari.ttf",
 hind:"Hind-Regular.ttf",mukta:"Mukta-Regular.ttf",tiro:"TiroDevanagariHindi-Regular.ttf",
 baloo:"Baloo2.ttf",roboto:"Roboto.ttf",montserrat:"Montserrat.ttf",lato:"Lato-Regular.ttf",
 "anek-devanagari":"AnekDevanagari.ttf",akshar:"Akshar.ttf",khand:"Khand-Regular.ttf",
 martel:"Martel-Regular.ttf","martel-sans":"MartelSans-Regular.ttf",sarpanch:"Sarpanch-Regular.ttf",
 sarala:"Sarala-Regular.ttf",sahitya:"Sahitya-Regular.ttf",sumana:"Sumana-Regular.ttf",
 "rozha-one":"RozhaOne-Regular.ttf","yatra-one":"YatraOne-Regular.ttf",biryani:"Biryani-Regular.ttf",
 gotu:"Gotu-Regular.ttf",kalam:"Kalam-Regular.ttf",eczar:"Eczar.ttf",arya:"Arya-Regular.ttf"
};
const STANDARD_FONTS:Record<string,any>={helvetica:StandardFonts.Helvetica,"times-roman":StandardFonts.TimesRoman,courier:StandardFonts.Courier};
const googleFontByteCache=new Map<string,Promise<Uint8Array>>();
async function loadGoogleFontBytes(slug:string):Promise<Uint8Array>{
 if(!/^[a-z0-9]+$/.test(slug))throw new Error("The selected Google Fonts family is invalid.");
 const cached=googleFontByteCache.get(slug);if(cached)return cached;
 const pending=(async()=>{
  const metadataResponse=await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/"+slug+"/METADATA.pb");
  if(!metadataResponse.ok)throw new Error("Could not read this Google Fonts family. Check your internet connection or upload a TTF/OTF file.");
  const metadata=await metadataResponse.text();
  const blocks:string[]=[];
  const fontBlockPattern=/fonts\s*\{([^}]*)\}/g;
  let fontBlockMatch:RegExpExecArray|null;
  while((fontBlockMatch=fontBlockPattern.exec(metadata))!==null)blocks.push(fontBlockMatch[1]);
  const preferred=blocks.find(block=>/style:\s*"normal"/.test(block)&&/weight:\s*400/.test(block))||blocks.find(block=>/style:\s*"normal"/.test(block))||blocks[0];
  const filename=preferred?.match(/filename:\s*"([^"]+\.(?:ttf|otf))"/i)?.[1];
  if(!filename)throw new Error("No embeddable TTF/OTF file was found for this font family.");
  const fontResponse=await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/"+slug+"/"+encodeURIComponent(filename));
  if(!fontResponse.ok)throw new Error("The selected font file could not be downloaded. Try another family or upload a local font.");
  const bytes=new Uint8Array(await fontResponse.arrayBuffer());
  if(!bytes.byteLength||bytes.byteLength>15*1024*1024)throw new Error("This Google font file is empty or larger than the 15 MB embedding limit.");
  return bytes;
 })();
 googleFontByteCache.set(slug,pending);
 try{return await pending;}catch(error){googleFontByteCache.delete(slug);throw error;}
}
let encryptionConfigured=false;
function configureEncryption(){if(!encryptionConfigured){configure(pdfLib as any);encryptionConfigured=true;}}
const bufferGlobal=globalThis as typeof globalThis & {Buffer?:typeof Buffer};
if(!bufferGlobal.Buffer)bufferGlobal.Buffer=Buffer;

async function getPdfJs(){
 const library=await import("pdfjs-dist");
 library.GlobalWorkerOptions.workerSrc="/jai/pdf.worker.min.mjs";
 return library;
}
export async function embedDocumentFont(document:PDFDocument,fontId:string,customFont?:File|null):Promise<PDFFont>{
 if(customFont){
  const bytes=new Uint8Array(await customFont.arrayBuffer());
  if(bytes.byteLength>15*1024*1024)throw new Error("Custom font files must be 15 MB or smaller.");
  document.registerFontkit(fontkit);
  try{return await document.embedFont(bytes,{subset:true});}
  catch{throw new Error("This custom font could not be embedded. Use a valid TTF/OTF font with a Unicode character map.");}
 }
 if(STANDARD_FONTS[fontId])return document.embedFont(STANDARD_FONTS[fontId]);
 document.registerFontkit(fontkit);
 if(fontId.startsWith("google:"))return document.embedFont(await loadGoogleFontBytes(fontId.slice("google:".length)),{subset:true});
 const file=FONT_FILES[fontId];
 if(!file)throw new Error("Choose a font from the library.");
 document.registerFontkit(fontkit);
 const response=await fetch("/jai/fonts/"+file);
 if(!response.ok)throw new Error("The selected font could not be loaded. Refresh the website and try again.");
 return document.embedFont(new Uint8Array(await response.arrayBuffer()),{subset:true});
}

export async function protectPdf(bytes:Uint8Array,password:string):Promise<Uint8Array>{
 if(password.length<8)throw new Error("Use a password with at least 8 characters.");
 configureEncryption();
 return lock(bytes,password,{algo:"aes256"});
}
export async function unlockPdf(bytes:Uint8Array,password:string):Promise<Uint8Array>{
 configureEncryption();
 const document=await PDFDocument.load(bytes,{ignoreEncryption:true,updateMetadata:false});
 await unlockInPlace(document,password);
 return document.save({useObjectStreams:false});
}

export async function compressPdf(file:File,scale:number,quality:number,progress?:Progress):Promise<Uint8Array>{
 const pdfjs=await getPdfJs();
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 const source=await task.promise,output=await PDFDocument.create();
 try{
  for(let number=1;number<=source.numPages;number++){
   progress?.((number-1)/source.numPages,"Compressing page "+number+" of "+source.numPages);
   const sourcePage=await source.getPage(number),viewport=sourcePage.getViewport({scale});
   const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   const context=canvas.getContext("2d");if(!context)throw new Error("This browser could not create an image canvas.");
   await sourcePage.render({canvasContext:context,viewport}).promise;
   const image=await output.embedJpg(canvas.toDataURL("image/jpeg",quality));
   const width=viewport.width/scale,height=viewport.height/scale;
   const page=output.addPage([width,height]);page.drawImage(image,{x:0,y:0,width,height});
   sourcePage.cleanup();
  }
  progress?.(1,"Preparing compressed PDF");
  return output.save({useObjectStreams:true});
 }finally{await source.destroy();}
}

export async function redactPdf(file:File,pageNumber:number,rectangle:{x:number;y:number;width:number;height:number},progress?:Progress):Promise<Uint8Array>{
 const pdfjs=await getPdfJs(),task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 const source=await task.promise,output=await PDFDocument.create(),scale=2.25;
 try{
  if(pageNumber<1||pageNumber>source.numPages)throw new Error("Select a valid page for redaction.");
  const selectedPage=await source.getPage(pageNumber);
  validatePdfRedactionRectangle(rectangle,selectedPage.view as [number,number,number,number]);
  selectedPage.cleanup();
  for(let number=1;number<=source.numPages;number++){
   progress?.((number-1)/source.numPages,"Burning redaction into page "+number);
   const sourcePage=await source.getPage(number),viewport=sourcePage.getViewport({scale});
   const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   const context=canvas.getContext("2d");if(!context)throw new Error("This browser could not create a redaction canvas.");
   await sourcePage.render({canvasContext:context,viewport}).promise;
   if(number===pageNumber){
    const p1=viewport.convertToViewportPoint(rectangle.x,rectangle.y+rectangle.height);
    const p2=viewport.convertToViewportPoint(rectangle.x+rectangle.width,rectangle.y);
    context.fillStyle="#000000";
    context.fillRect(Math.min(p1[0],p2[0]),Math.min(p1[1],p2[1]),Math.max(2,Math.abs(p2[0]-p1[0])),Math.max(2,Math.abs(p2[1]-p1[1])));
   }
   const image=await output.embedPng(canvas.toDataURL("image/png"));
   const width=viewport.width/scale,height=viewport.height/scale;
   const page=output.addPage([width,height]);page.drawImage(image,{x:0,y:0,width,height});
   sourcePage.cleanup();
  }
  progress?.(1,"Finalizing redacted PDF");
  return output.save({useObjectStreams:false});
 }finally{await source.destroy();}
}

export async function ocrPdf(file:File,language:string,fontId:string,progress?:Progress,customFont?:File|null):Promise<{pdfBytes:Uint8Array;text:string}>{
 const pdfjs=await getPdfJs(),task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 const source=await task.promise,output=await PDFDocument.create();
 if(source.numPages>100){await source.destroy();throw new Error("OCR is limited to 100 pages per run. Split larger documents first.");}
 let worker:any=null;
 const pageTexts:string[]=[];
 try{
  worker=await createWorker(language as any,1,{
   workerPath:"https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js",
   corePath:"https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0",
   langPath:"https://tessdata.projectnaptha.com/4.0.0",
   logger:(message:any)=>{if(message.status==="recognizing text")progress?.(Math.max(0,Math.min(1,message.progress||0)),"Recognizing text…");}
  } as any);
  const font=await embedDocumentFont(output,fontId,customFont);
  for(let number=1;number<=source.numPages;number++){
   progress?.((number-1)/source.numPages,"Rendering page "+number+" of "+source.numPages);
   const sourcePage=await source.getPage(number),scale=1.8,viewport=sourcePage.getViewport({scale});
   const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   const context=canvas.getContext("2d");if(!context)throw new Error("This browser could not create an OCR canvas.");
   await sourcePage.render({canvasContext:context,viewport}).promise;
   const result=await worker.recognize(canvas),words=(result.data as any).words||[];
   pageTexts.push("----- Page "+number+" -----\n"+(result.data.text||"").trim());
   const background=await output.embedJpg(canvas.toDataURL("image/jpeg",0.92));
   const width=viewport.width/scale,height=viewport.height/scale;
   const outputPage=output.addPage([width,height]);outputPage.drawImage(background,{x:0,y:0,width,height});
   for(const word of words){
    const value=String(word.text||"").trim();if(!value||!word.bbox)continue;
    const size=Math.max(4,Math.min(14,(word.bbox.y1-word.bbox.y0)/scale));
    outputPage.drawText(value,{x:Math.max(1,word.bbox.x0/scale),y:Math.max(1,height-word.bbox.y1/scale),size,font,color:rgb(0,0,0),opacity:0.01});
   }
   sourcePage.cleanup();
  }
  progress?.(1,"Preparing searchable PDF and text export");
  return {pdfBytes:await output.save({useObjectStreams:false}),text:pageTexts.join("\n\n")};
 }finally{if(worker)await worker.terminate();await source.destroy();}
}

function groupLines(items:any[]):string[]{
 const sorted=items.filter(item=>typeof item.str==="string"&&item.str.trim())
  .map(item=>({text:item.str.trim(),x:Number(item.transform?.[4]||0),y:Number(item.transform?.[5]||0)}))
  .sort((a,b)=>Math.abs(b.y-a.y)>3?b.y-a.y:a.x-b.x);
 const lines:{y:number;endX:number;text:string}[]=[];
 for(const item of sorted){
  const current=lines.find(line=>Math.abs(line.y-item.y)<=3);
  if(current){current.text+=(item.x-current.endX>3?" ":"")+item.text;current.endX=item.x+item.text.length*4;}
  else lines.push({y:item.y,endX:item.x+item.text.length*4,text:item.text});
 }
 return lines.sort((a,b)=>b.y-a.y).map(line=>line.text);
}
async function extractPdfLines(file:File):Promise<string[][]>{
 const pdfjs=await getPdfJs(),task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 const source=await task.promise,pages:string[][]=[];
 try{
  for(let number=1;number<=source.numPages;number++){
   const page=await source.getPage(number),content=await page.getTextContent();
   pages.push(groupLines(content.items as any[]));page.cleanup();
  }
  return pages;
 }finally{await source.destroy();}
}

const xmlEscape=(value:string)=>value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
function colName(index:number):string{
 let value=index+1,result="";
 while(value>0){const digit=(value-1)%26;result=String.fromCharCode(65+digit)+result;value=Math.floor((value-1)/26);}
 return result;
}
function createWorksheetXml(rows:(string|number)[][]):string{
 const rowXml=rows.map((row,rowIndex)=>{
  const cells=row.map((value,columnIndex)=>{
   const text=String(value??"");
   return '<c r="'+colName(columnIndex)+(rowIndex+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(text)+'</t></is></c>';
  }).join("");
  return '<row r="'+(rowIndex+1)+'">'+cells+'</row>';
 }).join("");
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rowXml+'</sheetData></worksheet>';
}
async function createXlsx(rows:(string|number)[][],sheetName:string):Promise<Uint8Array>{
 const zip=new JSZip();
 zip.file("[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 zip.file("_rels/.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file("xl/workbook.xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+xmlEscape(sheetName.slice(0,31))+'" sheetId="1" r:id="rId1"/></sheets></workbook>');
 zip.file("xl/_rels/workbook.xml.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
 zip.file("xl/worksheets/sheet1.xml",createWorksheetXml(rows));
 return zip.generateAsync({type:"uint8array"});
}
export async function pdfToDocx(file:File):Promise<Uint8Array>{
 const pages=await extractPdfLines(file),zip=new JSZip();
 const paragraphs:string[]=[];
 pages.forEach((lines,index)=>{
  if(pages.length>1)paragraphs.push('<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Page '+(index+1)+'</w:t></w:r></w:p>');
  lines.forEach(line=>paragraphs.push('<w:p><w:r><w:t xml:space="preserve">'+xmlEscape(line)+'</w:t></w:r></w:p>'));
 });
 zip.file("[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
 zip.file("_rels/.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 zip.file("word/document.xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+paragraphs.join("")+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850"/></w:sectPr></w:body></w:document>');
 return zip.generateAsync({type:"uint8array"});
}
function xmlText(element:Element,localName:string):string{
 return Array.from(element.getElementsByTagNameNS("*",localName)).map(node=>node.textContent||"").join("");
}
function collectWordText(node:Node):string{
 let value="";
 for(const child of Array.from(node.childNodes)){
  if(child.nodeType===Node.TEXT_NODE)continue;
  if(child.nodeType!==Node.ELEMENT_NODE)continue;
  const element=child as Element,tag=element.localName;
  if(tag==="t")value+=element.textContent||"";
  else if(tag==="tab")value+="    ";
  else if(tag==="br"||tag==="cr")value+="\n";
  else value+=collectWordText(element);
 }
 return value;
}
async function readDocxText(file:File):Promise<string>{
 if(file.size>50*1024*1024)throw new Error("Word documents must be smaller than 50 MB.");
 const zip=await JSZip.loadAsync(await file.arrayBuffer());
 const xmlFile=zip.file("word/document.xml");
 if(!xmlFile)throw new Error("This DOCX file has no Word document body.");
 const documentXml=new DOMParser().parseFromString(await xmlFile.async("string"),"application/xml");
 if(documentXml.getElementsByTagName("parsererror").length)throw new Error("The DOCX document XML is invalid.");
 const body=documentXml.getElementsByTagNameNS("*","body")[0];
 if(!body)throw new Error("This DOCX file has no readable document body.");
 const output:string[]=[];
 for(const child of Array.from(body.children)){
  if(child.localName==="p"){
   const paragraph=collectWordText(child).replace(/[ \t]+$/g,"");
   output.push(paragraph);
  }else if(child.localName==="tbl"){
   const rows=Array.from(child.getElementsByTagNameNS("*","tr"));
   for(const row of rows){
    const cells=Array.from(row.children).filter(element=>element.localName==="tc");
    if(!cells.length)continue;
    output.push(cells.map(cell=>collectWordText(cell).replace(/\s*\n\s*/g," ").trim()).join("  |  "));
   }
   output.push("");
  }
 }
 return output.join("\n");
}

function parseCsv(text:string):string[][]{
 const rows:string[][]=[];let row:string[]=[],value="",quoted=false;
 for(let index=0;index<text.length;index++){
  const char=text[index];
  if(quoted){
   if(char==='"'&&text[index+1]==='"'){value+='"';index++;}
   else if(char==='"')quoted=false;
   else value+=char;
  }else if(char==='"'&&value.length===0)quoted=true;
  else if(char===","){row.push(value);value="";}
  else if(char==="\n"){row.push(value);rows.push(row);row=[];value="";}
  else if(char!=="\r")value+=char;
 }
 row.push(value);if(row.length>1||row[0]!=="")rows.push(row);
 return rows;
}
async function readXlsx(file:File):Promise<{name:string;rows:string[][]}[]>{
 if(file.size>25*1024*1024)throw new Error("Spreadsheet files must be smaller than 25 MB.");
 const zip=await JSZip.loadAsync(await file.arrayBuffer());
 const workbookFile=zip.file("xl/workbook.xml"),relationshipsFile=zip.file("xl/_rels/workbook.xml.rels");
 if(!workbookFile||!relationshipsFile)throw new Error("This XLSX workbook is missing required workbook files.");
 const workbookXml=new DOMParser().parseFromString(await workbookFile.async("string"),"application/xml");
 const relationshipXml=new DOMParser().parseFromString(await relationshipsFile.async("string"),"application/xml");
 const relationships=new Map<string,string>();
 for(const rel of Array.from(relationshipXml.getElementsByTagNameNS("*","Relationship"))){
  relationships.set(rel.getAttribute("Id")||"",rel.getAttribute("Target")||"");
 }
 const sharedFile=zip.file("xl/sharedStrings.xml");
 const shared:string[]=[];
 if(sharedFile){
  const sharedXml=new DOMParser().parseFromString(await sharedFile.async("string"),"application/xml");
  for(const si of Array.from(sharedXml.getElementsByTagNameNS("*","si")))shared.push(xmlText(si,"t"));
 }
 const sheetNodes=Array.from(workbookXml.getElementsByTagNameNS("*","sheet")).slice(0,20);
 if(!sheetNodes.length)throw new Error("No worksheets were found in this XLSX file.");
 const output:{name:string;rows:string[][]}[]=[];
 for(const sheetNode of sheetNodes){
  const name=sheetNode.getAttribute("name")||"Sheet";
  const relationshipId=sheetNode.getAttribute("r:id")||sheetNode.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||"";
  const target=relationships.get(relationshipId);
  if(!target)continue;
  const path=target.startsWith("/")?target.slice(1):target.startsWith("xl/")?target:"xl/"+target;
  const sheetFile=zip.file(path);
  if(!sheetFile)continue;
  const sheetXml=new DOMParser().parseFromString(await sheetFile.async("string"),"application/xml");
  const rows:string[][]=[];
  for(const rowNode of Array.from(sheetXml.getElementsByTagNameNS("*","row")).slice(0,20000)){
   const row:string[]=[];
   for(const cell of Array.from(rowNode.getElementsByTagNameNS("*","c"))){
    const address=cell.getAttribute("r")||"A1";
    const letters=address.match(/^[A-Z]+/)?.[0]||"A";
    let column=0;for(const letter of letters)column=column*26+letter.charCodeAt(0)-64;column--;
    const type=cell.getAttribute("t")||"";
    const valueNode=cell.getElementsByTagNameNS("*","v")[0];
    let value=valueNode?.textContent||"";
    if(type==="s")value=shared[Number(value)]||"";
    else if(type==="inlineStr")value=xmlText(cell,"t");
    if(column>=0&&column<256)row[column]=value;
   }
   rows.push(row.map(cell=>cell||""));
  }
  output.push({name,rows});
 }
 return output;
}
async function textToPdf(text:string,fontId:string,customFont?:File|null):Promise<Uint8Array>{
 const output=await PDFDocument.create(),font=await embedDocumentFont(output,fontId,customFont);
 const pageWidth=595.28,pageHeight=841.89,margin=42,size=10.5,lineHeight=15;
 let page=output.addPage([pageWidth,pageHeight]),y=pageHeight-margin;
 const lines:string[]=[];
 for(const paragraph of text.split(/\r?\n/)){
  if(!paragraph){lines.push("");continue;}
  let line="";
  for(const word of paragraph.split(/\s+/)){
   const candidate=line?line+" "+word:word;
   if(line&&font.widthOfTextAtSize(candidate,size)>pageWidth-margin*2){lines.push(line);line=word;}
   else line=candidate;
  }
  if(line)lines.push(line);
 }
 for(const line of lines){
  if(y<margin){page=output.addPage([pageWidth,pageHeight]);y=pageHeight-margin;}
  if(line)page.drawText(line,{x:margin,y,size,font,color:rgb(.12,.12,.15)});
  y-=lineHeight;
 }
 return output.save();
}
export async function wordToPdf(file:File,fontId:string,customFont?:File|null):Promise<Uint8Array>{
 return textToPdf(await readDocxText(file),fontId,customFont);
}
function wrapPdfCell(value:string,width:number,font:PDFFont,size:number):string[]{
 const words=value.replace(/\r/g,"").split(/\s+/).filter(Boolean),lines:string[]=[];
 let line="";
 for(const word of words){
  const candidate=line?line+" "+word:word;
  if(font.widthOfTextAtSize(candidate,size)<=width){line=candidate;continue;}
  if(line){lines.push(line);line="";}
  let fragment="";
  for(const character of word){
   const next=fragment+character;
   if(fragment&&font.widthOfTextAtSize(next,size)>width){lines.push(fragment);fragment=character;}
   else fragment=next;
  }
  line=fragment;
 }
 if(line)lines.push(line);
 return lines.length?lines:[""];
}
export async function excelToPdf(file:File,fontId:string,customFont?:File|null):Promise<Uint8Array>{
 const sheets=file.name.toLowerCase().endsWith(".csv")
  ?[{name:"CSV",rows:parseCsv(await file.text())}]
  :await readXlsx(file);
 const output=await PDFDocument.create(),font=await embedDocumentFont(output,fontId,customFont);
 const width=841.89,height=595.28,margin=28,maxColumns=7,fontSize=6.5,lineHeight=8;
 for(const sheet of sheets){
  const totalColumns=Math.max(1,sheet.rows.reduce((max,row)=>Math.max(max,row.length),0));
  for(let columnStart=0;columnStart<totalColumns;columnStart+=maxColumns){
   const columns=Math.min(maxColumns,totalColumns-columnStart),cellWidth=(width-margin*2)/columns;
   let page=output.addPage([width,height]),y=height-margin;
   const addSheetHeading=()=>{
    page.drawText(sheet.name.slice(0,70)+"  (columns "+(columnStart+1)+"–"+(columnStart+columns)+")",{x:margin,y,size:12,font,color:rgb(.1,.1,.14)});
    y-=24;
   };
   addSheetHeading();
   for(const row of sheet.rows){
    const wrapped=Array.from({length:columns},(_,column)=>{
     const value=String(row?.[columnStart+column]??"");
     return wrapPdfCell(value,cellWidth-8,font,fontSize);
    });
    const lineCount=Math.max(1,...wrapped.map(lines=>lines.length));
    const rowHeight=Math.max(18,lineCount*lineHeight+6);
    if(y-rowHeight<margin){
     page=output.addPage([width,height]);y=height-margin;addSheetHeading();
    }
    for(let column=0;column<columns;column++){
     const x=margin+column*cellWidth;
     page.drawRectangle({x,y:y-rowHeight+2,width:cellWidth,height:rowHeight,borderColor:rgb(.82,.82,.86),borderWidth:.35});
     wrapped[column].forEach((line,lineIndex)=>{
      page.drawText(line,{x:x+4,y:y-10-lineIndex*lineHeight,size:fontSize,font,color:rgb(.12,.12,.15)});
     });
    }
    y-=rowHeight;
   }
  }
 }
 return output.save();
}

async function extractPdfTableRows(file:File):Promise<(string|number)[][]>{
 const pdfjs=await getPdfJs(),task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 const source=await task.promise,rows:(string|number)[][]=[];
 try{
  for(let pageNumber=1;pageNumber<=source.numPages;pageNumber++){
   const page=await source.getPage(pageNumber),content=await page.getTextContent();
   const items=(content.items as any[]).filter(item=>typeof item.str==="string"&&item.str.trim()).map(item=>({
    text:String(item.str).trim(),x:Number(item.transform?.[4]||0),y:Number(item.transform?.[5]||0),
    width:Number(item.width||0),height:Number(item.height||Math.abs(item.transform?.[3]||10))
   }));
   const lines:{y:number;items:typeof items}[]=[];
   for(const item of items.sort((a,b)=>Math.abs(b.y-a.y)>3?b.y-a.y:a.x-b.x)){
    let line=lines.find(candidate=>Math.abs(candidate.y-item.y)<=3);
    if(!line){line={y:item.y,items:[]};lines.push(line);}
    line.items.push(item);
   }
   lines.sort((a,b)=>b.y-a.y);
   let rowNumber=0;
   for(const line of lines){
    const ordered=line.items.sort((a,b)=>a.x-b.x),cells:string[]=[];
    let current="",endX=0,previousHeight=10;
    for(const item of ordered){
     const gap=item.x-endX,threshold=Math.max(18,Math.max(previousHeight,item.height)*1.6);
     if(current&&gap>threshold){cells.push(current.trim());current=item.text;}
     else current+=(current?(gap>2?" ":""):"")+item.text;
     endX=item.x+item.width;previousHeight=item.height||previousHeight;
    }
    if(current.trim())cells.push(current.trim());
    if(cells.length){rowNumber++;rows.push([pageNumber,rowNumber,...cells]);}
   }
   page.cleanup();
  }
  return rows;
 }finally{await source.destroy();}
}
export async function pdfToXlsx(file:File):Promise<Uint8Array>{
 const rows=await extractPdfTableRows(file),maxColumns=Math.max(1,...rows.map(row=>row.length-2));
 const header:(string|number)[]=["Page","Row"];
 for(let column=1;column<=maxColumns;column++)header.push("Column "+column);
 return createXlsx([header,...rows],"PDF tables");
}

export async function signPdfWithCertificate(file:File,certificate:File,passphrase:string,signerName:string,reason:string):Promise<Uint8Array>{
 if(!certificate.name.toLowerCase().endsWith(".p12")&&!certificate.name.toLowerCase().endsWith(".pfx"))throw new Error("Choose a .p12 or .pfx PKCS#12 certificate.");
 if(!passphrase)throw new Error("Enter the certificate password.");
 const output=await PDFDocument.load(await file.arrayBuffer()),page=output.getPages()[0];
 if(!page)throw new Error("This PDF has no pages.");
 const {width,height}=page.getSize(),margin=24,fieldWidth=Math.min(264,width-margin*2),fieldHeight=Math.min(68,height-margin*2);
 if(fieldWidth<120||fieldHeight<42)throw new Error("The first page is too small to place a visible digital-signature field.");
 const fieldX=margin,fieldY=margin;
 const font=await output.embedFont(StandardFonts.Helvetica),displayName=signerName.trim()||"Certificate holder";
 page.drawRectangle({x:fieldX,y:fieldY,width:fieldWidth,height:fieldHeight,borderColor:rgb(.25,.3,.4),borderWidth:1,color:rgb(1,1,1),opacity:.96});
 page.drawText("Digitally signed by "+displayName,{x:fieldX+8,y:fieldY+fieldHeight-22,size:9,font,color:rgb(.12,.14,.2),maxWidth:fieldWidth-16});
 page.drawText("Date: "+new Date().toISOString().slice(0,10),{x:fieldX+8,y:fieldY+9,size:8,font,color:rgb(.35,.36,.42)});
 pdflibAddPlaceholder({pdfPage:page,widgetRect:[fieldX,fieldY,fieldX+fieldWidth,fieldY+fieldHeight],reason:reason.trim()||"Digitally signed with Jai PDF Tools",contactInfo:"Jai PDF Tools",name:displayName,location:"",signatureLength:16384});
 const placeholder=Buffer.from(await output.save({useObjectStreams:false}));
 const signer=new P12Signer(Buffer.from(await certificate.arrayBuffer()),{passphrase});
 try{return new Uint8Array(await new SignPdf().sign(placeholder,signer));}
 catch(error){
  const message=error instanceof Error?error.message:String(error);
  if(/mac|password|invalid/i.test(message))throw new Error("The certificate password is incorrect or this PKCS#12 file is not supported.");
  throw new Error("PDF signing failed: "+message);
 }
}
