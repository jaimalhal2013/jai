"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Files, Scissors, Zap, RotateCw, Trash2, FilePlus2, WandSparkles, Image as ImageIcon, GripVertical, Check, Search, ShieldCheck, Upload, X, ArrowRight, FolderOpen, PenLine, Signature, Crop, Highlighter } from "lucide-react";
import { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFString, PDFHexString } from "pdf-lib";
import JSZip from "jszip";
import googleFontFamilies from "../data/google-fonts.json";
import { groupPdfTextLines } from "../lib/pdf-text-layout";
import { inspectNativePdfTextStyle, replaceNativePdfText } from "../lib/pdf-native-text-edit";
import { listPdfHyperlinks, removePdfHyperlinks, replacePdfHyperlinkHost, updatePdfHyperlinkTarget } from "../lib/pdf-annotation-tools";
import { setPdfPageLabels } from "../lib/pdf-page-labels";
import { addPdfComment } from "../lib/pdf-comment-tools";
import { collectEditorTextObjects, getAlignedEditorObjectPosition, getEditorViewportPdfBounds, togglePageScopedEditorSelection, translateSelectedEditorGroups } from "../lib/pdf-editor-selection";
import { getPdfFlipTransform } from "../lib/pdf-flip";
import { addMergeContentsPages } from "../lib/pdf-merge-toc";
import { buildAlternatePageOrder, type AlternateStart } from "../lib/pdf-alternate-mix";
import { buildPdfBookmarkSections } from "../lib/pdf-split-bookmarks";
import { buildPdfSizeGroups } from "../lib/pdf-split-size";
import { assertNoInteractiveFormFieldsForMerge, createPdfFormField, flattenPdfFormsForMerge } from "../lib/pdf-form-fields";
import { remapCopiedPageInternalLinks } from "../lib/pdf-link-destinations";
import { addPdfTextMarkupAnnotation, type PdfTextMarkupKind } from "../lib/pdf-text-markup";
import { addPdfLinkAnnotation } from "../lib/pdf-link-annotation";
import { addPdfAreaHighlight } from "../lib/pdf-area-highlight";
import { addPdfInkAnnotation, type PdfInkPoint } from "../lib/pdf-ink-annotation";
import { removePdfAnnotationsByCategory, type PdfAnnotationCategory } from "../lib/pdf-annotation-cleanup";
import { compressPdfPreservingContent, optimizePdfForWeb, repairPdfWithQpdf } from "../lib/qpdf-linearize";

type ToolId = "workflow"|"find"|"compare"|"merge"|"split"|"compress"|"optimize-web"|"rotate"|"delete"|"extract"|"extract-images"|"watermark"|"page-numbers"|"images"|"reorder"|"metadata"|"flatten"|"info"|"edit"|"sign"|"crop"|"annotate"|"comment"|"organize"|"pdf-to-jpg"|"editor"|"fill"|"protect"|"unlock"|"ocr"|"pdf-to-word"|"pdf-to-excel"|"word-to-pdf"|"excel-to-pdf"|"redact"|"certificate-sign"|"pdf-to-text"|"split-half"|"split-pages"|"split-odd-even"|"alternate-mix"|"pdf-to-png"|"grayscale"|"flip"|"n-up"|"split-size"|"split-text"|"bates"|"remove-annotations"|"remove-links"|"extract-links"|"edit-links"|"replace-link-host"|"bookmarks"|"split-bookmarks"|"resize"|"header-footer"|"pdf-to-csv"|"rename"|"pdf-to-ppt"|"repair"|"html-to-pdf"|"pdf-to-tiff"|"pdf-to-webp"|"reverse-pages"|"insert-blank-pages"|"page-size"|"page-labels"|"split-spreads"|"pdf-fonts"|"text-positions"|"deskew";
type Tool = {id:ToolId;name:string;description:string;category:string;icon:typeof FileText};
const tools:Tool[]=[
{id:"compare",name:"Compare PDF",description:"Compare two PDF versions page by page and create a visual difference report.",category:"Organize",icon:Files},
{id:"workflow",name:"PDF Workflow",description:"Chain multiple PDF operations into one repeatable, browser-local process.",category:"Automate",icon:WandSparkles},
{id:"find",name:"Find Text in PDF",description:"Search selectable text and locate matching pages in a PDF.",category:"Organize",icon:Search},
{id:"merge",name:"Merge PDF",description:"Combine multiple PDFs into one document.",category:"Organize",icon:Files},
{id:"split",name:"Split PDF",description:"Create separate PDFs from page ranges.",category:"Organize",icon:Scissors},
{id:"split-size",name:"Split by Size",description:"Split a PDF into smaller files under a chosen approximate size.",category:"Organize",icon:Scissors},
{id:"split-text",name:"Split by Text",description:"Start a new PDF whenever a chosen phrase appears on a page.",category:"Organize",icon:Scissors},
{id:"split-bookmarks",name:"Split by Bookmarks",description:"Create separate PDFs from the document outline and chapter bookmarks.",category:"Organize",icon:Scissors},
{id:"bates",name:"Bates Numbering",description:"Stamp sequential legal document identifiers across PDF pages.",category:"Edit",icon:FileText},
{id:"remove-annotations",name:"Remove Annotations",description:"Remove all annotations or select markup, comments, links, form fields, drawings, stamps or other annotations.",category:"Edit",icon:Trash2},
{id:"remove-links",name:"Remove Hyperlinks",description:"Remove clickable web and document links while preserving comments, form fields and other annotations.",category:"Edit",icon:Trash2},
{id:"extract-links",name:"Extract PDF hyperlinks",description:"Export web and internal PDF link destinations with their page numbers.",category:"Edit",icon:FileText},
{id:"edit-links",name:"Edit PDF hyperlinks",description:"Find existing website, email, phone and internal-page links in a PDF and retarget them without moving the link annotations.",category:"Edit",icon:PenLine},
{id:"replace-link-host",name:"Replace link domain",description:"Migrate every matching web-link domain in a PDF while preserving paths and clickable areas.",category:"Edit",icon:PenLine},
{id:"bookmarks",name:"Create Bookmarks",description:"Add a clickable PDF outline from page numbers and titles.",category:"Edit",icon:FileText},
{id:"resize",name:"Resize PDF",description:"Change page dimensions to common paper sizes or custom dimensions.",category:"Organize",icon:Crop},
{id:"header-footer",name:"Header & Footer",description:"Add custom header and footer text with optional page numbering.",category:"Edit",icon:FileText},
{id:"compress",name:"PDF compression",description:"Compress PDFs with content-preserving QPDF optimization or explicitly rasterized page compression.",category:"Optimize",icon:Zap},
{id:"optimize-web",name:"Optimize PDF for Web",description:"Linearize and structurally optimize a PDF for fast web viewing without rasterizing its pages.",category:"Optimize",icon:Zap},
{id:"rotate",name:"Rotate PDF",description:"Rotate all pages or selected page ranges by 90, 180 or 270 degrees.",category:"Organize",icon:RotateCw},
{id:"delete",name:"Delete pages",description:"Remove selected pages from a document.",category:"Organize",icon:Trash2},
{id:"extract",name:"Extract pages",description:"Save selected pages as a new PDF.",category:"Organize",icon:FilePlus2},
{id:"extract-images",name:"Extract embedded images",description:"Recover embedded raster images from a PDF and save them as PNG files.",category:"Convert",icon:ImageIcon},
{id:"watermark",name:"Watermark PDF",description:"Stamp custom text across each page.",category:"Edit",icon:WandSparkles},
{id:"page-numbers",name:"Page numbers",description:"Add page numbers to your PDF.",category:"Edit",icon:FileText},
{id:"images",name:"Images to PDF",description:"Convert JPG and PNG images into a PDF.",category:"Convert",icon:ImageIcon},
{id:"reorder",name:"Reorder pages",description:"Arrange pages in a custom sequence.",category:"Organize",icon:GripVertical},
{id:"metadata",name:"Edit PDF details",description:"Change title, author and subject.",category:"Edit",icon:FileText},
{id:"flatten",name:"Flatten forms",description:"Flatten interactive PDF form fields.",category:"Edit",icon:Check},
{id:"info",name:"PDF information",description:"Export page count and document metadata.",category:"Organize",icon:FileText},
{id:"edit",name:"Add text to PDF",description:"Place new text on selected pages.",category:"Edit",icon:PenLine},
{id:"sign",name:"Sign PDF",description:"Add a typed signature to a page.",category:"Edit",icon:Signature},
{id:"annotate",name:"Highlight area",description:"Mark an area of a page with a highlight.",category:"Edit",icon:Highlighter},
{id:"comment",name:"Add PDF comment",description:"Attach a standard sticky-note comment annotation to a page.",category:"Edit",icon:FileText},
{id:"crop",name:"Crop PDF",description:"Trim page margins with a custom crop.",category:"Organize",icon:Crop},
{id:"organize",name:"Organize pages",description:"Preview, reorder, rotate and remove pages visually.",category:"Organize",icon:Files},
{id:"pdf-to-jpg",name:"PDF to JPG",description:"Convert every PDF page into high-quality JPG images.",category:"Convert",icon:ImageIcon},
{id:"pdf-to-png",name:"PDF to PNG",description:"Convert every PDF page into lossless PNG images.",category:"Convert",icon:ImageIcon},
{id:"pdf-to-webp",name:"PDF to WebP",description:"Convert PDF pages into compact WebP images with adjustable quality.",category:"Convert",icon:ImageIcon},
{id:"grayscale",name:"Grayscale PDF",description:"Convert every page to black and white shades.",category:"Optimize",icon:ImageIcon},
{id:"flip",name:"Flip PDF pages",description:"Mirror every page horizontally or vertically.",category:"Organize",icon:RotateCw},
{id:"n-up",name:"2-up PDF",description:"Place two original PDF pages on each landscape sheet.",category:"Organize",icon:Files},
{id:"pdf-to-text",name:"PDF to Text",description:"Extract selectable text from every PDF page into a TXT file.",category:"Convert",icon:FileText},
{id:"split-half",name:"Split PDF in half",description:"Divide a PDF into two equal page-count documents.",category:"Organize",icon:Scissors},
{id:"split-pages",name:"Split into single pages",description:"Save every page of a PDF as its own separate PDF file in a ZIP archive.",category:"Organize",icon:Scissors},
{id:"reverse-pages",name:"Reverse PDF pages",description:"Reverse the complete page order of a PDF.",category:"Organize",icon:Files},
{id:"insert-blank-pages",name:"Insert blank pages",description:"Insert blank pages before selected pages while matching their page dimensions.",category:"Organize",icon:FilePlus2},
{id:"page-size",name:"PDF page size checker",description:"Export every page size, dimensions and orientation to CSV.",category:"Organize",icon:FileText},
{id:"page-labels",name:"Add PDF page labels",description:"Add a PDF page-label sequence using decimal, Roman numeral or alphabetic numbering, with an optional prefix.",category:"Organize",icon:FileText},
{id:"split-spreads",name:"Split scanned spreads",description:"Split landscape scans into left/right pages or stacked scans into top/bottom pages.",category:"Organize",icon:Scissors},
{id:"pdf-fonts",name:"PDF font list",description:"List fonts used in selectable PDF text, including page numbers and sample text.",category:"Organize",icon:FileText},
{id:"text-positions",name:"PDF text positions",description:"Export selectable text with page coordinates, dimensions and font resources as JSON.",category:"Convert",icon:FileText},
{id:"split-odd-even",name:"Split odd and even pages",description:"Separate odd-numbered and even-numbered pages into two PDFs.",category:"Organize",icon:Scissors},
{id:"alternate-mix",name:"Alternate & Mix PDFs",description:"Interleave pages from two PDFs, alternating between documents.",category:"Organize",icon:Files},
{id:"editor",name:"Visual PDF editor",description:"Place text and images, draw shapes, add links, cover content and create fillable form fields.",category:"Edit",icon:PenLine},
{id:"fill",name:"Fill PDF forms",description:"Detect and fill interactive form fields in a PDF.",category:"Edit",icon:Check},
{id:"protect",name:"Protect PDF",description:"Encrypt a PDF with an AES-256 open password.",category:"Edit",icon:ShieldCheck},
{id:"unlock",name:"Unlock PDF",description:"Remove a supported PDF password when you know it.",category:"Edit",icon:ShieldCheck},
{id:"ocr",name:"OCR PDF",description:"Recognize English, Hindi and Marathi text in scanned PDFs.",category:"Convert",icon:Search},
{id:"pdf-to-word",name:"PDF to Word",description:"Extract PDF text into an editable DOCX document.",category:"Convert",icon:FileText},
{id:"pdf-to-excel",name:"PDF to Excel",description:"Extract positioned PDF text into spreadsheet columns using layout-based row grouping.",category:"Convert",icon:FileText},
{id:"pdf-to-csv",name:"PDF to CSV",description:"Extract selectable PDF text into a page and line CSV file.",category:"Convert",icon:FileText},
{id:"pdf-to-ppt",name:"PDF to PowerPoint",description:"Convert each PDF page into a slide while preserving its visual appearance.",category:"Convert",icon:FileText},
{id:"pdf-to-tiff",name:"PDF to TIFF",description:"Export each PDF page as an uncompressed RGB TIFF image in a ZIP file.",category:"Convert",icon:ImageIcon},
{id:"repair",name:"Repair PDF",description:"Recover damaged PDF structure with QPDF or rebuild readable pages as raster images.",category:"Organize",icon:WandSparkles},
{id:"deskew",name:"Deskew PDF",description:"Automatically correct small page rotations in scanned documents.",category:"Optimize",icon:Crop},
{id:"html-to-pdf",name:"HTML to PDF",description:"Create a PDF from HTML markup and inline CSS in your browser.",category:"Convert",icon:FileText},
{id:"rename",name:"Rename PDF",description:"Suggest a clean filename from PDF metadata or its first page.",category:"Organize",icon:FileText},
{id:"word-to-pdf",name:"Word to PDF",description:"Convert DOCX paragraphs and table rows into a downloadable PDF.",category:"Convert",icon:FileText},
{id:"excel-to-pdf",name:"Excel to PDF",description:"Convert XLSX or CSV cells into printable PDF pages.",category:"Convert",icon:FileText},
{id:"redact",name:"Secure redaction",description:"Permanently burn a black redaction into a flattened PDF.",category:"Edit",icon:ShieldCheck},
{id:"certificate-sign",name:"Digital certificate signature",description:"Sign a PDF using a PKCS#12 .p12 or .pfx certificate.",category:"Edit",icon:Signature}
];
const groups=["All tools","Organize","Optimize","Edit","Convert","Automate"];
const catalogSections:{title:string;ids:ToolId[]}[]=[
 {title:"AUTOMATE",ids:["workflow"]},
 {title:"MERGE & COMPARE",ids:["merge","alternate-mix","organize","compare"]},
 {title:"SPLIT",ids:["extract","split","split-size","split-text","split-bookmarks","split-half","split-spreads","split-pages","split-odd-even","delete"]},
 {title:"PAGE ORDER",ids:["reverse-pages","insert-blank-pages","page-size","page-labels","pdf-fonts"]},
 {title:"EDIT & SIGN",ids:["editor","edit","fill","sign","certificate-sign","annotate","comment","watermark","metadata","flatten","redact","bates","remove-annotations","remove-links","extract-links","edit-links","replace-link-host","bookmarks"]},
 {title:"COMPRESS & SCANS",ids:["compress","optimize-web","grayscale","ocr"]},
 {title:"SECURITY",ids:["protect","unlock"]},
 {title:"CONVERT FROM PDF",ids:["pdf-to-excel","pdf-to-csv","pdf-to-ppt","pdf-to-tiff","pdf-to-jpg","pdf-to-png","pdf-to-webp","text-positions","pdf-to-word","pdf-to-text","html-to-pdf","info"]},
 {title:"CONVERT TO PDF",ids:["images","word-to-pdf","excel-to-pdf"]},
 {title:"OTHERS",ids:["rotate","flip","n-up","crop","page-numbers","reorder","rename"]}
];
const builtInFontCatalog=[
 {id:"helvetica",name:"Helvetica",family:"Arial, sans-serif",script:"English"},
 {id:"times-roman",name:"Times Roman",family:"Georgia, serif",script:"English"},
 {id:"courier",name:"Courier",family:"monospace",script:"English"},
 {id:"roboto",name:"Roboto",family:"Roboto, sans-serif",script:"English"},
 {id:"montserrat",name:"Montserrat",family:"Montserrat, sans-serif",script:"English"},
 {id:"lato",name:"Lato",family:"Lato, sans-serif",script:"English"},
 {id:"noto-sans-devanagari",name:"Noto Sans Devanagari",family:"Noto Sans Devanagari, sans-serif",script:"Hindi · Marathi · English"},
 {id:"noto-serif-devanagari",name:"Noto Serif Devanagari",family:"Noto Serif Devanagari, serif",script:"Hindi · Marathi · English"},
 {id:"hind",name:"Hind",family:"Hind, sans-serif",script:"Hindi · Marathi · English"},
 {id:"mukta",name:"Mukta",family:"Mukta, sans-serif",script:"Hindi · Marathi · English"},
 {id:"tiro",name:"Tiro Devanagari Hindi",family:"Tiro Devanagari Hindi, serif",script:"Hindi · Marathi · English"},
 {id:"baloo",name:"Baloo 2",family:"Baloo 2, sans-serif",script:"Hindi · Marathi · English"},
 {id:"anek-devanagari",name:"Anek Devanagari",family:"Anek Devanagari, sans-serif",script:"Hindi · Marathi · English"},
 {id:"akshar",name:"Akshar",family:"Akshar, sans-serif",script:"Hindi · Marathi · English"},
 {id:"khand",name:"Khand",family:"Khand, sans-serif",script:"Hindi · Marathi · English"},
 {id:"martel",name:"Martel",family:"Martel, serif",script:"Hindi · Marathi · English"},
 {id:"martel-sans",name:"Martel Sans",family:"Martel Sans, sans-serif",script:"Hindi · Marathi · English"},
 {id:"sarpanch",name:"Sarpanch",family:"Sarpanch, sans-serif",script:"Hindi · Marathi · English"},
 {id:"sarala",name:"Sarala",family:"Sarala, sans-serif",script:"Hindi · Marathi · English"},
 {id:"sahitya",name:"Sahitya",family:"Sahitya, serif",script:"Hindi · Marathi · English"},
 {id:"sumana",name:"Sumana",family:"Sumana, serif",script:"Hindi · Marathi · English"},
 {id:"rozha-one",name:"Rozha One",family:"Rozha One, serif",script:"Hindi · Marathi · English"},
 {id:"yatra-one",name:"Yatra One",family:"Yatra One, serif",script:"Hindi · Marathi · English"},
 {id:"biryani",name:"Biryani",family:"Biryani, sans-serif",script:"Hindi · Marathi · English"}, {id:"gotu",name:"Gotu",family:"Gotu, sans-serif",script:"Hindi · Marathi · English"},
 {id:"kalam",name:"Kalam",family:"Kalam, cursive",script:"Hindi · Marathi · English"},
 {id:"eczar",name:"Eczar",family:"Eczar, serif",script:"Hindi · Marathi · English"},
 {id:"arya",name:"Arya",family:"Arya, sans-serif",script:"Hindi · Marathi · English"}
];
function googleFontLabel(slug:string):string{
 const tokens=["notosans","notoserif","anek","devanagari","sansserif","sans","serif","mono","display","handwriting","script","slab","condensed","rounded","gothic","grotesk","variable","one","pro"];
 let label=slug.toLowerCase();
 for(const token of tokens)label=label.replace(new RegExp(token,"g")," "+token+" ");
 return label.replace(/([a-z])([0-9])/g,"$1 $2").replace(/\s+/g," ").trim().split(" ").map(word=>word?word[0].toUpperCase()+word.slice(1):"").join(" ");
}
const fontCatalog=[...builtInFontCatalog,...googleFontFamilies.map(slug=>({id:"google:"+slug,name:googleFontLabel(slug),family:"sans-serif",script:"Google Fonts · script coverage varies"}))];
function parseRanges(value:string,total:number,keepOrder=false):number[]{
 const result:number[]=[];
 for(const raw of value.split(",")){const part=raw.trim();if(!part)continue;const match=part.match(/^(\d+)\s*-\s*(\d+)$/);
  if(match){let a=Number(match[1]),b=Number(match[2]);const step=a<=b?1:-1;for(let n=a;step>0?n<=b:n>=b;n+=step){if(n<1||n>total)throw Error(`Page range ${part} is outside 1-${total}.`);if(!result.includes(n-1))result.push(n-1);}}
  else if(/^\d+$/.test(part)){const n=Number(part);if(n<1||n>total)throw Error(`Page ${n} is outside 1-${total}.`);if(!result.includes(n-1))result.push(n-1);}
  else throw Error(`Invalid page range: ${part}`);
 }
 return keepOrder?result:result.sort((a,b)=>a-b);
}
const base=(name:string)=>name.replace(/\.pdf$/i,"");
type OrganizedPage = { id:string; index:number; rotation:number; preview:string };

async function loadPdfJs(){
 const pdfjs = await import("pdfjs-dist");
 pdfjs.GlobalWorkerOptions.workerSrc = "/jai/pdf.worker.min.mjs";
 return pdfjs;
}

async function renderPdfPage(file:File,pageNumber:number,scale:number){
 const pdfjs = await loadPdfJs();
 const task = pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 try{
  const pdf = await task.promise;
  try{
   const page = await pdf.getPage(pageNumber);
   const viewport = page.getViewport({scale});
   const canvas = document.createElement("canvas");
   canvas.width = Math.ceil(viewport.width);
   canvas.height = Math.ceil(viewport.height);
   const context = canvas.getContext("2d");
   if(!context) throw new Error("This browser could not create an image canvas.");
   await page.render({canvasContext:context,viewport}).promise;
   return {canvas,dataUrl:canvas.toDataURL("image/jpeg",0.86),viewport};
  }finally{await pdf.destroy();}
 }catch(error){await task.destroy();throw error;}
}

async function createOrganizerPages(file:File):Promise<OrganizedPage[]>{
 const pdfjs = await loadPdfJs();
 const task = pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 try{
  const pdf = await task.promise;
  try{
   if(pdf.numPages>120) throw new Error("This visual organizer currently supports up to 120 pages per file. Use Split PDF for larger documents.");
   const pages:OrganizedPage[]=[];
   for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i);
    const viewport=page.getViewport({scale:0.34});
    const canvas=document.createElement("canvas");
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    const context=canvas.getContext("2d");
    if(!context) throw new Error("This browser could not create page previews.");
    await page.render({canvasContext:context,viewport}).promise;
    pages.push({id:`page-${i}-${Date.now()}`,index:i-1,rotation:0,preview:canvas.toDataURL("image/jpeg",0.78)});
    page.cleanup();
   }
   return pages;
  }finally{await pdf.destroy();}
 }catch(error){await task.destroy();throw error;}
}
const isPngFile=(file:File)=>file.type==="image/png"||/\.png$/i.test(file.name);
const parseHexColor=(value:string)=>{const hex=value.replace("#","");return rgb(parseInt(hex.slice(0,2),16)/255,parseInt(hex.slice(2,4),16)/255,parseInt(hex.slice(4,6),16)/255);};
type EditorTextObject={id:string;page:number;x:number;y:number;text:string;font:string;fontSize:string;color:string;width:string;height:string;bold?:boolean;italic?:boolean;align?:"left"|"center"|"right"};
type EditorGraphicObject={id:string;page:number;x:number;y:number;width:string;height:string;kind:"image"|"signature"|"rectangle"|"ellipse";dataUrl:string;color?:string;name:string};
type EditorSnapshot={placement:{x:number;y:number}|null;width:string;height:string;fontSize:string;textColor:string;text:string;color:string};
type FormFieldState={name:string;type:string;value:string;options:string[]};
const isJpegFile=(file:File)=>file.type==="image/jpeg"||/\.jpe?g$/i.test(file.name);
const isWebpFile=(file:File)=>file.type==="image/webp"||/\.webp$/i.test(file.name);
const isSupportedImage=(file:File)=>isPngFile(file)||isJpegFile(file)||isWebpFile(file);
async function embedImageFile(pdfDocument:PDFDocument,file:File):Promise<any>{
 const bytes=await file.arrayBuffer();
 if(isPngFile(file))return pdfDocument.embedPng(bytes);
 if(isJpegFile(file))return pdfDocument.embedJpg(bytes);
 if(!isWebpFile(file))throw Error("Choose a PNG, JPG or WebP image.");
 if(typeof createImageBitmap!=="function")throw Error("This browser cannot decode WebP images. Convert the image to PNG or JPG and try again.");
 const bitmap=await createImageBitmap(file),canvas=document.createElement("canvas");
 canvas.width=bitmap.width;canvas.height=bitmap.height;
 const context=canvas.getContext("2d");if(!context){bitmap.close();throw Error("Could not create an image conversion canvas.");}
 context.drawImage(bitmap,0,0);bitmap.close();
 const png=await new Promise<ArrayBuffer>((resolve,reject)=>canvas.toBlob(blob=>blob?blob.arrayBuffer().then(resolve):reject(Error("Could not convert the WebP image.")),"image/png"));
 return pdfDocument.embedPng(png);
}


function estimateSkewAngle(source:HTMLCanvasElement):number{
 const sample=document.createElement("canvas"),scale=Math.min(1,600/source.width);
 sample.width=Math.max(1,Math.round(source.width*scale));sample.height=Math.max(1,Math.round(source.height*scale));
 const baseCtx=sample.getContext("2d");if(!baseCtx)return 0;baseCtx.drawImage(source,0,0,sample.width,sample.height);
 const pixels=baseCtx.getImageData(0,0,sample.width,sample.height).data;
 let bestAngle=0,bestScore=-Infinity;
 for(let angle=-4;angle<=4.001;angle+=0.5){
  const rad=angle*Math.PI/180,w=Math.ceil(sample.width*Math.abs(Math.cos(rad))+sample.height*Math.abs(Math.sin(rad))),h=Math.ceil(sample.height*Math.abs(Math.cos(rad))+sample.width*Math.abs(Math.sin(rad)));
  const rotated=document.createElement("canvas");rotated.width=w;rotated.height=h;const ctx=rotated.getContext("2d");if(!ctx)continue;ctx.translate(w/2,h/2);ctx.rotate(rad);ctx.drawImage(sample,-sample.width/2,-sample.height/2);
  const data=ctx.getImageData(0,0,w,h).data,hist=new Float64Array(h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x+=2){const i=(y*w+x)*4;if(data[i]<150&&data[i+1]<150&&data[i+2]<150)hist[y]++;}
  let mean=0;for(let index=0;index<h;index++)mean+=hist[index];mean/=h;let score=0;for(let index=0;index<h;index++){const d=hist[index]-mean;score+=d*d;}score/=h;
  if(score>bestScore){bestScore=score;bestAngle=angle;}
 }
 return bestAngle;
}

function encodeTiff(canvas:HTMLCanvasElement):Uint8Array{
 const width=canvas.width,height=canvas.height,rgba=canvas.getContext("2d")?.getImageData(0,0,width,height).data;
 if(!rgba)throw Error("Could not read rendered page pixels.");
 const ifdOffset=8,bitsOffset=146,xresOffset=152,yresOffset=160,pixelsOffset=168,pixelBytes=width*height*3; const buffer=new ArrayBuffer(pixelsOffset+pixelBytes),view=new DataView(buffer),bytes=new Uint8Array(buffer);
 bytes[0]=0x49;bytes[1]=0x49;view.setUint16(2,42,true);view.setUint32(4,ifdOffset,true);view.setUint16(ifdOffset,10,true);
 const entries:[number,number,number,number][]=[
 [256,4,1,width],[257,4,1,height],[258,3,3,bitsOffset],[259,3,1,1],[262,3,1,2],
 [273,4,1,pixelsOffset],[277,3,1,3],[278,4,1,height],[279,4,1,pixelBytes],[282,5,1,xresOffset]
 ];
 const yresEntry=[283,5,1,yresOffset] as [number,number,number,number];
 entries.push(yresEntry);
 view.setUint16(ifdOffset,11,true);
 entries.forEach(([tag,type,count,value],i)=>{const o=ifdOffset+2+i*12;view.setUint16(o,tag,true);view.setUint16(o+2,type,true);view.setUint32(o+4,count,true);if(type===3&&count===1)view.setUint16(o+8,value,true);else view.setUint32(o+8,value,true);});
 view.setUint32(ifdOffset+2+entries.length*12,0,true);
 [8,8,8].forEach((v,i)=>view.setUint16(bitsOffset+i*2,v,true));
 view.setUint32(xresOffset,300,true);view.setUint32(xresOffset+4,1,true);view.setUint32(yresOffset,300,true);view.setUint32(yresOffset+4,1,true);
 for(let src=0,dst=pixelsOffset;src<rgba.length;src+=4){bytes[dst++]=rgba[src];bytes[dst++]=rgba[src+1];bytes[dst++]=rgba[src+2];}
 return bytes;
}

async function download(bytes:Uint8Array,name:string,type="application/pdf"){
 const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type}));
 const link=document.createElement("a");link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function SignaturePad({onChange}:{onChange:(value:string)=>void}){
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const drawingRef=useRef(false);
 function point(event:React.PointerEvent<HTMLCanvasElement>){
  const canvas=canvasRef.current;if(!canvas)return null;
  const rect=canvas.getBoundingClientRect();
  return{x:(event.clientX-rect.left)*canvas.width/rect.width,y:(event.clientY-rect.top)*canvas.height/rect.height};
 }
 function start(event:React.PointerEvent<HTMLCanvasElement>){
  const canvas=canvasRef.current,ctx=canvas?.getContext("2d"),p=point(event);if(!canvas||!ctx||!p)return;
  drawingRef.current=true;canvas.setPointerCapture(event.pointerId);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineCap="round";ctx.lineJoin="round";ctx.lineWidth=3;ctx.strokeStyle="#18243a";
 }
 function move(event:React.PointerEvent<HTMLCanvasElement>){
  if(!drawingRef.current)return;const ctx=canvasRef.current?.getContext("2d"),p=point(event);if(!ctx||!p)return;
  ctx.lineTo(p.x,p.y);ctx.stroke();
 }
 function finish(){
  const canvas=canvasRef.current;if(!canvas||!drawingRef.current)return;drawingRef.current=false;onChange(canvas.toDataURL("image/png"));
 }
 function clear(){const canvas=canvasRef.current;if(!canvas)return;canvas.getContext("2d")?.clearRect(0,0,canvas.width,canvas.height);onChange("");}
 return <div className="signature-pad"><div className="signature-pad-head"><b>Draw your signature</b><button type="button" className="secondary-action" onClick={clear}>Clear</button></div><canvas ref={canvasRef} width={720} height={180} aria-label="Draw signature here" onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}/><small>Use your mouse, finger or stylus. Your signature stays in this browser.</small></div>;
}

export default function Home(){
 const [darkMode,setDarkMode]=useState(true);
 useEffect(()=>{const saved=window.localStorage.getItem("pdfly-theme");const enabled=saved?saved==="dark":true;setDarkMode(enabled);document.documentElement.dataset.theme=enabled?"dark":"light";},[]);
 useEffect(()=>{document.documentElement.dataset.theme=darkMode?"dark":"light";window.localStorage.setItem("pdfly-theme",darkMode?"dark":"light");},[darkMode]);
 const [installPrompt,setInstallPrompt]=useState<any>(null),[installed,setInstalled]=useState(false);
  useEffect(()=>{
   const onPrompt=(event:Event)=>{event.preventDefault();setInstallPrompt(event);};
   const onInstalled=()=>{setInstalled(true);setInstallPrompt(null);};
   setInstalled(window.matchMedia("(display-mode: standalone)").matches||(navigator as Navigator&{standalone?:boolean}).standalone===true);
   window.addEventListener("beforeinstallprompt",onPrompt);
   window.addEventListener("appinstalled",onInstalled);
   if("serviceWorker" in navigator){navigator.serviceWorker.register("/jai/sw.js",{scope:"/jai/"}).then(async()=>{const registration=await navigator.serviceWorker.ready;const urls=performance.getEntriesByType("resource").map(entry=>entry.name).filter(url=>url.startsWith(window.location.origin+"/jai/_next/static/"));registration.active?.postMessage({type:"CACHE_URLS",urls});}).catch(error=>console.error("Service worker registration failed:",error));}
   return()=>{window.removeEventListener("beforeinstallprompt",onPrompt);window.removeEventListener("appinstalled",onInstalled);};
  },[]);
  async function installPdfly(){if(!installPrompt){setNotice("To install PDFly on Windows, open this site in Microsoft Edge or Chrome, then choose Install PDFly from the browser menu (⋯).");return;}installPrompt.prompt();const choice=await installPrompt.userChoice;if(choice?.outcome==="accepted")setInstallPrompt(null);}
 const [showMoreEditorTools,setShowMoreEditorTools]=useState(false),[workflowSteps,setWorkflowSteps]=useState<Array<{id:number;action:string;value:string}>>([]),[mergeFileNames,setMergeFileNames]=useState(false),[mergeCreateBookmarks,setMergeCreateBookmarks]=useState(false),[mergeCreateContents,setMergeCreateContents]=useState(false),[mergeFlattenForms,setMergeFlattenForms]=useState(true),[alternateStart,setAlternateStart]=useState<AlternateStart>("first"),[mergeCoverTitle,setMergeCoverTitle]=useState(""),[mergePageRanges,setMergePageRanges]=useState<Record<string,string>>({});
 const [active,setActive]=useState<ToolId|"home">("home"),[category,setCategory]=useState("All tools"),[files,setFiles]=useState<File[]>([]),[search,setSearch]=useState(""),[range,setRange]=useState("1-2"),[rotation,setRotation]=useState("90"),[rotationRange,setRotationRange]=useState("all"),[pageLabelStyle,setPageLabelStyle]=useState("D"),[splitSpreadAxis,setSplitSpreadAxis]=useState("vertical"),[flipDirection,setFlipDirection]=useState<"horizontal"|"vertical">("horizontal"),[pageLabelPrefix,setPageLabelPrefix]=useState(""),[pageLabelStart,setPageLabelStart]=useState("1"),[blankBefore,setBlankBefore]=useState("1"),[watermark,setWatermark]=useState("Jai PDF Tools"),[pageNumberFormat,setPageNumberFormat]=useState("{page} / {pages}"),[pageNumberPosition,setPageNumberPosition]=useState("bottom-center"),[pageNumberStart,setPageNumberStart]=useState("1"),[pageNumberFontSize,setPageNumberFontSize]=useState("10"),[watermarkImageMode,setWatermarkImageMode]=useState(false),[watermarkImageFile,setWatermarkImageFile]=useState<File|null>(null),[watermarkImageScale,setWatermarkImageScale]=useState("0.35"),[title,setTitle]=useState(""),[author,setAuthor]=useState(""),[subject,setSubject]=useState(""),[editText,setEditText]=useState(""),[signature,setSignature]=useState(""),[commentText,setCommentText]=useState(""),[commentAuthor,setCommentAuthor]=useState(""),[targetPage,setTargetPage]=useState("1"),[fontSize,setFontSize]=useState("18"),[cropMargin,setCropMargin]=useState("24"),[cropRange,setCropRange]=useState("all"),[markX,setMarkX]=useState("50"),[markY,setMarkY]=useState("50"),[markWidth,setMarkWidth]=useState("180"),[markHeight,setMarkHeight]=useState("48"),[organizedPages,setOrganizedPages]=useState<OrganizedPage[]>([]),[pageHistory,setPageHistory]=useState<OrganizedPage[][]>([]),[pageRedoHistory,setPageRedoHistory]=useState<OrganizedPage[][]>([]),[dragPageId,setDragPageId]=useState<string|null>(null),[organizeLoading,setOrganizeLoading]=useState(false),[jpgScale,setJpgScale]=useState("1.5"),[webpQuality,setWebpQuality]=useState("0.82"),[editorPage,setEditorPage]=useState(1),[editorPageCount,setEditorPageCount]=useState(0),[editorPreview,setEditorPreview]=useState(""),[pdfTextItems,setPdfTextItems]=useState<any[]>([]),[selectedPdfTextItem,setSelectedPdfTextItem]=useState<any|null>(null),[editorPlacement,setEditorPlacement]=useState<{x:number;y:number}|null>(null),[editorPlacementUndo,setEditorPlacementUndo]=useState<EditorSnapshot[]>([]),[editorPlacementRedo,setEditorPlacementRedo]=useState<EditorSnapshot[]>([]), [editorTextObjects,setEditorTextObjects]=useState<EditorTextObject[]>([]),[editorTextObjectUndo,setEditorTextObjectUndo]=useState<EditorTextObject[][]>([]),[editorTextObjectRedo,setEditorTextObjectRedo]=useState<EditorTextObject[][]>([]),[editorGraphicObjects,setEditorGraphicObjects]=useState<EditorGraphicObject[]>([]),[editorGraphicObjectUndo,setEditorGraphicObjectUndo]=useState<EditorGraphicObject[][]>([]),[editorGraphicObjectRedo,setEditorGraphicObjectRedo]=useState<EditorGraphicObject[][]>([]),[activeGraphicObjectId,setActiveGraphicObjectId]=useState<string|null>(null),[activeTextObjectId,setActiveTextObjectId]=useState<string|null>(null), [selectedGraphicObjectIds,setSelectedGraphicObjectIds]=useState<string[]>([]),[selectedTextObjectIds,setSelectedTextObjectIds]=useState<string[]>([]),[editorPreviewLoading,setEditorPreviewLoading]=useState(false),[editorMode,setEditorMode]=useState("text"),[editorZoom,setEditorZoom]=useState(1),[editorText,setEditorText]=useState(""),[signatureImage,setSignatureImage]=useState(""),[editorFontSize,setEditorFontSize]=useState("18"),[editorTextAlign,setEditorTextAlign]=useState<"left"|"center"|"right">("left"),[editorBackgroundColor,setEditorBackgroundColor]=useState("#ffffff"),[editorBold,setEditorBold]=useState(false),[editorItalic,setEditorItalic]=useState(false),[editorBoldChanged,setEditorBoldChanged]=useState(false),[editorItalicChanged,setEditorItalicChanged]=useState(false),[editorFontChanged,setEditorFontChanged]=useState(false),[editorFontSizeChanged,setEditorFontSizeChanged]=useState(false),[editorTextColorChanged,setEditorTextColorChanged]=useState(false),[autoMatchPdfStyle,setAutoMatchPdfStyle]=useState(true),[detectedPdfStyle,setDetectedPdfStyle]=useState<{font:string;size:number}|null>(null),[editorImage,setEditorImage]=useState<File|null>(null),[editorColor,setEditorColor]=useState("#fff176"),[editorTextColor,setEditorTextColor]=useState("#1f2937"),[editorWidth,setEditorWidth]=useState("160"),[editorHeight,setEditorHeight]=useState("48"),[editorLink,setEditorLink]=useState("https://"),[editorLinkType,setEditorLinkType]=useState<"web"|"email"|"phone"|"page">("web"),[editorLinkPage,setEditorLinkPage]=useState("1"),[formFields,setFormFields]=useState<FormFieldState[]>([]),[formLoading,setFormLoading]=useState(false),[editorFont,setEditorFont]=useState("noto-sans-devanagari"),[fontSearch,setFontSearch]=useState(""),[googleFontPreviewName,setGoogleFontPreviewName]=useState(""),[googleFontPreviewScript,setGoogleFontPreviewScript]=useState(""),[customFontFile,setCustomFontFile]=useState<File|null>(null),[customFontPreview,setCustomFontPreview]=useState(false),[compressScale,setCompressScale]=useState("1"),[compressQuality,setCompressQuality]=useState("0.62"),[compressMode,setCompressMode]=useState<"preserve"|"raster">("preserve"),[repairMode,setRepairMode]=useState<"structural"|"raster">("structural"),[password,setPassword]=useState(""),[passwordConfirm,setPasswordConfirm]=useState(""),[ocrLanguage,setOcrLanguage]=useState("eng+hin+mar"),[certificateFile,setCertificateFile]=useState<File|null>(null),[certificatePassphrase,setCertificatePassphrase]=useState(""),[signerName,setSignerName]=useState(""),[signReason,setSignReason]=useState(""),[processProgress,setProcessProgress]=useState(0),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[splitMaxMb,setSplitMaxMb]=useState("10"),[splitPhrase,setSplitPhrase]=useState("Chapter"),[batesPrefix,setBatesPrefix]=useState("JAI"),[batesStart,setBatesStart]=useState("1"),[bookmarkLines,setBookmarkLines]=useState("1|Introduction\n2|Details"),[formFieldType,setFormFieldType]=useState("text"),[formFieldOptions,setFormFieldOptions]=useState("Option 1, Option 2, Option 3"),[htmlSource,setHtmlSource]=useState("<h1>Hello from Jai</h1>\\n<p>Create a PDF from your HTML content.</p>"),[resizePreset,setResizePreset]=useState("a4"),[resizeWidth,setResizeWidth]=useState("595.28"),[resizeHeight,setResizeHeight]=useState("841.89"),[resizeRange,setResizeRange]=useState("all"),[headerText,setHeaderText]=useState(""),[footerText,setFooterText]=useState(""),[headerFontSize,setHeaderFontSize]=useState("9"),[findQuery,setFindQuery]=useState(""),[findResults,setFindResults]=useState<Array<{page:number;excerpt:string;matches:number}>>([]);
 const [keywords,setKeywords]=useState("");
 const [pdfHyperlinks,setPdfHyperlinks]=useState<ReturnType<typeof listPdfHyperlinks>>([]),[selectedPdfHyperlink,setSelectedPdfHyperlink]=useState(-1),[replacementLinkUrl,setReplacementLinkUrl]=useState(""),[replacementLinkType,setReplacementLinkType]=useState<"web"|"email"|"phone"|"page">("web"),[replacementLinkPage,setReplacementLinkPage]=useState("1"),[oldLinkHost,setOldLinkHost]=useState(""),[newLinkHost,setNewLinkHost]=useState("");
 const [creator,setCreator]=useState("");
 const [annotationRemovalCategory,setAnnotationRemovalCategory]=useState<"all"|PdfAnnotationCategory>("all");
  const [editorInkStrokes,setEditorInkStrokes]=useState<PdfInkPoint[][]>([]),[editorInkCurrentStroke,setEditorInkCurrentStroke]=useState<PdfInkPoint[]>([]),[editorInkColor,setEditorInkColor]=useState("#202124"),[editorInkWidth,setEditorInkWidth]=useState("2.5");
 const fileRef=useRef<HTMLInputElement>(null);
 const imageRef=useRef<HTMLInputElement>(null); const editorOverlayDragRef=useRef<{mode:"move"|"resize";pointerX:number;pointerY:number;originX:number;originY:number;originWidth:number;originHeight:number;scale:number}|null>(null);
 const certificateRef=useRef<HTMLInputElement>(null);
 const watermarkImageRef=useRef<HTMLInputElement>(null);
 const customFontRef=useRef<HTMLInputElement>(null);
 const editorViewportRef=useRef<any>(null);
 const editorPreviewImageRef=useRef<HTMLImageElement>(null);
 const editorInkDrawingRef=useRef(false);
 const editorInkPointsRef=useRef<PdfInkPoint[]>([]);

 useEffect(()=>{
  if(active!=="edit-links"||!files[0]){setPdfHyperlinks([]);setSelectedPdfHyperlink(-1);setReplacementLinkUrl("");return;}
  let cancelled=false;
  (async()=>{try{const doc=await PDFDocument.load(await files[0].arrayBuffer());const links=listPdfHyperlinks(doc);if(!cancelled){setPdfHyperlinks(links);const firstWebLink=links.findIndex(link=>link.kind==="web");setSelectedPdfHyperlink(firstWebLink);setReplacementLinkUrl(firstWebLink>=0?links[firstWebLink].url||"": "");}}catch{if(!cancelled){setPdfHyperlinks([]);setSelectedPdfHyperlink(-1);setNotice("Could not inspect hyperlinks in this PDF.");}}})();
  return()=>{cancelled=true;};
 },[active,files]);

 useEffect(()=>{
  if(!editorFont.startsWith("google:")){setGoogleFontPreviewName("");setGoogleFontPreviewScript("");return;}
  let cancelled=false;
  let stylesheet:HTMLLinkElement|undefined;
  const slug=editorFont.slice("google:".length);
  fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/"+slug+"/METADATA.pb").then(response=>{
   if(!response.ok)throw new Error("Font metadata is not available.");
   return response.text();
  }).then(metadata=>{
   if(cancelled)return;
   const familyName=metadata.match(/^name:\s*"([^"]+)"/m)?.[1];
   if(!familyName)throw new Error("Font family name could not be read.");
   const subsets:string[]=[];
   const subsetPattern=/^subsets:\s*"([^"]+)"/gm;
   let subsetMatch:RegExpExecArray|null;
   while((subsetMatch=subsetPattern.exec(metadata))!==null)subsets.push(subsetMatch[1]);
   const supported=[subsets.includes("latin")?"Latin":null,subsets.includes("devanagari")?"Devanagari (Hindi / Marathi)":null].filter(Boolean);
   setGoogleFontPreviewName(familyName);
   setGoogleFontPreviewScript(supported.length?supported.join(" + "):"Other scripts; check glyph coverage");
   const query=new URLSearchParams({family:familyName,display:"swap"});
   stylesheet=document.createElement("link");stylesheet.rel="stylesheet";stylesheet.href="https://fonts.googleapis.com/css2?"+query.toString();
   document.head.appendChild(stylesheet);
  }).catch(()=>{if(!cancelled){setGoogleFontPreviewName("");setGoogleFontPreviewScript("Preview unavailable; check glyph coverage.");}});
  return()=>{cancelled=true;stylesheet?.remove();};
 },[editorFont]);

 useEffect(()=>{
  if(!customFontFile){setCustomFontPreview(false);return;}
  const objectUrl=URL.createObjectURL(customFontFile);
  const face=new FontFace("JaiCustomFont","url("+JSON.stringify(objectUrl)+")");
  let mounted=true;
  face.load().then(loaded=>{if(mounted){document.fonts.add(loaded);setCustomFontPreview(true);}}).catch(()=>{if(mounted)setCustomFontPreview(false);});
  return()=>{mounted=false;document.fonts.delete(face);URL.revokeObjectURL(objectUrl);};
 },[customFontFile]);

 useEffect(()=>{
  if(active!=="editor"||!files[0]){setPdfTextItems([]);setSelectedPdfTextItem(null);return;}
  let cancelled=false;
  (async()=>{let task:any=null,pdf:any=null;try{
   const pdfjs=await loadPdfJs();
   task=pdfjs.getDocument({data:await files[0].arrayBuffer(),isEvalSupported:false});
   pdf=await task.promise;
   const page=await pdf.getPage(editorPage);
   const content=await page.getTextContent();
   const viewport=page.getViewport({scale:1});
   const lines=groupPdfTextLines(content.items as any[],content.styles as any,viewport);
   if(!cancelled)setPdfTextItems(lines);
  }catch{if(!cancelled)setPdfTextItems([]);}finally{if(pdf)await pdf.destroy();else if(task)await task.destroy();}})();
  return()=>{cancelled=true;};
 },[active,files,editorPage]);
 useEffect(()=>{
  if(!["editor","redact"].includes(active)||!files[0])return;
  let cancelled=false;
  setEditorPreviewLoading(true);
  renderPdfPage(files[0],editorPage,1).then(async result=>{
   if(cancelled)return;
   editorViewportRef.current=result.viewport;
   setEditorPreview(result.dataUrl);
   const doc=await PDFDocument.load(await files[0].arrayBuffer());
   if(!cancelled)setEditorPageCount(doc.getPageCount());
  }).catch(error=>{if(!cancelled)setNotice(error instanceof Error?error.message:"Could not render this PDF page.");})
   .finally(()=>{if(!cancelled)setEditorPreviewLoading(false);});
  return()=>{cancelled=true;};
 },[active,files,editorPage]);
 useEffect(()=>{
  if(active!=="editor"||!["text","replace"].includes(editorMode)||!files[0]||!editorPlacement||(editorMode==="text"&&!autoMatchPdfStyle))return;
  let cancelled=false;
  (async()=>{
   let task:any=null,pdf:any=null;
   try{
    const pdfjs=await loadPdfJs();
    task=pdfjs.getDocument({data:await files[0].arrayBuffer(),isEvalSupported:false});
    pdf=await task.promise;
    const page=await pdf.getPage(editorPage);
    const content=await page.getTextContent();
    let nearest:any=null,nearestDistance=Infinity;
    for(const item of content.items as any[]){
     if(!item.str?.trim()||!item.transform)continue;
     const x=Number(item.transform[4]),y=Number(item.transform[5]);
     const size=Math.max(6,Math.min(96,Math.hypot(Number(item.transform[2])||0,Number(item.transform[3])||0)));
     const itemWidth=Math.max(0,Number(item.width)||0);
     const itemHeight=Math.max(size,Number(item.height)||size);
     const dx=editorPlacement.x<x?x-editorPlacement.x:editorPlacement.x>x+itemWidth?editorPlacement.x-(x+itemWidth):0;
     const dy=Math.max(0,Math.abs(editorPlacement.y-y)-itemHeight);
     const distance=Math.hypot(dx,dy);
     if(distance<nearestDistance){nearestDistance=distance;nearest={item,size};}
    }
    if(cancelled)return;
    setDetectedPdfStyle(null);
    if(!nearest||nearestDistance>Math.max(24,nearest.size*2.5))return;
    const fontName=String(nearest.item.fontName||"");
    const style=(content.styles as Record<string,{fontFamily?:string}>)[fontName];
    const family=style?.fontFamily||fontName||"Unknown";
    setDetectedPdfStyle({font:family,size:Math.round(nearest.size*10)/10});
    setEditorFontSize(String(Math.max(6,Math.min(96,Math.round(nearest.size)))));
    if(editorMode==="replace"){
     setEditorText(String(nearest.item.str||""));
     setEditorWidth(String(Math.max(24,Math.min(720,Math.ceil(Number(nearest.item.width)||String(nearest.item.str||"").length*nearest.size*.52)))));
     setEditorHeight(String(Math.max(12,Math.min(120,Math.ceil(Number(nearest.item.height)||nearest.size*1.5)))));
    }
    const normalized=family.toLowerCase().replace(/[^a-z0-9]/g,"");
    const candidate=fontCatalog.find(font=>{
     const name=(font.name+" "+font.family+" "+font.id).toLowerCase().replace(/[^a-z0-9]/g,"");
     return normalized.length>3&&(name.includes(normalized)||normalized.includes(name));
    });
    if(candidate)setEditorFont(candidate.id);
   }catch(error){if(!cancelled)setDetectedPdfStyle(null);}finally{if(pdf)await pdf.destroy();else if(task)await task.destroy();}
  })();
  return()=>{cancelled=true;};
 },[active,editorMode,files,editorPage,editorPlacement,autoMatchPdfStyle]);

 const selected=tools.find(t=>t.id===active);
 const visible=useMemo(()=>tools.filter(t=>(category==="All tools"||t.category===category)&&(`${t.name} ${t.description}`.toLowerCase().includes(search.toLowerCase()))),[category,search]);
 async function choose(incoming:FileList|null){
  if(!incoming)return;
  const accepted=Array.from(incoming).filter(f=>{
   const name=f.name.toLowerCase();
   if(active==="images")return isSupportedImage(f);
   if(active==="merge")return isSupportedImage(f)||f.type==="application/pdf"||/\.pdf$/i.test(name);
   if(active==="word-to-pdf")return name.endsWith(".docx");
   if(active==="excel-to-pdf")return name.endsWith(".xlsx")||name.endsWith(".csv");
   return f.type==="application/pdf"||/\.pdf$/i.test(name);
  });
  if(!accepted.length){
   setNotice(active==="images"?"Choose JPG, PNG or WebP images.":active==="merge"?"Choose PDF, JPG, PNG or WebP files.":active==="word-to-pdf"?"Choose a DOCX Word file.":active==="excel-to-pdf"?"Choose an XLSX or CSV file.":"Choose a PDF file.");return;
  }
  const chosen=active==="merge"||active==="images"||active==="alternate-mix"||active==="compare"?accepted:accepted.slice(0,1);
  setFiles(prev=>active==="merge"||active==="images"||active==="alternate-mix"||active==="compare"?[...prev,...chosen].slice(0,active==="compare"?2:undefined):chosen);
  setNotice("");
  if(active==="organize"){setOrganizedPages([]);setPageHistory([]);setOrganizeLoading(true);try{const previews=await createOrganizerPages(chosen[0]);setOrganizedPages(previews);setPageHistory([]);setPageRedoHistory([]);}catch(e){setNotice(e instanceof Error?e.message:"Could not preview this PDF.");}finally{setOrganizeLoading(false);}}
  if(active==="fill"){
   setFormLoading(true);setFormFields([]);   try{
    const doc=await PDFDocument.load(await chosen[0].arrayBuffer());
    const fields=doc.getForm().getFields().map((field:any)=>{
     const type=field.constructor.name;let value="";let options:string[]=[];
     try{
      if(type==="PDFTextField")value=field.getText()||"";
      else if(type==="PDFCheckBox")value=field.isChecked()?"true":"false";
      else if(type==="PDFDropdown"||type==="PDFRadioGroup"||type==="PDFOptionList"){const selected=field.getSelected?.();value=Array.isArray(selected)?selected.join(", "):(selected||"");options=field.getOptions?.()||[];}
     }catch{}
     return{name:field.getName(),type,value,options};
    });
    setFormFields(fields);setNotice(fields.length?fields.length+" interactive fields detected.":"No interactive form fields were found. Scanned or flat PDFs can’t be filled as native forms.");
   }catch(e){setNotice(e instanceof Error?e.message:"Could not inspect this PDF’s form fields.");}
   finally{setFormLoading(false);}
  }
 }
 function savePageChange(next:OrganizedPage[]){setPageHistory(prev=>[...prev.slice(-49),organizedPages]);setPageRedoHistory([]);setOrganizedPages(next);}
 function moveOrganizedPage(fromId:string,toIndex:number){const from=organizedPages.findIndex(p=>p.id===fromId);if(from<0||toIndex<0||toIndex>=organizedPages.length||from===toIndex)return;const next=[...organizedPages];const [item]=next.splice(from,1);next.splice(toIndex,0,item);savePageChange(next);}
 function rotateOrganizedPage(id:string){savePageChange(organizedPages.map(p=>p.id===id?{...p,rotation:(p.rotation+90)%360}:p));}
 function deleteOrganizedPage(id:string){if(organizedPages.length<=1){setNotice("A PDF must contain at least one page.");return;}savePageChange(organizedPages.filter(p=>p.id!==id));}
 function duplicateOrganizedPage(id:string){const index=organizedPages.findIndex(p=>p.id===id);if(index<0)return;const source=organizedPages[index];const duplicate={...source,id:`${source.id}-copy-${Date.now()}`};const next=[...organizedPages];next.splice(index+1,0,duplicate);savePageChange(next);setNotice("");}
 function undoPageChange(){const previous=pageHistory[pageHistory.length-1];if(!previous)return;setPageRedoHistory(history=>[...history,organizedPages]);setOrganizedPages(previous);setPageHistory(history=>history.slice(0,-1));setNotice("");}
 function redoPageChange(){const next=pageRedoHistory[pageRedoHistory.length-1];if(!next)return;setPageHistory(history=>[...history,organizedPages]);setOrganizedPages(next);setPageRedoHistory(history=>history.slice(0,-1));setNotice("");}
 function pushTextObjectHistory(){setEditorTextObjectUndo(history=>[...history.slice(-29),editorTextObjects]);setEditorTextObjectRedo([]);}
 function saveCurrentTextObject(){if(editorMode!=="text"||!editorPlacement||!editorText.trim()){setNotice("Place the text and enter its content before adding another text object.");return;}pushTextObjectHistory();const item:EditorTextObject={id:"text-"+Date.now()+"-"+Math.random().toString(36).slice(2,7),page:editorPage,x:editorPlacement.x,y:editorPlacement.y,text:editorText,font:editorFont,fontSize:editorFontSize,color:editorTextColor,width:editorWidth,height:editorHeight,bold:editorBold,italic:editorItalic,align:editorTextAlign};if(activeTextObjectId){setEditorTextObjects(items=>items.map(existing=>existing.id===activeTextObjectId?{...item,id:activeTextObjectId}:existing));}else{setEditorTextObjects(items=>[...items,item]);}setActiveTextObjectId(null);setEditorPlacement(null);setEditorText("");setNotice("Text object saved. Add another object or apply all text objects to the PDF.");}
 function undoTextObjectChange(){const previous=editorTextObjectUndo[editorTextObjectUndo.length-1];if(!previous)return;setEditorTextObjectRedo(history=>[...history,editorTextObjects]);setEditorTextObjects(previous);setEditorTextObjectUndo(history=>history.slice(0,-1));setActiveTextObjectId(null);setEditorPlacement(null);setEditorText("");}
 function redoTextObjectChange(){const next=editorTextObjectRedo[editorTextObjectRedo.length-1];if(!next)return;setEditorTextObjectUndo(history=>[...history,editorTextObjects]);setEditorTextObjects(next);setEditorTextObjectRedo(history=>history.slice(0,-1));setActiveTextObjectId(null);setEditorPlacement(null);setEditorText("");}
 function toggleTextObjectSelection(item:EditorTextObject){const selection=togglePageScopedEditorSelection(item,selectedTextObjectIds,selectedGraphicObjectIds,editorTextObjects,editorGraphicObjects);const next=selection.selectedIds,currentGraphicIds=selection.otherSelectedIds;const activeItem=editorTextObjects.find(existing=>existing.id===(next.includes(item.id)?item.id:next[next.length-1]));if(activeItem)selectTextObject(activeItem,true);else if(currentGraphicIds.length){const remaining=editorGraphicObjects.find(existing=>existing.id===currentGraphicIds[currentGraphicIds.length-1]);if(remaining)void selectGraphicObject(remaining,true);}else{setActiveTextObjectId(null);setEditorPlacement(null);setEditorText("");}setSelectedTextObjectIds(next);setSelectedGraphicObjectIds(currentGraphicIds);const count=next.length+currentGraphicIds.length;if(count>1)setNotice(count+" text and graphic objects selected. Arrow keys move the group; Delete removes it; alignment applies to the full group.");}
 function toggleGraphicObjectSelection(item:EditorGraphicObject){const selection=togglePageScopedEditorSelection(item,selectedGraphicObjectIds,selectedTextObjectIds,editorGraphicObjects,editorTextObjects);const next=selection.selectedIds,currentTextIds=selection.otherSelectedIds;const activeItem=editorGraphicObjects.find(existing=>existing.id===(next.includes(item.id)?item.id:next[next.length-1]));if(activeItem)void selectGraphicObject(activeItem,true);else if(currentTextIds.length){const remaining=editorTextObjects.find(existing=>existing.id===currentTextIds[currentTextIds.length-1]);if(remaining)selectTextObject(remaining,true);}else{setActiveGraphicObjectId(null);setEditorPlacement(null);}setSelectedGraphicObjectIds(next);setSelectedTextObjectIds(currentTextIds);const count=next.length+currentTextIds.length;if(count>1)setNotice(count+" text and graphic objects selected. Arrow keys move the group; Delete removes it; alignment applies to the full group.");}
 function selectTextObject(item:EditorTextObject,preserveGroup=false){if(!preserveGroup)setSelectedGraphicObjectIds([]);setSelectedTextObjectIds([item.id]);setEditorMode("text");setActiveGraphicObjectId(null);setActiveTextObjectId(item.id);setEditorPage(item.page);setEditorPlacement({x:item.x,y:item.y});setEditorText(item.text);setEditorFont(item.font);setEditorFontSize(item.fontSize);setEditorTextColor(item.color);setEditorWidth(item.width);setEditorHeight(item.height);setEditorBold(Boolean(item.bold));setEditorItalic(Boolean(item.italic));setEditorTextAlign(item.align||"left");}
 function removeTextObject(id:string){pushTextObjectHistory();setEditorTextObjects(items=>items.filter(item=>item.id!==id));if(activeTextObjectId===id){setActiveTextObjectId(null);setEditorPlacement(null);setEditorText("");}}
  useEffect(()=>{const selected=[...selectedTextObjectIds.map(id=>editorTextObjects.find(item=>item.id===id)),...selectedGraphicObjectIds.map(id=>editorGraphicObjects.find(item=>item.id===id))].filter((item):item is EditorTextObject|EditorGraphicObject=>Boolean(item));if(selected.some(item=>item.page!==editorPage)){setSelectedTextObjectIds([]);setSelectedGraphicObjectIds([]);setActiveTextObjectId(null);setActiveGraphicObjectId(null);setEditorPlacement(null);setEditorText("");}},[editorPage,selectedTextObjectIds,selectedGraphicObjectIds,editorTextObjects,editorGraphicObjects]);
 useEffect(()=>{
  if(active!=="editor")return;
  const onKeyDown=(event:KeyboardEvent)=>{
   const target=event.target as HTMLElement|null;
   if(target?.isContentEditable||target?.closest("input,textarea,select,[contenteditable='true']"))return;
   const graphics=selectedGraphicObjectIds.map(id=>editorGraphicObjects.find(item=>item.id===id)).filter((item):item is EditorGraphicObject=>Boolean(item));
   const texts=selectedTextObjectIds.map(id=>editorTextObjects.find(item=>item.id===id)).filter((item):item is EditorTextObject=>Boolean(item));
   const graphic=activeGraphicObjectId?editorGraphicObjects.find(item=>item.id===activeGraphicObjectId):undefined;
   const text=activeTextObjectId?editorTextObjects.find(item=>item.id===activeTextObjectId):undefined;
   const groupGraphics=graphics.length?graphics:(graphic?[graphic]:[]);
   const groupTexts=texts.length?texts:(text?[text]:[]);
   if(!groupGraphics.length&&!groupTexts.length)return;
   if(event.key==="Delete"||event.key==="Backspace"){
    event.preventDefault();
    if(groupGraphics.length){const ids=new Set(groupGraphics.map(item=>item.id));pushGraphicObjectHistory();setEditorGraphicObjects(items=>items.filter(item=>!ids.has(item.id)));setSelectedGraphicObjectIds([]);setActiveGraphicObjectId(null);}
    if(groupTexts.length){const ids=new Set(groupTexts.map(item=>item.id));pushTextObjectHistory();setEditorTextObjects(items=>items.filter(item=>!ids.has(item.id)));setSelectedTextObjectIds([]);setActiveTextObjectId(null);}
    setEditorPlacement(null);setEditorText("");setNotice("Selected objects deleted. Use object history to undo each group.");
    return;
   }
   const step=event.shiftKey?10:1;
   const delta=event.key==="ArrowLeft"?{x:-step,y:0}:event.key==="ArrowRight"?{x:step,y:0}:event.key==="ArrowUp"?{x:0,y:step}:event.key==="ArrowDown"?{x:0,y:-step}:null;
   if(!delta)return;
   event.preventDefault();
   if(groupGraphics.length)pushGraphicObjectHistory();
   if(groupTexts.length)pushTextObjectHistory();
   const movedGroups=translateSelectedEditorGroups(editorTextObjects,editorGraphicObjects,groupTexts.map(item=>item.id),groupGraphics.map(item=>item.id),delta.x,delta.y);
   if(groupGraphics.length)setEditorGraphicObjects(movedGroups.graphicItems);
   if(groupTexts.length)setEditorTextObjects(movedGroups.textItems);
   const activeObject=(activeGraphicObjectId?groupGraphics.find(item=>item.id===activeGraphicObjectId):undefined)||(activeTextObjectId?groupTexts.find(item=>item.id===activeTextObjectId):undefined)||groupGraphics[0]||groupTexts[0];
   if(activeObject)setEditorPlacement({x:Math.max(0,activeObject.x+delta.x),y:Math.max(0,activeObject.y+delta.y)});
  };
  window.addEventListener("keydown",onKeyDown);
  return()=>window.removeEventListener("keydown",onKeyDown);
 },[active,activeGraphicObjectId,activeTextObjectId,selectedGraphicObjectIds,selectedTextObjectIds,editorGraphicObjects,editorTextObjects,editorGraphicObjectUndo,editorTextObjectUndo,editorPlacement]);
 function pushGraphicObjectHistory(){setEditorGraphicObjectUndo(history=>[...history.slice(-29),editorGraphicObjects]);setEditorGraphicObjectRedo([]);}
  function undoGraphicObjectChange(){const previous=editorGraphicObjectUndo[editorGraphicObjectUndo.length-1];if(!previous)return;setEditorGraphicObjectRedo(history=>[...history,editorGraphicObjects]);setEditorGraphicObjects(previous);setEditorGraphicObjectUndo(history=>history.slice(0,-1));setActiveGraphicObjectId(null);setEditorPlacement(null);}
  function redoGraphicObjectChange(){const next=editorGraphicObjectRedo[editorGraphicObjectRedo.length-1];if(!next)return;setEditorGraphicObjectUndo(history=>[...history,editorGraphicObjects]);setEditorGraphicObjects(next);setEditorGraphicObjectRedo(history=>history.slice(0,-1));setActiveGraphicObjectId(null);setEditorPlacement(null);}
  async function saveCurrentGraphicObject(){if(!editorPlacement){setNotice("Click the PDF page to place the object.");return;}let dataUrl="",kind:"image"|"signature"|"rectangle"|"ellipse"=editorMode==="sign"?"signature":editorMode==="rectangle"?"rectangle":editorMode==="ellipse"?"ellipse":"image",name=kind==="signature"?"Signature":kind==="rectangle"?"Rectangle":kind==="ellipse"?"Ellipse":"Image";if(kind==="signature"){if(!signatureImage){setNotice("Draw a signature before saving it.");return;}dataUrl=signatureImage;}else if(kind==="image"){if(!editorImage){setNotice("Choose a JPG or PNG image first.");return;}dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Could not read the selected image."));reader.readAsDataURL(editorImage);});name=editorImage.name;}const item:EditorGraphicObject={id:activeGraphicObjectId||"graphic-"+Date.now()+"-"+Math.random().toString(36).slice(2,7),page:editorPage,x:editorPlacement.x,y:editorPlacement.y,width:editorWidth,height:editorHeight,kind,dataUrl,color:editorColor,name};pushGraphicObjectHistory();setEditorGraphicObjects(items=>activeGraphicObjectId?items.map(existing=>existing.id===activeGraphicObjectId?item:existing):[...items,item]);setActiveGraphicObjectId(null);setEditorPlacement(null);setNotice(name+" saved. Select it to reuse its placement, or export all saved objects.");}
 function duplicateGraphicObject(item:EditorGraphicObject){pushGraphicObjectHistory();const copy:EditorGraphicObject={...item,id:"graphic-"+Date.now()+"-"+Math.random().toString(36).slice(2,7),x:item.x+16,y:Math.max(0,item.y-16),name:item.name+" copy"};setEditorGraphicObjects(items=>[...items,copy]);setNotice(item.name+" duplicated on page "+item.page+". Select the copy to adjust its placement.");}
 function removeGraphicObject(id:string){pushGraphicObjectHistory();setEditorGraphicObjects(items=>items.filter(item=>item.id!==id));if(activeGraphicObjectId===id){setActiveGraphicObjectId(null);setEditorPlacement(null);}}
 function moveGraphicObjectLayer(id:string,direction:"front"|"back"){const selected=editorGraphicObjects.find(item=>item.id===id);if(!selected)return;const pageItems=editorGraphicObjects.filter(item=>item.page===selected.page);const current=pageItems.findIndex(item=>item.id===id);const target=direction==="front"?pageItems.length-1:0;if(current===target)return;pushGraphicObjectHistory();setEditorGraphicObjects(items=>{const page=items.filter(item=>item.page===selected.page);const index=page.findIndex(item=>item.id===id);if(index<0)return items;const [moving]=page.splice(index,1);page.splice(direction==="front"?page.length:0,0,moving);let pageIndex=0;return items.map(item=>item.page===selected.page?page[pageIndex++]:item);});setNotice("Object moved to the "+direction+" on page "+selected.page+". Use Undo objects to restore its previous layer.");}
 function moveTextObjectLayer(id:string,direction:"front"|"back"){const selected=editorTextObjects.find(item=>item.id===id);if(!selected)return;const pageItems=editorTextObjects.filter(item=>item.page===selected.page);const current=pageItems.findIndex(item=>item.id===id);const target=direction==="front"?pageItems.length-1:0;if(current===target)return;pushTextObjectHistory();setEditorTextObjects(items=>{const page=items.filter(item=>item.page===selected.page);const index=page.findIndex(item=>item.id===id);if(index<0)return items;const [moving]=page.splice(index,1);page.splice(direction==="front"?page.length:0,0,moving);let pageIndex=0;return items.map(item=>item.page===selected.page?page[pageIndex++]:item);});setNotice("Text object moved to the "+direction+" on page "+selected.page+". Use Undo text to restore its previous layer.");}
 async function selectGraphicObject(item:EditorGraphicObject,preserveGroup=false){if(!preserveGroup)setSelectedTextObjectIds([]);setSelectedGraphicObjectIds([item.id]);setActiveTextObjectId(null);setActiveGraphicObjectId(item.id);setEditorPage(item.page);setEditorPlacement({x:item.x,y:item.y});setEditorWidth(item.width);setEditorHeight(item.height);if(item.kind==="signature"){setEditorMode("sign");setSignatureImage(item.dataUrl);}else if(item.kind==="image"){setEditorMode("image");try{const blob=await(await fetch(item.dataUrl)).blob();setEditorImage(new File([blob],item.name,{type:blob.type||"image/png"}));}catch{setNotice("Could not restore this image for editing.");return;}}else{setEditorMode(item.kind);setEditorColor(item.color||"#fff176");}setNotice(item.name+" selected. Adjust its placement and dimensions before exporting.");}
 function alignSelectedEditorObject(axis:"left"|"center"|"right"|"top"|"middle"|"bottom"){const viewport=editorViewportRef.current;if(!viewport){setNotice("Load a PDF page before aligning objects.");return;}const graphics=selectedGraphicObjectIds.map(id=>editorGraphicObjects.find(item=>item.id===id)).filter((item):item is EditorGraphicObject=>Boolean(item));const texts=selectedTextObjectIds.map(id=>editorTextObjects.find(item=>item.id===id)).filter((item):item is EditorTextObject=>Boolean(item));const graphic=activeGraphicObjectId?editorGraphicObjects.find(item=>item.id===activeGraphicObjectId):undefined;const text=activeTextObjectId?editorTextObjects.find(item=>item.id===activeTextObjectId):undefined;const groupGraphics=graphics.length?graphics:(graphic?[graphic]:[]);const groupTexts=texts.length?texts:(text?[text]:[]);if(!groupGraphics.length&&!groupTexts.length){setNotice("Select one or more saved text, image, signature, or shape objects first.");return;}const selected=[...groupGraphics,...groupTexts];const page=selected[0].page;if(selected.some(item=>item.page!==page)){setNotice("Select objects from the same PDF page before aligning them.");return;}const bounds=getEditorViewportPdfBounds(viewport);const align=(item:{x:number;y:number;width:string;height:string})=>getAlignedEditorObjectPosition(item,bounds,axis);if(groupGraphics.length){const ids=new Set(groupGraphics.map(item=>item.id));pushGraphicObjectHistory();setEditorGraphicObjects(items=>items.map(item=>ids.has(item.id)?{...item,...align(item)}:item));}if(groupTexts.length){const ids=new Set(groupTexts.map(item=>item.id));pushTextObjectHistory();setEditorTextObjects(items=>items.map(item=>ids.has(item.id)?{...item,...align(item)}:item));}const active=selected.find(item=>item.id===activeGraphicObjectId||item.id===activeTextObjectId)||selected[0];setEditorPlacement(align(active));setNotice(selected.length+" object(s) aligned "+axis+" on page "+page+". Use object history to undo.");}
 function captureEditorSnapshot():EditorSnapshot{return{placement:editorPlacement,width:editorWidth,height:editorHeight,fontSize:editorFontSize,textColor:editorTextColor,text:editorText,color:editorColor};} function pushEditorUndo(){const snapshot=captureEditorSnapshot();setEditorPlacementUndo(history=>[...history.slice(-49),snapshot]);setEditorPlacementRedo([]);} function restoreEditorSnapshot(snapshot:EditorSnapshot){setEditorPlacement(snapshot.placement);setEditorWidth(snapshot.width);setEditorHeight(snapshot.height);setEditorFontSize(snapshot.fontSize);setEditorTextColor(snapshot.textColor);setEditorText(snapshot.text);setEditorColor(snapshot.color);}
 function editorPointFromPointer(event:React.PointerEvent<HTMLImageElement>){const viewport=editorViewportRef.current;if(!viewport)return null;const rect=event.currentTarget.getBoundingClientRect();const px=(event.clientX-rect.left)*viewport.width/rect.width;const py=(event.clientY-rect.top)*viewport.height/rect.height;const [x,y]=viewport.convertToPdfPoint(px,py);return{x:Math.max(0,x),y:Math.max(0,y)};} function editorInkPointFromPointer(event:React.PointerEvent<HTMLImageElement>){const viewport=editorViewportRef.current;if(!viewport)return null;const rect=event.currentTarget.getBoundingClientRect();if(!rect.width||!rect.height)return null;const px=(event.clientX-rect.left)*viewport.width/rect.width;const py=(event.clientY-rect.top)*viewport.height/rect.height;const [x,y]=viewport.convertToPdfPoint(px,py);return{x,y};} function startEditorOverlayDrag(event:React.PointerEvent<HTMLDivElement>){if(!editorPlacement||!editorViewportRef.current)return;event.preventDefault();event.stopPropagation();pushEditorUndo();const rect=event.currentTarget.parentElement?.querySelector("img")?.getBoundingClientRect();if(!rect)return;const scale=(rect.width/editorViewportRef.current.width)*editorViewportRef.current.scale;editorOverlayDragRef.current={mode:"move",pointerX:event.clientX,pointerY:event.clientY,originX:editorPlacement.x,originY:editorPlacement.y,originWidth:Number(editorWidth)||160,originHeight:Number(editorHeight)||48,scale};event.currentTarget.setPointerCapture(event.pointerId);} function startEditorOverlayResize(event:React.PointerEvent<HTMLDivElement>){if(!editorPlacement||!editorViewportRef.current)return;event.preventDefault();event.stopPropagation();pushEditorUndo();const rect=event.currentTarget.parentElement?.parentElement?.querySelector("img")?.getBoundingClientRect();if(!rect)return;const scale=(rect.width/editorViewportRef.current.width)*editorViewportRef.current.scale;editorOverlayDragRef.current={mode:"resize",pointerX:event.clientX,pointerY:event.clientY,originX:editorPlacement.x,originY:editorPlacement.y,originWidth:Number(editorWidth)||160,originHeight:Number(editorHeight)||48,scale};event.currentTarget.setPointerCapture(event.pointerId);} function moveEditorOverlayDrag(event:React.PointerEvent<HTMLDivElement>){const drag=editorOverlayDragRef.current;if(!drag)return;event.preventDefault();event.stopPropagation();if(drag.mode==="resize"){setEditorWidth(String(Math.max(12,Math.min(1200,drag.originWidth+(event.clientX-drag.pointerX)/drag.scale))));setEditorHeight(String(Math.max(12,Math.min(1200,drag.originHeight+(event.clientY-drag.pointerY)/drag.scale))));return;}setEditorPlacement({x:Math.max(0,drag.originX+(event.clientX-drag.pointerX)/drag.scale),y:Math.max(0,drag.originY-(event.clientY-drag.pointerY)/drag.scale)});} function endEditorOverlayDrag(event:React.PointerEvent<HTMLDivElement>){event.stopPropagation();editorOverlayDragRef.current=null;} function placeEditorRedaction(event:React.MouseEvent<HTMLImageElement>){const viewport=editorViewportRef.current;if(!viewport)return;const rect=event.currentTarget.getBoundingClientRect();const px=(event.clientX-rect.left)*viewport.width/rect.width;const py=(event.clientY-rect.top)*viewport.height/rect.height;const [x,y]=viewport.convertToPdfPoint(px,py);pushEditorUndo();setEditorPlacement({x,y});}
 function sampleSelectedTextColors(item:any):{background:string;foreground:string}{
  const image=editorPreviewImageRef.current,viewport=editorViewportRef.current;
  if(!image||!viewport||!image.naturalWidth||!image.naturalHeight)return{background:"#ffffff",foreground:"#111111"};
  try{
   const canvas=document.createElement("canvas");canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
   const context=canvas.getContext("2d",{willReadFrequently:true});if(!context)return{background:"#ffffff",foreground:"#111111"};
   context.drawImage(image,0,0);const x=Number(item.transform?.[4])||0,y=Number(item.transform?.[5])||0;
   const [vx,vy]=viewport.convertToViewportPoint(x,y),scale=viewport.scale||1;
   const width=Math.max(12,Math.min(image.naturalWidth-vx,(Number(item.width)||80)*scale));
   const height=Math.max(6,(Number(item.height)||item.size||10)*scale);
   const sx=Math.max(0,Math.floor(vx)),ex=Math.min(image.naturalWidth,Math.ceil(vx+width));
   const bands=[[Math.max(0,Math.floor(vy-height*1.45)),Math.max(1,Math.ceil(height*.22))],[Math.min(image.naturalHeight-1,Math.floor(vy+height*.06)),Math.max(1,Math.ceil(height*.16))]];
   const counts=new Map<string,{count:number;rgb:number[]}>();
   for(const [by,bh] of bands){
    const data=context.getImageData(sx,by,Math.max(1,ex-sx),Math.min(bh,image.naturalHeight-by)).data;
    for(let i=0;i<data.length;i+=4){
     const r=data[i],g=data[i+1],b=data[i+2],l=r*.3+g*.59+b*.11;if(l<145)continue;
     const key=[r,g,b].map(v=>Math.round(v/12)*12).join(",");
     const entry=counts.get(key)||{count:0,rgb:[0,0,0]};entry.count++;entry.rgb=[r,g,b];counts.set(key,entry);
    }
   }
   let best:{count:number;rgb:number[]}|null=null;
   for(const value of Array.from(counts.values()))if(!best||value.count>best.count)best=value;
   const background=best?"#"+best.rgb.map(v=>v.toString(16).padStart(2,"0")).join(""):"#ffffff";
   const tx=Math.max(0,sx),ty=Math.max(0,Math.floor(vy-height)),tw=Math.max(1,Math.min(image.naturalWidth-tx,ex-tx)),th=Math.max(1,Math.min(image.naturalHeight-ty,Math.ceil(height*1.1)));
   const ink=context.getImageData(tx,ty,tw,th).data;let sum=[0,0,0],n=0;
   for(let i=0;i<ink.length;i+=4){const r=ink[i],g=ink[i+1],b=ink[i+2],l=r*.3+g*.59+b*.11;if(l<155){sum[0]+=r;sum[1]+=g;sum[2]+=b;n++;}}
   const foreground=n?"#"+sum.map(v=>Math.round(v/n).toString(16).padStart(2,"0")).join(""):"#111111";
   return{background,foreground};
  }catch{return{background:"#ffffff",foreground:"#111111"};}
 }
 async function selectPdfTextItem(event:React.PointerEvent<HTMLElement>,item:any){
  event.preventDefault();event.stopPropagation();pushEditorUndo();setEditorMode("replace");setSelectedPdfTextItem(item);
  const x=Number(item.transform?.[4])||0,y=Number(item.transform?.[5])||0;
  const width=Math.max(8,Number(item.width)||Number(item.x1)-Number(item.x0)||String(item.str||"").length*4);
  const height=Math.max(7,Number(item.height)||Number(item.size)||10);
  setEditorPlacement({x,y});setEditorText(String(item.str||""));
  setEditorWidth(String(Math.ceil(width)));setEditorHeight(String(Math.ceil(height)));
  setEditorFontSize(String(Math.max(6,Math.min(96,Math.round(item.size||height)))));
  setEditorTextAlign("left");
  const colors=sampleSelectedTextColors(item);setEditorBackgroundColor(colors.background);setEditorTextColor(colors.foreground);
  setEditorBold(false);setEditorItalic(false);
  setEditorBoldChanged(false);setEditorItalicChanged(false);setEditorFontChanged(false);
  setEditorFontSizeChanged(false);setEditorTextColorChanged(false);
  const family=String(item.fontFamily||"").toLowerCase();
  setEditorFont(/serif|times|georgia/.test(family)?"times-roman":/mono|courier/.test(family)?"courier":"helvetica");
  setDetectedPdfStyle({font:item.fontFamily||"PDF font",size:Math.round((item.size||height)*10)/10});
  try{
   if(files[0]){
    const source=await PDFDocument.load(await files[0].arrayBuffer());
    const style=await inspectNativePdfTextStyle(source,editorPage-1,item);
    if(style.supported){
     setEditorFont(style.fontFamily);setEditorBold(style.bold);setEditorItalic(style.italic);
     setEditorFontSize(String(Math.max(4,Math.min(144,style.fontSize))));
     setDetectedPdfStyle({font:style.baseFont,size:style.fontSize});
     setNotice("Native PDF text selected. Edit it directly; original content can be preserved without a cover box.");
    }else{
     setNotice("This PDF text uses a layout or font encoding that cannot be safely rewritten. No changes will be made to this text. Use Text to add a separate text object.");
    }
   }
  }catch{
   setNotice("Text selected. PDFly will check native support when you apply the change.");
  }
 }
 function selectPdfTextMarkup(event:React.PointerEvent<HTMLElement>,item:any){
  event.preventDefault();event.stopPropagation();
  setSelectedPdfTextItem(item);
  const text=String(item.str||"").trim();
  setNotice(text?"Selected text for "+editorMode+" markup: “"+text.slice(0,90)+"”. Apply changes to add a native PDF annotation.":"Selected PDF text for markup. Apply changes to add a native PDF annotation.");
 }
 function startEditorPlacementDrag(event:React.PointerEvent<HTMLImageElement>){
  const point=editorPointFromPointer(event);if(!point)return;
  if(editorMode==="draw"){event.preventDefault();const inkPoint=editorInkPointFromPointer(event);if(!inkPoint)return;editorInkDrawingRef.current=true;editorInkPointsRef.current=[inkPoint];setEditorInkCurrentStroke([inkPoint]);event.currentTarget.setPointerCapture(event.pointerId);return;}
  if(["highlight","underline","strikeout"].includes(editorMode)){
   setSelectedPdfTextItem(null);
   setNotice("Select a visible text line in the preview. Text markup is attached to existing PDF text, not to empty page space.");
   return;
  }
  if(editorMode==="replace"){
   let nearest:any=null,nearestDistance=Infinity;
   for(const item of pdfTextItems){
    const x=Number(item.transform?.[4])||0,y=Number(item.transform?.[5])||0,w=Math.max(0,Number(item.width)||0),h=Math.max(6,Number(item.height)||Number(item.size)||10);
    const dx=point.x<x?x-point.x:point.x>x+w?point.x-(x+w):0;
    const dy=point.y<y-h*.25?y-h*.25-point.y:point.y>y+h*.2?point.y-(y+h*.2):0;
    const distance=Math.hypot(dx,dy);if(distance<nearestDistance){nearestDistance=distance;nearest=item;}
   }
   const hitLimit=nearest?Math.max(3,Math.min(7,(Number(nearest.height)||Number(nearest.size)||10)*.35)):0;
   if(nearest&&nearestDistance<=hitLimit){selectPdfTextItem(event as any,nearest);return;}
   setSelectedPdfTextItem(null);setNotice("Click directly on an existing text line to edit it. Choose Text to add new text.");return;
  }
  if(editorMode==="text"){
   let nearestBaseline:number|null=null,baselineDistance=Infinity;
   for(const item of pdfTextItems){const baseline=Number(item.transform?.[5]);if(!Number.isFinite(baseline))continue;const d=Math.abs(point.y-baseline);if(d<baselineDistance){baselineDistance=d;nearestBaseline=baseline;}}
   const snappedY=nearestBaseline!==null&&baselineDistance<12?nearestBaseline:point.y;
   pushEditorUndo();setSelectedPdfTextItem(null);setEditorPlacement({x:point.x,y:snappedY});
   if(!editorText.trim())setEditorWidth("180");
   setEditorHeight(String(Math.max(18,Number(editorFontSize)||18)));
   event.currentTarget.setPointerCapture(event.pointerId);return;
  }
  pushEditorUndo();setSelectedPdfTextItem(null);setEditorPlacement(point);event.currentTarget.setPointerCapture(event.pointerId);
 } function moveEditorPlacementDrag(event:React.PointerEvent<HTMLImageElement>){
  if(editorMode==="draw"&&editorInkDrawingRef.current&&event.buttons===1){
   const point=editorInkPointFromPointer(event);if(!point)return;
   const existing=editorInkPointsRef.current,last=existing[existing.length-1];
   if(last&&Math.hypot(point.x-last.x,point.y-last.y)<0.7)return;
   const next=[...existing,point];editorInkPointsRef.current=next;setEditorInkCurrentStroke(next);return;
  }
  if(event.buttons!==1)return;const point=editorPointFromPointer(event);if(point)setEditorPlacement(point);
 }
 function finishEditorInkDraw(){if(!editorInkDrawingRef.current)return;editorInkDrawingRef.current=false;const points=editorInkPointsRef.current;editorInkPointsRef.current=[];setEditorInkCurrentStroke([]);if(points.length<2){setNotice("Draw a longer continuous stroke on the page.");return;}setEditorInkStrokes(strokes=>[...strokes,points]);setNotice("Freehand stroke added. Draw another stroke or apply editor changes to save all strokes.");}
 function cancelEditorInkDraw(){if(!editorInkDrawingRef.current)return;editorInkDrawingRef.current=false;editorInkPointsRef.current=[];setEditorInkCurrentStroke([]);setNotice("The unfinished freehand stroke was cancelled.");}
 function clearEditorInkDraw(){editorInkDrawingRef.current=false;editorInkPointsRef.current=[];setEditorInkCurrentStroke([]);setEditorInkStrokes([]);}
 function undoEditorPlacement(){if(!editorPlacementUndo.length)return;const previous=editorPlacementUndo[editorPlacementUndo.length-1];setEditorPlacementRedo(history=>[...history,captureEditorSnapshot()]);restoreEditorSnapshot(previous);setEditorPlacementUndo(history=>history.slice(0,-1));} function nudgeEditorPlacement(dx:number,dy:number){if(!editorPlacement)return;pushEditorUndo();setEditorPlacement(point=>point?{x:Math.max(0,point.x+dx),y:Math.max(0,point.y+dy)}:point);} function clearEditorPlacement(){if(!editorPlacement)return;pushEditorUndo();setEditorPlacement(null);} function handleEditorPlacementKey(event:React.KeyboardEvent<HTMLImageElement>){const step=event.shiftKey?10:1;const deltas:Record<string,[number,number]>={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step]};const delta=deltas[event.key];if(!delta)return;event.preventDefault();nudgeEditorPlacement(delta[0],delta[1]);}
 function redoEditorPlacement(){if(!editorPlacementRedo.length)return;const next=editorPlacementRedo[editorPlacementRedo.length-1];setEditorPlacementUndo(history=>[...history,captureEditorSnapshot()]);restoreEditorSnapshot(next);setEditorPlacementRedo(history=>history.slice(0,-1));}
 function updateFormField(name:string,value:string){setFormFields(fields=>fields.map(field=>field.name===name?{...field,value}:field));}
 async function process(){
  if(!files.length&&active!=="html-to-pdf")return;
  if(active==="workflow"&&!workflowSteps.length){setNotice("Add at least one workflow step.");return;}
  if(active==="edit-links"&&(selectedPdfHyperlink<0||!pdfHyperlinks[selectedPdfHyperlink]||pdfHyperlinks[selectedPdfHyperlink].kind==="other")){setNotice("Select an existing website, email, phone or internal-page hyperlink to edit.");return;}
  if(active==="edit-links"&&(replacementLinkType==="page"?!replacementLinkPage.trim():!replacementLinkUrl.trim())){setNotice(replacementLinkType==="page"?"Choose the destination page.":"Enter the new link destination.");return;}
  if(active==="replace-link-host"&&(!oldLinkHost.trim()||!newLinkHost.trim())){setNotice("Enter both the current and replacement domains.");return;}
  if(active==="compare"&&files.length!==2){setNotice("Choose exactly two PDF files to compare.");return;}
  setBusy(true);setNotice("");setProcessProgress(0);
  let completionNotice="Done — your processed file has been downloaded.";
  try{
   if(active==="workflow"){
    const doc=await PDFDocument.load(await files[0].arrayBuffer());
    let pages=doc.getPages();
    const helvetica=await doc.embedFont(StandardFonts.Helvetica);
    for(let stepIndex=0;stepIndex<workflowSteps.length;stepIndex++){
     const step=workflowSteps[stepIndex];
     const value=step.value.trim();
     if(step.action==="rotate"){
      const angle=Number(value||"90");
      if(![90,180,270].includes(angle))throw Error("Rotation must be 90, 180 or 270 degrees.");
      pages.forEach(page=>page.setRotation(degrees((page.getRotation().angle+angle)%360)));
     }else if(step.action==="rotate-selected"){
      const [rangeText,angleText]=value.split("|");
      const angle=Number(angleText||"90");
      if(![90,180,270].includes(angle))throw Error("Selected-page rotation must be 90, 180 or 270 degrees.");
      const selectedPages=parseRanges(rangeText||"1",pages.length);
      selectedPages.forEach(index=>{const page=pages[index];page.setRotation(degrees((page.getRotation().angle+angle)%360));});
     }else if(step.action==="delete-selected"){
      const selectedPages=parseRanges(value,pages.length);
      if(!selectedPages.length)throw Error("Enter at least one page to delete.");
      if(selectedPages.length>=pages.length)throw Error("A workflow must keep at least one page in the PDF.");
      selectedPages.sort((a,b)=>b-a).forEach(index=>doc.removePage(index));
      pages=doc.getPages();
     }else if(step.action==="keep-selected"){
      const selectedPages=parseRanges(value,pages.length);
      if(!selectedPages.length)throw Error("Enter at least one page to keep.");
      const keep=new Set(selectedPages);
      for(let index=pages.length-1;index>=0;index--){if(!keep.has(index))doc.removePage(index);}
      pages=doc.getPages();
     }else if(step.action==="watermark"){
      const label=value||"Jai PDF Tools";
      pages.forEach(page=>{const size=page.getSize();page.drawText(label,{x:36,y:Math.max(36,size.height/2),size:22,font:helvetica,color:rgb(.45,.48,.53),opacity:.22,rotate:degrees(-35)});});
     }else if(step.action==="page-numbers"){
      pages.forEach((page,index)=>{const size=page.getSize();const label=value?value.replace(/\{page\}/g,String(index+1)).replace(/\{pages\}/g,String(pages.length)):String(index+1);page.drawText(label,{x:size.width-58,y:20,size:9,font:helvetica,color:rgb(.25,.28,.32)});});
     }else if(step.action==="resize-a4"){
      pages.forEach(page=>{const size=page.getSize();page.scaleContent(595.28/size.width,841.89/size.height);page.setSize(595.28,841.89);});
     }else if(step.action==="flatten-forms"){
      doc.getForm().flatten();
     }else if(step.action==="metadata-title"){
      if(!value)throw Error("Enter a document title for the metadata step.");
      doc.setTitle(value);
     }else if(step.action==="metadata-author"){
      if(!value)throw Error("Enter an author name for the metadata step.");
      doc.setAuthor(value);
     }else if(step.action==="metadata-subject"){
      if(!value)throw Error("Enter a subject for the metadata step.");
      doc.setSubject(value);
     }else if(step.action==="metadata-creator"){
      if(!value)throw Error("Enter a creator name for the metadata step.");
      doc.setCreator(value);
     }else if(step.action==="metadata-keywords"){
      const keywords=value.split(",").map(keyword=>keyword.trim()).filter(Boolean);
      if(!keywords.length)throw Error("Enter at least one comma-separated keyword.");
      doc.setKeywords(keywords);
     }else if(step.action==="crop-margins"){
      const margin=Number(value||"24");
      if(!Number.isFinite(margin)||margin<0)throw Error("Crop margin must be zero or greater.");
      pages.forEach(page=>{const size=page.getSize();if(margin*2>=Math.min(size.width,size.height))throw Error("Crop margin is too large for one or more pages.");page.setCropBox(margin,margin,size.width-margin*2,size.height-margin*2);});
     }else if(step.action==="remove-annotations"){
      const categories:PdfAnnotationCategory[]=["markup","comments","links","forms","drawings","stamps","other"];
      const selection=step.value==="all"?"all":categories.includes(step.value as PdfAnnotationCategory)?[step.value as PdfAnnotationCategory]:"all";
      if(selection==="all"||(Array.isArray(selection)&&selection.includes("forms")))flattenPdfFormsForMerge(doc,files[0].name);
      removePdfAnnotationsByCategory(doc,selection);
     }else if(step.action==="remove-links"){
      removePdfHyperlinks(doc);
     }else if(step.action==="bates"){
      const prefix=value||"JAI";
      pages.forEach((page,index)=>{const size=page.getSize();page.drawText(prefix+"-"+String(index+1).padStart(6,"0"),{x:Math.max(24,size.width-150),y:18,size:9,font:helvetica,color:rgb(.2,.22,.26)});});
     }else if(step.action==="header-footer"){
      const parts=value.split("|");const header=(parts[0]||"").trim();const footer=(parts[1]||"").trim();
      pages.forEach((page,index)=>{const size=page.getSize();const vars=(text:string)=>text.replace(/\{page\}/g,String(index+1)).replace(/\{pages\}/g,String(pages.length));if(header)page.drawText(vars(header),{x:36,y:size.height-24,size:9,font:helvetica,color:rgb(.22,.24,.28)});if(footer)page.drawText(vars(footer),{x:36,y:16,size:9,font:helvetica,color:rgb(.22,.24,.28)});});
     }
     setProcessProgress(Math.round((stepIndex+1)/workflowSteps.length*100));
    }
    await download(await doc.save(),base(files[0].name)+"-workflow.pdf");
    setNotice("Workflow completed. "+workflowSteps.length+" step(s) were applied in order. The source PDF was not modified.");
   }
   else if(active==="optimize-web"){
    const result=await optimizePdfForWeb(files[0]);
    setProcessProgress(1);
    await download(result.bytes,base(files[0].name)+"-web-optimized.pdf");
    completionNotice="PDF optimized for web viewing. Pages, text, links, forms and vectors are preserved by structural optimization."+(result.warnings?" QPDF reported recoverable warnings; review the output before publishing.":"");
   }
   else if(active==="compare"){
    const pdfjs=await loadPdfJs();
    const buffers=await Promise.all(files.map(file=>file.arrayBuffer()));
    const tasks=buffers.map(buffer=>pdfjs.getDocument({data:new Uint8Array(buffer),isEvalSupported:false}));
    const sources:any[]=[];
    try{
     sources.push(...await Promise.all(tasks.map(task=>task.promise)));
     const output=await PDFDocument.create(),helvetica=await output.embedFont(StandardFonts.Helvetica),bold=await output.embedFont(StandardFonts.HelveticaBold);
     const counts=sources.map(source=>source.numPages),total=Math.max(...counts);let changedTotal=0,comparedTotal=0;
     const render=async(source:any,pageNo:number)=>{
      const page=await source.getPage(pageNo),baseViewport=page.getViewport({scale:1});
      const scale=Math.min(0.55,2400/Math.max(baseViewport.width,baseViewport.height),Math.sqrt(4000000/(baseViewport.width*baseViewport.height)));
      const viewport=page.getViewport({scale}),canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
      const context=canvas.getContext("2d");if(!context)throw Error("Could not create comparison preview.");
      context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);await page.render({canvasContext:context,viewport}).promise;page.cleanup();return canvas;
     };
     for(let pageNo=1;pageNo<=total;pageNo++){
      const left=pageNo<=counts[0]?await render(sources[0],pageNo):null,right=pageNo<=counts[1]?await render(sources[1],pageNo):null;
      const width=Math.max(left?.width||0,right?.width||0,1),height=Math.max(left?.height||0,right?.height||0,1);
      const a=document.createElement("canvas"),b=document.createElement("canvas"),diff=document.createElement("canvas");
      [a,b,diff].forEach(canvas=>{canvas.width=width;canvas.height=height;});
      const ac=a.getContext("2d"),bc=b.getContext("2d"),dc=diff.getContext("2d");if(!ac||!bc||!dc)throw Error("Could not create comparison image buffers.");
      [ac,bc,dc].forEach(context=>{context.fillStyle="#fff";context.fillRect(0,0,width,height);});
      if(left)ac.drawImage(left,0,0);if(right)bc.drawImage(right,0,0);
      const ad=ac.getImageData(0,0,width,height),bd=bc.getImageData(0,0,width,height),out=dc.createImageData(width,height);let changed=0;
      for(let p=0;p<ad.data.length;p+=4){
       const delta=Math.max(Math.abs(ad.data[p]-bd.data[p]),Math.abs(ad.data[p+1]-bd.data[p+1]),Math.abs(ad.data[p+2]-bd.data[p+2]));
       if(delta>36){changed++;out.data[p]=220;out.data[p+1]=35;out.data[p+2]=55;out.data[p+3]=210;}
       else{const gray=Math.round((ad.data[p]+ad.data[p+1]+ad.data[p+2])/3);out.data[p]=gray;out.data[p+1]=gray;out.data[p+2]=gray;out.data[p+3]=70;}
      }
      dc.putImageData(out,0,0);changedTotal+=changed;comparedTotal+=width*height;
      const encodePng=(canvas:HTMLCanvasElement)=>new Promise<ArrayBuffer>((resolve,reject)=>canvas.toBlob(blob=>blob?blob.arrayBuffer().then(resolve):reject(Error("Could not encode comparison image.")),"image/png"));
      const [aPng,bPng,diffPng]=await Promise.all([encodePng(a),encodePng(b),encodePng(diff)]);
      const images=await Promise.all([aPng,bPng,diffPng].map(png=>output.embedPng(png)));
      for(const canvas of [left,right,a,b,diff])if(canvas){canvas.width=0;canvas.height=0;}
      const report=output.addPage([842,595]),columns=[{x:24,label:"Version A",image:images[0]},{x:293,label:"Version B",image:images[1]},{x:562,label:"Difference",image:images[2]}];
      report.drawText("PDF comparison · Page "+pageNo,{x:24,y:558,size:18,font:bold,color:rgb(.12,.16,.23)});
      report.drawText((left?"A page available":"Page missing in A")+" · "+(right?"B page available":"Page missing in B"),{x:24,y:538,size:9,font:helvetica,color:rgb(.35,.38,.44)});
      for(const column of columns){
       report.drawText(column.label,{x:column.x,y:516,size:11,font:bold,color:rgb(.2,.23,.29)});
       const scale=Math.min(250/column.image.width,455/column.image.height);
       const imageWidth=column.image.width*scale,imageHeight=column.image.height*scale;
       report.drawImage(column.image,{x:column.x+(250-imageWidth)/2,y:48+(455-imageHeight)/2,width:imageWidth,height:imageHeight});
      }
      report.drawText("Changed pixels: "+changed.toLocaleString()+" / "+(width*height).toLocaleString()+" ("+(changed/(width*height)*100).toFixed(2)+"%)",{x:24,y:24,size:9,font:helvetica,color:rgb(.35,.38,.44)});
      setProcessProgress(Math.round(pageNo/total*100));
     }
     await download(await output.save(),base(files[0].name)+"-vs-"+base(files[1].name)+"-comparison.pdf");
     setNotice("Visual comparison complete across "+total+" page(s). Approximate changed-pixel rate: "+(comparedTotal?(changedTotal/comparedTotal*100).toFixed(2):"0.00")+"%. Each report page shows Version A, Version B and a red-highlighted difference view side by side. Pixel differences are approximate; review them for meaningful changes.");
    }finally{await Promise.all(tasks.map(async(task,index)=>{if(sources[index])await sources[index].destroy();else await task.destroy();}));}
   }
   else if(active==="html-to-pdf"){
    const {jsPDF}=await import("jspdf");const doc=new jsPDF({unit:"pt",format:"a4"});const frame=document.createElement("iframe");frame.style.position="fixed";frame.style.left="-10000px";frame.style.width="794px";frame.style.height="1123px";document.body.appendChild(frame);try{const frameDoc=frame.contentDocument;if(!frameDoc)throw Error("Could not create the HTML preview document.");const parsed=new DOMParser().parseFromString(htmlSource,"text/html");parsed.querySelectorAll("script,iframe,object,embed,link,base").forEach(node=>node.remove());parsed.querySelectorAll("*").forEach(node=>Array.from(node.attributes).forEach(attribute=>{if(/^on/i.test(attribute.name)||/^(href|src|xlink:href)$/i.test(attribute.name)&&/^\s*javascript:/i.test(attribute.value))node.removeAttribute(attribute.name);}));frameDoc.open();frameDoc.write("<!doctype html><html><head><meta charset='utf-8'><style>body{font-family:Arial,sans-serif;color:#202124;font-size:12pt;line-height:1.5;margin:48px;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #999;padding:6px}pre{white-space:pre-wrap}</style></head><body>"+parsed.body.innerHTML+"</body></html>");frameDoc.close();await new Promise<void>((resolve,reject)=>{const start=Date.now();const check=()=>{if(frameDoc.readyState==="complete"||Date.now()-start>4000)resolve();else window.setTimeout(check,80);};check();});await doc.html(frameDoc.body,{x:0,y:0,width:595.28,windowWidth:794,autoPaging:"text",html2canvas:{scale:1,useCORS:false,logging:false},callback:(output:any)=>output.save("jai-html-document.pdf")});}finally{frame.remove();}setNotice("PDF created from the supplied HTML. External resources and scripts are not loaded; review the PDF before sharing.");
   }
   else if(active==="deskew"){
    const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const source=await task.promise;try{const output=await PDFDocument.create();for(let pageNo=1;pageNo<=source.numPages;pageNo++){const page=await source.getPage(pageNo);const viewport=page.getViewport({scale:1.5});const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext("2d");if(!context)throw Error("Could not create deskew canvas.");await page.render({canvasContext:context,viewport}).promise;const angle=estimateSkewAngle(canvas);const corrected=document.createElement("canvas");const w=Math.ceil(canvas.width*Math.abs(Math.cos(angle*Math.PI/180))+canvas.height*Math.abs(Math.sin(angle*Math.PI/180))),h=Math.ceil(canvas.height*Math.abs(Math.cos(angle*Math.PI/180))+canvas.width*Math.abs(Math.sin(angle*Math.PI/180)));corrected.width=w;corrected.height=h;const c=corrected.getContext("2d");if(!c)throw Error("Could not rotate page image.");c.fillStyle="#fff";c.fillRect(0,0,w,h);c.translate(w/2,h/2);c.rotate(angle*Math.PI/180);c.drawImage(canvas,-canvas.width/2,-canvas.height/2);const blob=await new Promise<Blob>((resolve,reject)=>corrected.toBlob(b=>b?resolve(b):reject(Error("Could not encode corrected page.")),"image/jpeg",0.94));const image=await output.embedJpg(await blob.arrayBuffer());const size=page.getViewport({scale:1});const target=output.addPage([size.width,size.height]);target.drawImage(image,{x:0,y:0,width:size.width,height:size.height});page.cleanup();setProcessProgress(Math.round(pageNo/source.numPages*100));}await download(await output.save(),base(files[0].name)+"-deskewed.pdf");}finally{await source.destroy();}}catch(error){await task.destroy();throw error;}setNotice("Deskew complete. A small-angle text-line estimate was applied page by page. Pages are rasterized; inspect photographs, tables and complex layouts for alignment.");
   }
   else if(active==="repair"&&repairMode==="structural"){
    const result=await repairPdfWithQpdf(files[0]);
    await download(result.bytes,base(files[0].name)+"-repaired.pdf");
    setNotice("QPDF structural recovery completed. Selectable text and supported page content are preserved when recoverable."+(result.warnings?" QPDF reported recovery warnings; inspect the repaired PDF carefully.":""));
   }
   else if(active==="repair"){
    const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false,stopAtErrors:false});try{const source=await task.promise;try{const output=await PDFDocument.create();for(let pageNo=1;pageNo<=source.numPages;pageNo++){const page=await source.getPage(pageNo);const viewport=page.getViewport({scale:1.5});const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext("2d");if(!context)throw Error("Could not create a page image.");await page.render({canvasContext:context,viewport}).promise;const image=await output.embedJpg(await new Promise<ArrayBuffer>((resolve,reject)=>canvas.toBlob(blob=>blob?blob.arrayBuffer().then(resolve):reject(Error("Could not encode recovered page.")),"image/jpeg",0.92)));const newPage=output.addPage([viewport.width/1.5,viewport.height/1.5]);newPage.drawImage(image,{x:0,y:0,width:viewport.width/1.5,height:viewport.height/1.5});page.cleanup();setProcessProgress(Math.round(pageNo/source.numPages*100));}await download(await output.save(),base(files[0].name)+"-repaired.pdf");}finally{await source.destroy();}}catch(error){await task.destroy();throw error;}setNotice("Raster recovery created a PDF from pages PDF.js could read. Text, links, forms and vector objects are flattened or removed; unreadable pages cannot be recovered.");
   }
   if(active==="protect"){
    if(password.length<8)throw Error("Use a password with at least 8 characters.");
    if(password!==passwordConfirm)throw Error("The two passwords do not match.");
    const source=await PDFDocument.load(await files[0].arrayBuffer());
    const normalized=await source.save({useObjectStreams:false});
    const advanced=await import("../lib/advanced-pdf");
    await download(await advanced.protectPdf(normalized,password),base(files[0].name)+"-protected.pdf");
   }
   else if(active==="unlock"){
    if(!password)throw Error("Enter the password for this PDF.");
    const advanced=await import("../lib/advanced-pdf");
    await download(await advanced.unlockPdf(new Uint8Array(await files[0].arrayBuffer()),password),base(files[0].name)+"-unlocked.pdf");
   }
   else if(active==="compress"&&compressMode==="preserve"){
    const result=await compressPdfPreservingContent(files[0],Math.round(Number(compressQuality)*100));
    await download(result.bytes,base(files[0].name)+"-compressed.pdf");
    const delta=(files[0].size-result.bytes.byteLength)/1048576;
    const change=delta>=0?"saved "+delta.toFixed(2)+" MB":"increased by "+Math.abs(delta).toFixed(2)+" MB";
    setNotice("Content-preserving QPDF compression: "+(files[0].size/1048576).toFixed(2)+" MB → "+(result.bytes.byteLength/1048576).toFixed(2)+" MB ("+change+"). Text, links, form fields and vector content are preserved."+(result.warnings?" QPDF reported recoverable warnings; review the output.":""));
   }
   else if(active==="compress"){
    const advanced=await import("../lib/advanced-pdf");
    const bytes=await advanced.compressPdf(files[0],Number(compressScale),Number(compressQuality),(value,message)=>{setProcessProgress(value);setNotice(message);});
    await download(bytes,base(files[0].name)+"-compressed.pdf");
    const delta=(files[0].size-bytes.byteLength)/1048576;
    const change=delta>=0?"saved "+delta.toFixed(2)+" MB":"increased by "+Math.abs(delta).toFixed(2)+" MB";
    setNotice("Raster compression result: "+(files[0].size/1048576).toFixed(2)+" MB → "+(bytes.byteLength/1048576).toFixed(2)+" MB ("+change+"). Selectable text, links and form fields are not preserved.");
   }
   else if(active==="ocr"){
    const advanced=await import("../lib/advanced-pdf");
    const result=await advanced.ocrPdf(files[0],ocrLanguage,editorFont,(value,message)=>{setProcessProgress(value);setNotice(message);},customFontFile);
    await download(result.pdfBytes,base(files[0].name)+"-searchable.pdf");
    await download(new TextEncoder().encode(result.text),base(files[0].name)+"-ocr.txt","text/plain");
    setNotice("OCR complete. Searchable PDF and extracted text downloaded. Tesseract runtime and language data are fetched on first use; the PDF stays in this browser.");
   }
   else if(active==="pdf-to-text"){const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const pdf=await task.promise;try{const pages:string[]=[];for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const content=await page.getTextContent();const text=content.items.map((item:any)=>typeof item.str==="string"?item.str:"").join(" ");pages.push("PAGE "+i+"\\n"+text);page.cleanup();setProcessProgress(Math.round(i/pdf.numPages*100));}await download(new TextEncoder().encode(pages.join("\\n\\n")) ,base(files[0].name)+"-text.txt","text/plain");}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}setNotice("Text extraction complete. Scanned pages without a text layer require OCR.");}
    else if(active==="find"){
    const query=findQuery.trim();if(!query)throw Error("Enter a word or phrase to search for.");
    const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});
    try{const pdf=await task.promise;try{const results:Array<{page:number;excerpt:string;matches:number}>=[];const needle=query.toLocaleLowerCase();for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const content=await page.getTextContent();const text=content.items.map((item:any)=>typeof item.str==="string"?item.str:"").join(" ").replace(/\\s+/g," ").trim();const lower=text.toLocaleLowerCase();let count=0,position=0;while((position=lower.indexOf(needle,position))!==-1){count++;position+=Math.max(1,needle.length);}if(count){const at=lower.indexOf(needle);const start=Math.max(0,at-65),end=Math.min(text.length,at+needle.length+85);results.push({page:i,excerpt:(start?"…":"")+text.slice(start,end)+(end<text.length?"…":""),matches:count});}page.cleanup();setProcessProgress(Math.round(i/pdf.numPages*100));}setFindResults(results);setNotice(results.length?`Found ${results.reduce((sum,item)=>sum+item.matches,0)} match(es) across ${results.length} page(s).`:"No matches found in selectable PDF text. If this is a scanned PDF, run OCR first.");}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}
   }
   else if(active==="pdf-to-word"){
    const advanced=await import("../lib/advanced-pdf");
    const bytes=await advanced.pdfToDocx(files[0]);
    await download(bytes,base(files[0].name)+".docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    setNotice("DOCX downloaded. Text is extracted, but complex page layouts, columns and tables may need manual adjustment.");
   }
   else if(active==="pdf-to-excel"){
    const advanced=await import("../lib/advanced-pdf");
    await download(await advanced.pdfToXlsx(files[0]),base(files[0].name)+".xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    setNotice("XLSX downloaded with extracted text in page/line rows. Complex tables are not reconstructed automatically.");
   }
   else if(active==="word-to-pdf"){
    const advanced=await import("../lib/advanced-pdf");
    await download(await advanced.wordToPdf(files[0],editorFont,customFontFile),base(files[0].name)+".pdf");
    setNotice("PDF downloaded. Word text was extracted and reflowed; the source layout, images and tables may not be preserved.");
   }
   else if(active==="excel-to-pdf"){
    const advanced=await import("../lib/advanced-pdf");
    await download(await advanced.excelToPdf(files[0],editorFont,customFontFile),base(files[0].name)+".pdf");
    setNotice("PDF downloaded. Spreadsheet cells were laid out as printable tables; charts and advanced formatting may not be preserved.");
   }
   else if(active==="redact"){
    if(!editorPlacement)throw Error("Click the page preview to mark the redaction area.");
    const advanced=await import("../lib/advanced-pdf");
    const rectangle={x:editorPlacement.x,y:editorPlacement.y,width:Math.max(4,Number(editorWidth)||160),height:Math.max(4,Number(editorHeight)||48)};
    const bytes=await advanced.redactPdf(files[0],editorPage,rectangle,(value,message)=>{setProcessProgress(value);setNotice(message);});
    await download(bytes,base(files[0].name)+"-redacted.pdf");
    setNotice("Redaction burned into a flattened PDF. Selectable text, links, forms and vector objects were removed.");
   }
   else if(active==="certificate-sign"){
    if(!certificateFile)throw Error("Choose your .p12 or .pfx certificate file.");
    if(!certificatePassphrase)throw Error("Enter the certificate password.");
    const advanced=await import("../lib/advanced-pdf");
    await download(await advanced.signPdfWithCertificate(files[0],certificateFile,certificatePassphrase,signerName,signReason),base(files[0].name)+"-digitally-signed.pdf");
    setNotice("Digitally signed PDF downloaded. Use a trusted PDF signature validator to check the certificate chain and revocation status.");
   }
   else if(active==="fill"){    const doc=await PDFDocument.load(await files[0].arrayBuffer());const form=doc.getForm();
    for(const item of formFields){
     const field:any=form.getField(item.name);
     if(item.type==="PDFTextField")field.setText(item.value);
     else if(item.type==="PDFCheckBox")item.value==="true"?field.check():field.uncheck();
     else if(item.type==="PDFDropdown"||item.type==="PDFRadioGroup"){if(item.value)field.select(item.value);else field.clear?.();}
     else if(item.type==="PDFOptionList"){const values=item.value.split(",").map(v=>v.trim()).filter(Boolean);if(values.length)field.select(values);else field.clear?.();}
    }
    form.updateFieldAppearances();await download(await doc.save(),base(files[0].name)+"-filled.pdf");
   }
   else if(active==="extract-links"){const doc=await PDFDocument.load(await files[0].arrayBuffer());const links=listPdfHyperlinks(doc);const rows=[["page","type","destination"],...links.map(link=>[String(link.pageIndex+1),link.kind,link.url||""])];const csv=rows.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(",")).join("\r\n");await download(new TextEncoder().encode("\uFEFF"+csv),base(files[0].name)+"-links.csv","text/csv");setNotice("Exported "+links.length+" link annotation(s), including web and internal destinations. Non-URL actions are listed by type.");}
   else if(active==="edit-links"){
    const doc=await PDFDocument.load(await files[0].arrayBuffer());
    const link=pdfHyperlinks[selectedPdfHyperlink];
    updatePdfHyperlinkTarget(doc,link.pageIndex,link.annotationIndex,replacementLinkType==="page"?{kind:"page",pageNumber:Number(replacementLinkPage)}:{kind:replacementLinkType,value:replacementLinkUrl});
    await download(await doc.save(),base(files[0].name)+"-links-updated.pdf");
    completionNotice="Existing hyperlink updated. Its position and annotation styling were preserved.";
   }
   else if(active==="replace-link-host"){
    const doc=await PDFDocument.load(await files[0].arrayBuffer());
    const updated=replacePdfHyperlinkHost(doc,oldLinkHost,newLinkHost);
    if(!updated)throw new Error("No web hyperlinks matched the current domain. Check the domain and try again.");
    await download(await doc.save(),base(files[0].name)+"-domains-updated.pdf");
    completionNotice=updated+" web hyperlink(s) migrated. URL paths, queries, fragments and annotation styling were preserved.";
   }
   else if(active==="editor"){
    const doc=await PDFDocument.load(await files[0].arrayBuffer());
    const queuedTextObjects=editorTextObjects.filter(item=>item.page>=1&&item.page<=doc.getPageCount());
    const advanced=await import("../lib/advanced-pdf");
    let nativeReplacementDone=false;
    if(editorMode==="replace"){
     if(!selectedPdfTextItem||!editorText.trim())throw Error("Select an existing PDF text line and enter replacement text.");
     const nativeResult=await replaceNativePdfText(doc,editorPage-1,selectedPdfTextItem,editorText,{
      fontSize:editorFontSizeChanged?Number(editorFontSize):undefined,
      color:editorTextColorChanged?editorTextColor:undefined,
      bold:editorBoldChanged?editorBold:undefined,
      italic:editorItalicChanged?editorItalic:undefined,
      fontFamily:editorFontChanged?editorFont:undefined,
      x:editorPlacement?.x,
      y:editorPlacement?.y,
      align:editorTextAlign,
     });
     if(nativeResult.ok){
      nativeReplacementDone=true;
      completionNotice="Existing PDF text updated in its original content stream. Neighbouring text was left in place.";
     }else{
      throw new Error(nativeResult.reason+" No replacement was exported, so the original PDF remains unchanged. Use Text to add a separate text object instead.");
     }
    }

    const currentTextObject=editorMode==="text"&&editorPlacement&&editorText.trim()?{id:activeTextObjectId||"current",page:editorPage,x:editorPlacement.x,y:editorPlacement.y,text:editorText,font:editorFont,fontSize:editorFontSize,color:editorTextColor,width:editorWidth,height:editorHeight,bold:editorBold,italic:editorItalic,align:editorTextAlign}:null;
    const textObjects=collectEditorTextObjects(queuedTextObjects,activeTextObjectId,currentTextObject);
    const fontCache=new Map<string,any>();
     for(const item of textObjects){
      const target=doc.getPage(item.page-1);const {width:pw,height:ph}=target.getSize();
      const px=Math.max(0,Math.min(item.x,pw-1)),py=Math.max(0,Math.min(item.y,ph-1));
      let activeFont=fontCache.get(item.font+"|"+Boolean(item.bold)+"|"+Boolean(item.italic));
      const fontKey=item.font+"|"+Boolean(item.bold)+"|"+Boolean(item.italic);
      if(!activeFont){
       const variants:Record<string,any>={helvetica:item.bold?(item.italic?StandardFonts.HelveticaBoldOblique:StandardFonts.HelveticaBold):item.italic?StandardFonts.HelveticaOblique:StandardFonts.Helvetica,"times-roman":item.bold?(item.italic?StandardFonts.TimesRomanBoldItalic:StandardFonts.TimesRomanBold):item.italic?StandardFonts.TimesRomanItalic:StandardFonts.TimesRoman,courier:item.bold?(item.italic?StandardFonts.CourierBoldOblique:StandardFonts.CourierBold):item.italic?StandardFonts.CourierOblique:StandardFonts.Courier};
       activeFont=variants[item.font]?await doc.embedFont(variants[item.font]):await advanced.embedDocumentFont(doc,item.font,customFontFile);
       fontCache.set(fontKey,activeFont);
      }
      const color=rgb(parseInt(item.color.slice(1,3),16)/255,parseInt(item.color.slice(3,5),16)/255,parseInt(item.color.slice(5,7),16)/255);
      const pointSize=Math.max(6,Math.min(96,Number(item.fontSize)||18));
      const boxWidth=Math.max(1,Math.min(Number(item.width)||pw-px,pw-px));
      const textWidth=activeFont.widthOfTextAtSize(item.text,pointSize);
      const alignedX=item.align==="center"?px+Math.max(0,(boxWidth-textWidth)/2):item.align==="right"?px+Math.max(0,boxWidth-textWidth):px;
      target.drawText(item.text,{x:Math.min(pw-1,alignedX),y:py,size:pointSize,font:activeFont,color,maxWidth:boxWidth});
     }

    if(editorMode==="text"){
     if(!textObjects.length&&!editorGraphicObjects.length)throw Error("Add at least one text, image or signature object before exporting.");
    }else if(editorMode==="replace"&&nativeReplacementDone){
     // The original PDF text operator was replaced in place. Do not draw a cover rectangle.
    }else if(editorMode==="draw"){
     if(!editorInkStrokes.length)throw Error("Draw at least one freehand stroke on the PDF page first.");
     for(const stroke of editorInkStrokes)addPdfInkAnnotation(doc,editorPage-1,stroke,{color:editorInkColor,width:Number(editorInkWidth)||2.5,opacity:1,author:"PDFly"});
     completionNotice="Added "+editorInkStrokes.length+" freehand stroke(s) as native PDF Ink annotations. They remain selectable and editable in compatible PDF viewers.";
    }else if(["highlight","underline","strikeout"].includes(editorMode)){
     if(!selectedPdfTextItem)throw Error("Select an existing PDF text line before adding highlight, underline or strikeout markup.");
     const kind=editorMode as PdfTextMarkupKind;
     addPdfTextMarkupAnnotation(doc,editorPage-1,selectedPdfTextItem,kind,editorColor,"PDFly");
     completionNotice="Native PDF "+kind+" annotation added to the selected text. The markup remains selectable and editable in compatible PDF viewers.";
    }else{
     if(!editorPlacement)throw Error("Click the PDF preview to choose where to place the selected object.");
     const page=doc.getPage(editorPage-1);const {width:pageWidth,height:pageHeight}=page.getSize();
     const objectWidth=Math.min(Math.max(8,Number(editorWidth)||160),pageWidth);
     const objectHeight=Math.min(Math.max(8,Number(editorHeight)||48),pageHeight);
     const x=Math.max(0,Math.min(editorPlacement.x,pageWidth-objectWidth));
     const y=Math.max(0,Math.min(editorPlacement.y,pageHeight-objectHeight));
     const font=await advanced.embedDocumentFont(doc,editorFont,customFontFile);const size=Math.max(6,Math.min(96,Number(editorFontSize)||18));
     if(editorMode==="sign"&&signatureImage){const image=await doc.embedPng(signatureImage);const drawWidth=objectWidth;const drawHeight=Math.min(objectHeight,drawWidth*image.height/image.width);page.drawImage(image,{x,y,width:drawWidth,height:drawHeight});}else if(editorMode==="sign"){if(!editorText.trim())throw Error("Draw a signature or enter signature text.");const activeFont=await doc.embedFont(StandardFonts.TimesRomanItalic);page.drawText(editorText,{x,y,size:size*1.25,font:activeFont,color:parseHexColor(editorTextColor),maxWidth:pageWidth-x});}
     else if(editorMode==="image"){if(!editorImage)throw Error("Choose a JPG or PNG image first.");const bytes=await editorImage.arrayBuffer();const image=isPngFile(editorImage)?await doc.embedPng(bytes):await doc.embedJpg(bytes);let drawWidth=objectWidth;let drawHeight=drawWidth*image.height/image.width;if(drawHeight>pageHeight-y){drawHeight=pageHeight-y;drawWidth=drawHeight*image.width/image.height;}page.drawImage(image,{x,y,width:drawWidth,height:drawHeight});}
     else if(editorMode==="rectangle")page.drawRectangle({x,y,width:objectWidth,height:objectHeight,color:parseHexColor(editorColor),opacity:.35,borderColor:parseHexColor("#4b4b55"),borderWidth:1});
     else if(editorMode==="ellipse")page.drawCircle({x:x+objectWidth/2,y:y+objectHeight/2,size:Math.min(objectWidth,objectHeight)/2,color:parseHexColor(editorColor),opacity:.35,borderColor:parseHexColor("#4b4b55"),borderWidth:1});
     else if(editorMode==="area-highlight"){addPdfAreaHighlight(doc,editorPage-1,[x,y,x+objectWidth,y+objectHeight],editorColor,.35);completionNotice="Rectangular area highlight added as vector page content.";}
     else if(editorMode==="underline"||editorMode==="strikeout")page.drawLine({start:{x,y:y+(editorMode==="underline"?0:objectHeight/2)},end:{x:x+objectWidth,y:y+(editorMode==="underline"?0:objectHeight/2)},thickness:2,color:parseHexColor(editorColor)});
     else if(editorMode==="form"){await createPdfFormField(doc,page,{kind:formFieldType as "text"|"multiline"|"checkbox"|"dropdown"|"radio",x,y,width:objectWidth,height:objectHeight,options:formFieldOptions.split(",").map(value=>value.trim()).filter(Boolean)});}
     else if(editorMode==="whiteout")page.drawRectangle({x,y,width:objectWidth,height:objectHeight,color:rgb(1,1,1),opacity:1,borderColor:rgb(1,1,1),borderWidth:0});
     else if(editorMode==="link"){addPdfLinkAnnotation(doc,editorPage-1,[x,y,x+objectWidth,y+objectHeight],editorLinkType==="page"?{kind:"page",pageNumber:Number(editorLinkPage)}:{kind:editorLinkType,value:editorLink});}
    }
    for(const item of editorGraphicObjects.filter(item=>item.page>=1&&item.page<=doc.getPageCount())){const target=doc.getPage(item.page-1);const {width:pw,height:ph}=target.getSize();const boxW=Math.min(Math.max(8,Number(item.width)||160),pw),boxH=Math.min(Math.max(8,Number(item.height)||48),ph),x=Math.max(0,Math.min(item.x,pw-boxW)),y=Math.max(0,Math.min(item.y,ph-boxH));if(item.kind==="rectangle"){target.drawRectangle({x,y,width:boxW,height:boxH,color:parseHexColor(item.color||"#fff176"),opacity:.35,borderColor:parseHexColor("#4b4b55"),borderWidth:1});continue;}if(item.kind==="ellipse"){target.drawCircle({x:x+boxW/2,y:y+boxH/2,size:Math.min(boxW,boxH)/2,color:parseHexColor(item.color||"#fff176"),opacity:.35,borderColor:parseHexColor("#4b4b55"),borderWidth:1});continue;}const encoded=item.dataUrl.split(",")[1]||"";const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));const image=item.dataUrl.startsWith("data:image/jpeg")?await doc.embedJpg(bytes):await doc.embedPng(bytes);const scale=Math.min(boxW/image.width,boxH/image.height);target.drawImage(image,{x,y,width:image.width*scale,height:image.height*scale});}
    await download(await doc.save(),base(files[0].name)+"-edited.pdf");
    if(editorMode==="draw")clearEditorInkDraw();
   }
   else if(active==="organize"){
if(!organizedPages.length)throw Error("Add a PDF and keep at least one page.");const source=await PDFDocument.load(await files[0].arrayBuffer()),flattenedFormFields=flattenPdfFormsForMerge(source,files[0].name);const output=await PDFDocument.create();for(const item of organizedPages){const [copy]=await output.copyPages(source,[item.index]);copy.setRotation(degrees((copy.getRotation().angle+item.rotation)%360));output.addPage(copy);}await download(await output.save(),base(files[0].name)+"-organized.pdf");completionNotice="Pages reorganized and exported."+(flattenedFormFields?" "+flattenedFormFields+" interactive form field(s) were flattened and are now non-editable.":"");}
   else if(active==="n-up"){const sourceBytes=await files[0].arrayBuffer();const source=await PDFDocument.load(sourceBytes);const output=await PDFDocument.create();const pages=source.getPages();for(let i=0;i<pages.length;i+=2){const first=pages[i];const {width,height}=first.getSize();const sheet=output.addPage([width*2,height]);const firstEmbed=await output.embedPdf(sourceBytes,[i]);sheet.drawPage(firstEmbed[0],{x:0,y:0,width,height});if(i+1<pages.length){const secondEmbed=await output.embedPdf(sourceBytes,[i+1]);sheet.drawPage(secondEmbed[0],{x:width,y:0,width,height});}setProcessProgress(Math.round(Math.min(i+2,pages.length)/pages.length*100));}await download(await output.save(),base(files[0].name)+"-2-up.pdf");setNotice("2-up PDF created. Original page content is embedded as vector content where supported.");}
   else if(active==="grayscale"||active==="flip"){const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const pdf=await task.promise;try{const output=await PDFDocument.create();for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){const sourcePage=await pdf.getPage(pageNo);const viewport=sourcePage.getViewport({scale:1});const width=Math.ceil(viewport.width),height=Math.ceil(viewport.height);const original=document.createElement("canvas");original.width=width;original.height=height;const context=original.getContext("2d");if(!context)throw Error("This browser could not create an image canvas.");await sourcePage.render({canvasContext:context,viewport}).promise;if(active==="grayscale"){const pixels=context.getImageData(0,0,width,height);for(let i=0;i<pixels.data.length;i+=4){const gray=Math.round(.2126*pixels.data[i]+.7152*pixels.data[i+1]+.0722*pixels.data[i+2]);pixels.data[i]=gray;pixels.data[i+1]=gray;pixels.data[i+2]=gray;}context.putImageData(pixels,0,0);}else{const mirrored=document.createElement("canvas");mirrored.width=width;mirrored.height=height;const mirrorContext=mirrored.getContext("2d");if(!mirrorContext)throw Error("This browser could not create an image canvas.");const transform=getPdfFlipTransform(flipDirection,width,height);mirrorContext.translate(transform.translateX,transform.translateY);mirrorContext.scale(transform.scaleX,transform.scaleY);mirrorContext.drawImage(original,0,0);original.width=width;original.height=height;original.getContext("2d")?.drawImage(mirrored,0,0);}const png=await new Promise<Blob>((resolve,reject)=>original.toBlob(b=>b?resolve(b):reject(Error("Could not encode page image.")),"image/png"));const image=await output.embedPng(await png.arrayBuffer());const page=output.addPage([viewport.width,viewport.height]);page.drawImage(image,{x:0,y:0,width:viewport.width,height:viewport.height});sourcePage.cleanup();setProcessProgress(Math.round(pageNo/pdf.numPages*100));}await download(await output.save(),base(files[0].name)+(active==="grayscale"?"-grayscale.pdf":"-flipped.pdf"));}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}setNotice("Completed. Pages were rasterized; selectable text, links, forms and vector objects are not preserved.");}
   else if(active==="extract-images"){const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});const zip=new JSZip();let extracted=0;try{const pdf=await task.promise;try{for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){const page=await pdf.getPage(pageNo);const operatorList=await page.getOperatorList();const imageIds=new Set<string>();for(let opIndex=0;opIndex<operatorList.fnArray.length;opIndex++){const op=operatorList.fnArray[opIndex];const args=operatorList.argsArray[opIndex];if((op===pdfjs.OPS.paintImageXObject||op===pdfjs.OPS.paintInlineImageXObject)&&args?.[0]&&typeof args[0]==="string")imageIds.add(args[0]);}let imageIndex=0;for(const imageId of Array.from(imageIds)){const imageData=await new Promise<any>((resolve,reject)=>{try{page.objs.get(imageId,(value:any)=>value?resolve(value):reject(Error("An embedded image could not be decoded.")));}catch(error){reject(error);}});const width=Number(imageData.width),height=Number(imageData.height);if(!width||!height||width*height>40000000)continue;const raw=imageData.data;if(!raw)continue;const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const context=canvas.getContext("2d");if(!context)continue;const pixels=context.createImageData(width,height);if(raw.length===width*height*4)pixels.data.set(raw);else if(raw.length===width*height*3){for(let p=0,j=0;p<raw.length;p+=3,j+=4){pixels.data[j]=raw[p];pixels.data[j+1]=raw[p+1];pixels.data[j+2]=raw[p+2];pixels.data[j+3]=255;}}else continue;context.putImageData(pixels,0,0);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error("Could not encode an extracted image.")),"image/png"));zip.file("page-"+String(pageNo).padStart(3,"0")+"-image-"+String(++imageIndex).padStart(3,"0")+".png",blob);extracted++;}page.cleanup();setProcessProgress(pageNo/pdf.numPages);} }finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}if(!extracted)throw Error("No extractable raster images were found. Some PDFs store artwork as vector paths or image masks, which this tool does not export.");await download(await zip.generateAsync({type:"uint8array"}),base(files[0].name)+"-images.zip","application/zip");setNotice("Extracted "+extracted+" embedded image(s) into a ZIP archive. Vector artwork and image masks are not included.");}
   else if(active==="pdf-to-jpg"||active==="pdf-to-png"||active==="pdf-to-webp"){const zip=new JSZip();const scale=Math.max(.75,Math.min(3,Number(jpgScale)||1.5));for(let i=1;i<=1;i++){const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const pdf=await task.promise;try{for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){const page=await pdf.getPage(pageNo);const viewport=page.getViewport({scale});const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext("2d");if(!context)throw Error("This browser could not create an image canvas.");await page.render({canvasContext:context,viewport}).promise;const imageType=active==="pdf-to-png"?"image/png":active==="pdf-to-webp"?"image/webp":"image/jpeg";const imageExt=active==="pdf-to-png"?"png":active==="pdf-to-webp"?"webp":"jpg";const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error("Could not encode an image.")),imageType,active==="pdf-to-webp"?Number(webpQuality):.9));if(blob.type!==imageType)throw Error("This browser does not support WebP image export.");zip.file(`page-${String(pageNo).padStart(3,"0")}.${imageExt}`,blob);page.cleanup();}}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}}await download(await zip.generateAsync({type:"uint8array"}),base(files[0].name)+(active==="pdf-to-png"?"-png.zip":active==="pdf-to-webp"?"-webp.zip":"-jpg.zip"),"application/zip");}
   else if(active==="images"){
    const doc=await PDFDocument.create();
    for(const file of files){const image=await embedImageFile(doc,file);const page=doc.addPage([image.width,image.height]);page.drawImage(image,{x:0,y:0,width:image.width,height:image.height});}
    await download(await doc.save(),"images-to-pdf.pdf");
   }
   else if(active==="merge"){
     const out=await PDFDocument.create(),footerFont=mergeFileNames?await out.embedFont(StandardFonts.Helvetica):null;
     if(mergeCoverTitle.trim()){
      const cover=out.addPage([595.28,841.89]),titleFont=await out.embedFont(StandardFonts.HelveticaBold),subtitleFont=await out.embedFont(StandardFonts.Helvetica);
      const title=mergeCoverTitle.trim().slice(0,120),titleSize=Math.min(28,Math.max(16,520/titleFont.widthOfTextAtSize(title,1)));
      cover.drawText(title,{x:Math.max(40,(595.28-titleFont.widthOfTextAtSize(title,titleSize))/2),y:460,size:titleSize,font:titleFont,color:rgb(.12,.16,.23),maxWidth:515});
      cover.drawText("Combined PDF document",{x:40,y:425,size:12,font:subtitleFont,color:rgb(.42,.45,.5)});
     }
     const bookmarkEntries:Array<{title:string;pageIndex:number}>=[],contentsEntries:Array<{title:string;pageIndex:number}>=[];let flattenedFormFieldCount=0;
     for(const sourceFile of files){
      const firstOutputPage=out.getPageCount(),isPdf=sourceFile.type==="application/pdf"||/\.pdf$/i.test(sourceFile.name);
      if(isPdf){
       const source=await PDFDocument.load(await sourceFile.arrayBuffer()),key=sourceFile.name+"::"+sourceFile.size+"::"+sourceFile.lastModified;if(mergeFlattenForms)flattenedFormFieldCount+=flattenPdfFormsForMerge(source,sourceFile.name);else assertNoInteractiveFormFieldsForMerge(source,sourceFile.name);
       const selectedRange=(mergePageRanges[key]||"").trim(),indices=selectedRange?parseRanges(selectedRange,source.getPageCount()):source.getPageIndices();
       if(!indices.length)throw Error("Choose at least one page from "+sourceFile.name+".");
       const copied=await out.copyPages(source,indices);
       remapCopiedPageInternalLinks(source,out,indices,copied);
       for(const page of copied){
        if(mergeFileNames&&footerFont){const {width}=page.getSize(),label=sourceFile.name.length>70?sourceFile.name.slice(0,67)+"...":sourceFile.name;page.drawText(label,{x:24,y:12,size:8,font:footerFont,color:rgb(.38,.38,.38),maxWidth:width-48});}
        out.addPage(page);
       }
      }else if(isSupportedImage(sourceFile)){
       const image=await embedImageFile(out,sourceFile),page=out.addPage([image.width,image.height]);
       page.drawImage(image,{x:0,y:0,width:image.width,height:image.height});
       if(mergeFileNames&&footerFont){const {width}=page.getSize(),label=sourceFile.name.length>70?sourceFile.name.slice(0,67)+"...":sourceFile.name;page.drawText(label,{x:24,y:12,size:8,font:footerFont,color:rgb(.38,.38,.38),maxWidth:width-48});}
      }else throw Error("Unsupported merge input: "+sourceFile.name);
      if(mergeCreateBookmarks)bookmarkEntries.push({title:sourceFile.name.replace(/\.pdf$/i,"").slice(0,120)||"Document",pageIndex:firstOutputPage});
      if(mergeCreateContents)contentsEntries.push({title:sourceFile.name,pageIndex:firstOutputPage});
     }
     const contentsPageCount=mergeCreateContents?await addMergeContentsPages(out,contentsEntries,mergeCoverTitle.trim()?1:0):0;
     if(mergeCreateBookmarks&&bookmarkEntries.length){
      const outline=out.context.obj({Type:PDFName.of("Outlines"),Count:bookmarkEntries.length}),outlineRef=out.context.register(outline),refs=bookmarkEntries.map(()=>out.context.nextRef());
      const nodes=bookmarkEntries.map((entry,index)=>{const node=out.context.obj({Title:PDFHexString.fromText(entry.title),Parent:outlineRef,Dest:[out.getPage(entry.pageIndex+contentsPageCount).ref,PDFName.of("Fit")]});if(index>0)node.set(PDFName.of("Prev"),refs[index-1]);if(index<bookmarkEntries.length-1)node.set(PDFName.of("Next"),refs[index+1]);out.context.assign(refs[index],node);return refs[index];});
      outline.set(PDFName.of("First"),nodes[0]);outline.set(PDFName.of("Last"),nodes[nodes.length-1]);out.catalog.set(PDFName.of("Outlines"),outlineRef);out.catalog.set(PDFName.of("PageMode"),PDFName.of("UseOutlines"));
     }
     await download(await out.save(),"merged.pdf");
     completionNotice="Merged "+files.length+" file(s) into "+out.getPageCount()+" page(s)."+(mergeCreateBookmarks?" Source-file bookmarks were added.":"")+(contentsPageCount?" A linked contents section was added.":"")+(flattenedFormFieldCount?" "+flattenedFormFieldCount+" interactive form field(s) were flattened and are now non-editable.":"");
    }
    else if(active==="alternate-mix"){if(files.length!==2)throw Error("Choose exactly two PDF files to alternate.");const sources=await Promise.all(files.map(async file=>PDFDocument.load(await file.arrayBuffer())));const flattenedFormFields=sources.reduce((total,source,index)=>total+flattenPdfFormsForMerge(source,files[index].name),0);const out=await PDFDocument.create();const pageOrder=buildAlternatePageOrder(sources[0].getPageCount(),sources[1].getPageCount(),alternateStart);for(const item of pageOrder){const [copy]=await out.copyPages(sources[item.sourceIndex],[item.pageIndex]);out.addPage(copy);}await download(await out.save(),"alternate-mix.pdf");completionNotice="Pages alternated from both source PDFs, starting with "+(alternateStart==="first"?"the first":"the second")+" file."+(flattenedFormFields?" "+flattenedFormFields+" interactive form field(s) were flattened and are now non-editable.":"");}
    else if(active==="split-pages"){const source=await PDFDocument.load(await files[0].arrayBuffer()),flattenedFormFields=flattenPdfFormsForMerge(source,files[0].name);const total=source.getPageCount();if(!total)throw Error("This PDF has no pages to split.");const zip=new JSZip();for(let i=0;i<total;i++){const part=await PDFDocument.create();const [page]=await part.copyPages(source,[i]);part.addPage(page);zip.file(`${base(files[0].name)}-page-${String(i+1).padStart(3,"0")}.pdf`,await part.save());setProcessProgress(Math.round((i+1)/total*100));}await download(await zip.generateAsync({type:"uint8array"}),base(files[0].name)+"-pages.zip","application/zip");completionNotice=`Created ${total} individual PDF files in a ZIP archive.`+(flattenedFormFields?" "+flattenedFormFields+" interactive form field(s) were flattened and are now non-editable.":"");}
    else if(active==="split-odd-even"){const source=await PDFDocument.load(await files[0].arrayBuffer()),flattenedFormFields=flattenPdfFormsForMerge(source,files[0].name);const total=source.getPageCount();if(total<2)throw Error("A PDF needs at least two pages to separate odd and even pages.");const zip=new JSZip();for(const [label,indices] of [["odd-pages",Array.from({length:Math.ceil(total/2)},(_,i)=>i*2)],["even-pages",Array.from({length:Math.floor(total/2)},(_,i)=>i*2+1)]] as const){if(!indices.length)continue;const part=await PDFDocument.create();(await part.copyPages(source,indices)).forEach(page=>part.addPage(page));zip.file(`${base(files[0].name)}-${label}.pdf`,await part.save());}await download(await zip.generateAsync({type:"uint8array"}),base(files[0].name)+"-odd-even.zip","application/zip");completionNotice=`Separated ${total} pages into odd-page and even-page PDFs.`+(flattenedFormFields?" "+flattenedFormFields+" interactive form field(s) were flattened and are now non-editable.":"");}
     else if(active==="split-half"){const source=await PDFDocument.load(await files[0].arrayBuffer()),flattenedFormFields=flattenPdfFormsForMerge(source,files[0].name);const total=source.getPageCount();if(total<2)throw Error("A PDF needs at least two pages to split in half.");const middle=Math.ceil(total/2);const zip=new JSZip();for(const [label,indices] of [["part-1",Array.from({length:middle},(_,i)=>i)],["part-2",Array.from({length:total-middle},(_,i)=>i+middle)]] as const){const part=await PDFDocument.create();(await part.copyPages(source,[...indices])).forEach(page=>part.addPage(page));zip.file(base(files[0].name)+"-"+label+".pdf",await part.save());}await download(await zip.generateAsync({type:"uint8array"}),base(files[0].name)+"-halves.zip","application/zip");completionNotice="Split the PDF into two halves."+(flattenedFormFields?" "+flattenedFormFields+" interactive form field(s) were flattened and are now non-editable.":"");}
   else {const f=files[0];const doc=await PDFDocument.load(await f.arrayBuffer());const flattenedFormFields=["reverse-pages","split-by-text","split-by-size","split-by-bookmarks","split","delete","extract","reorder"].includes(active)?flattenPdfFormsForMerge(doc,f.name):0;const count=doc.getPageCount();const name=base(f.name);
    if(active==="split-spreads"){
      const pdfjs=await loadPdfJs();
      const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});
      try{
       const source=await task.promise;
       try{
        const output=await PDFDocument.create(),scale=1.5;
        for(let pageNo=1;pageNo<=source.numPages;pageNo++){
         const page=await source.getPage(pageNo),viewport=page.getViewport({scale}),canvas=document.createElement("canvas");
         canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
         const context=canvas.getContext("2d");if(!context)throw Error("Could not render the scanned spread.");
         context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);
         await page.render({canvasContext:context,viewport}).promise;
         const middle=splitSpreadAxis==="vertical"?Math.floor(canvas.width/2):Math.floor(canvas.height/2);
         const cuts=splitSpreadAxis==="vertical"
          ?[{x:0,y:0,width:middle,height:canvas.height},{x:middle,y:0,width:canvas.width-middle,height:canvas.height}]
          :[{x:0,y:0,width:canvas.width,height:middle},{x:0,y:middle,width:canvas.width,height:canvas.height-middle}];
         for(const cut of cuts){
          if(cut.width<1||cut.height<1)throw Error("The source page is too small to split.");
          const crop=document.createElement("canvas");crop.width=cut.width;crop.height=cut.height;
          const cropContext=crop.getContext("2d");if(!cropContext)throw Error("Could not crop the scanned spread.");
          cropContext.drawImage(canvas,cut.x,cut.y,cut.width,cut.height,0,0,cut.width,cut.height);
          const blob=await new Promise<Blob>((resolve,reject)=>crop.toBlob(value=>value?resolve(value):reject(Error("Could not encode a split page.")),"image/jpeg",0.94));
          const image=await output.embedJpg(await blob.arrayBuffer()),target=output.addPage([cut.width/scale,cut.height/scale]);
          target.drawImage(image,{x:0,y:0,width:cut.width/scale,height:cut.height/scale});
         }
         page.cleanup();setProcessProgress(Math.round(pageNo/source.numPages*100));
        }
        await download(await output.save(),base(files[0].name)+"-split-spreads.pdf");
        setNotice("Split "+source.numPages+" scanned spread(s) into "+(source.numPages*2)+" rasterized pages in reading order. The output is image-based; text and vector content are not preserved.");
       }finally{await source.destroy();}
      }catch(error){await task.destroy();throw error;}
     }
     else if(active==="page-labels"){const startAt=Number(pageLabelStart);if(!Number.isSafeInteger(startAt)||startAt<1||startAt>999999)throw Error("The starting page-label number must be between 1 and 999999.");setPdfPageLabels(doc,{style:pageLabelStyle as "D"|"R"|"r"|"A"|"a",prefix:pageLabelPrefix,startAt});await download(await doc.save(),name+"-page-labels.pdf");setNotice("Added "+pageLabelStyle+" page labels to "+count+" page(s). The PDF page labels are metadata used by compatible PDF viewers; they do not add visible text to the pages.");}
    else if(active==="text-positions"){const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const source=await task.promise;try{const pages:any[]=[];for(let pageNo=1;pageNo<=source.numPages;pageNo++){const page=await source.getPage(pageNo);const content=await page.getTextContent();const items=(content.items as any[]).filter(item=>typeof item.str==="string"&&item.str.length>0).map(item=>({text:item.str,x:Number(item.transform?.[4])||0,y:Number(item.transform?.[5])||0,width:Number(item.width)||0,height:Number(item.height)||0,fontResource:item.fontName||null,direction:item.dir||"ltr",endsLine:Boolean(item.hasEOL),transform:Array.isArray(item.transform)?item.transform:null}));pages.push({page:pageNo,width:page.view[2]-page.view[0],height:page.view[3]-page.view[1],items});page.cleanup();setProcessProgress(Math.round(pageNo/source.numPages*100));}const output={file:files[0].name,pageCount:source.numPages,coordinateUnits:"PDF points; origin at bottom-left of each page",pages};await download(new TextEncoder().encode(JSON.stringify(output,null,2)),base(files[0].name)+"-text-positions.json","application/json");setNotice("Exported positioned text from "+pages.length+" page(s). Scanned pages without a selectable text layer have empty item lists.");}finally{await source.destroy();}}catch(error){await task.destroy();throw error;}}
    else if(active==="pdf-fonts"){const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const source=await task.promise;try{const fonts=new Map<string,{family:string;pages:Set<number>;sample:string}>();for(let pageNo=1;pageNo<=source.numPages;pageNo++){const page=await source.getPage(pageNo);const content=await page.getTextContent();for(const item of content.items as any[]){if(typeof item.str!=="string"||!item.str.trim()||!item.fontName)continue;const key=String(item.fontName);const style=(content.styles as any)?.[key];const entry=fonts.get(key)||{family:String(style?.fontFamily||"Unknown"),pages:new Set<number>(),sample:""};entry.pages.add(pageNo);if(!entry.sample)entry.sample=item.str.trim().slice(0,100);fonts.set(key,entry);}page.cleanup();setProcessProgress(Math.round(pageNo/source.numPages*100));}const rows=[["font_resource","font_family","pages_used","sample_text"],...Array.from(fonts.entries()).sort((a,b)=>a[0].localeCompare(b[0])).map(([resource,entry])=>[resource,entry.family,Array.from(entry.pages).join("; "),entry.sample])];const csv=rows.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(",")).join("\r\n");await download(new TextEncoder().encode("\uFEFF"+csv),base(files[0].name)+"-fonts.csv","text/csv");setNotice("Exported "+fonts.size+" font resource(s) used by selectable PDF text. Fonts embedded only in vector artwork or image-only pages may not appear.");}finally{await source.destroy();}}catch(error){await task.destroy();throw error;}}
    else if(active==="page-size"){const rows=[["page","width_pt","height_pt","width_mm","height_mm","rotation_deg","orientation"],...doc.getPages().map((page,index)=>{const size=page.getSize();const rotation=((page.getRotation().angle%360)+360)%360;const swapped=rotation===90||rotation===270;const width=swapped?size.height:size.width;const height=swapped?size.width:size.height;return[String(index+1),size.width.toFixed(2),size.height.toFixed(2),(width*25.4/72).toFixed(2),(height*25.4/72).toFixed(2),String(rotation),width>height?"landscape":width<height?"portrait":"square"];})];const csv=rows.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(",")).join("\r\n");await download(new TextEncoder().encode("\uFEFF"+csv),name+"-page-sizes.csv","text/csv");setNotice("Exported dimensions and effective orientation for "+count+" page(s).");}
    else if(active==="reverse-pages"){const reversed=await PDFDocument.create();const reversedPages=await reversed.copyPages(doc,doc.getPageIndices().reverse());reversedPages.forEach(page=>reversed.addPage(page));await download(await reversed.save(),name+"-reversed.pdf");setNotice("Page order reversed. All original pages were retained.");}
    else if(active==="insert-blank-pages"){const positions=parseRanges(blankBefore,count);if(!positions.length)throw Error("Enter at least one page number before which to insert a blank page.");for(const pageIndex of [...positions].sort((a,b)=>b-a)){const reference=doc.getPage(pageIndex);const size=reference.getSize();doc.insertPage(pageIndex,[size.width,size.height]);}await download(await doc.save(),name+"-blank-pages-inserted.pdf");setNotice("Inserted "+positions.length+" blank page(s) before the selected original page(s).");}
    else if(active==="info"){const p=doc.getPages()[0];if(!p)throw Error("PDF contains no pages.");const report=["File: "+f.name,"Size: "+(f.size/1048576).toFixed(2)+" MB","Pages: "+count,"Title: "+(doc.getTitle()||""),"Author: "+(doc.getAuthor()||""),"Subject: "+(doc.getSubject()||""),"Creator: "+(doc.getCreator()||""),"Producer: "+(doc.getProducer()||""),"Keywords: "+doc.getKeywords(),"Creation date: "+(doc.getCreationDate()?.toISOString()||""),"Modification date: "+(doc.getModificationDate()?.toISOString()||""),"First page: "+p.getWidth().toFixed(1)+" x "+p.getHeight().toFixed(1)+" pt"].join("\n");await download(new TextEncoder().encode(report),name+"-info.txt","text/plain");}
    else if(active==="metadata"){doc.setTitle(title);doc.setAuthor(author);doc.setSubject(subject);doc.setCreator(creator);doc.setKeywords(keywords.split(",").map(keyword=>keyword.trim()).filter(Boolean));doc.setProducer("Jai PDF Tools");doc.setModificationDate(new Date());await download(await doc.save(),name+"-metadata.pdf");}
    else if(active==="edit"){if(!editText.trim())throw Error("Enter the text you want to add.");const advanced=await import("../lib/advanced-pdf");const font=await advanced.embedDocumentFont(doc,editorFont,customFontFile);const size=Math.max(6,Math.min(96,Number(fontSize)||18));const pages=targetPage==="all"?doc.getPages():[doc.getPages()[Math.max(0,Math.min(count-1,Number(targetPage)-1))]];pages.forEach(p=>p.drawText(editText,{x:48,y:48,size,font,color:rgb(.12,.12,.16),maxWidth:p.getWidth()-96}));await download(await doc.save(),name+"-edited.pdf");}
    else if(active==="sign"){if(!signature.trim())throw Error("Enter the signature text.");const font=await doc.embedFont(StandardFonts.TimesRomanItalic);const page=doc.getPages()[Math.max(0,Math.min(count-1,Number(targetPage)-1))];page.drawText(signature,{x:48,y:72,size:28,font,color:rgb(.12,.16,.35)});page.drawText(new Date().toLocaleDateString(),{x:48,y:52,size:9,font:await doc.embedFont(StandardFonts.Helvetica),color:rgb(.4,.4,.45)});await download(await doc.save(),name+"-signed.pdf");}
    else if(active==="annotate"){const page=doc.getPages()[Math.max(0,Math.min(count-1,Number(targetPage)-1))];page.drawRectangle({x:Number(markX)||0,y:Number(markY)||0,width:Math.max(1,Number(markWidth)||1),height:Math.max(1,Number(markHeight)||1),color:rgb(1,.88,.18),opacity:.32,borderColor:rgb(.9,.68,.05),borderWidth:1});await download(await doc.save(),name+"-annotated.pdf");}
    else if(active==="comment"){addPdfComment(doc,{pageIndex:Number(targetPage)-1,x:Number(markX)||0,y:Number(markY)||0,text:commentText,author:commentAuthor});await download(await doc.save(),name+"-commented.pdf");completionNotice="Added a sticky-note comment to page "+targetPage+". Open the PDF comments pane in a compatible viewer to read it."; }
    else if(active==="crop"){const margin=Number(cropMargin);if(!Number.isFinite(margin)||margin<0)throw Error("Crop margin must be zero or greater.");const pages=doc.getPages();const selected=cropRange.trim().toLowerCase()==="all"?pages.map((_,index)=>index):parseRanges(cropRange,pages.length);if(!selected.length)throw Error("Choose at least one page to crop.");selected.forEach(index=>{const page=pages[index],size=page.getSize();if(margin*2>=Math.min(size.width,size.height))throw Error("Crop margin is too large for page "+(index+1)+".");page.setCropBox(margin,margin,size.width-margin*2,size.height-margin*2);});await download(await doc.save(),name+"-cropped.pdf");setNotice("Cropped "+selected.length+" page(s). Other pages were left unchanged.");}
    else if(active==="flatten"){doc.getForm().flatten();await download(await doc.save(),name+"-flattened.pdf");}

    else if(active==="rotate"){const deg=Number(rotation);if(![90,180,270].includes(deg))throw Error("Choose a rotation of 90, 180 or 270 degrees.");const pages=doc.getPages();const selected=rotationRange.trim().toLowerCase()==="all"?pages.map((_,index)=>index):parseRanges(rotationRange,pages.length);if(!selected.length)throw Error("Choose at least one page to rotate.");selected.forEach(index=>{const page=pages[index];page.setRotation(degrees((page.getRotation().angle+deg)%360));});await download(await doc.save(),name+"-rotated.pdf");setNotice("Rotated "+selected.length+" page(s). Other pages were left unchanged.");}
   else if(active==="resize"){
    const presets:Record<string,[number,number]>={a4:[595.28,841.89],letter:[612,792],legal:[612,1008],a3:[841.89,1190.55],a5:[419.53,595.28]};const target=presets[resizePreset]||[Number(resizeWidth),Number(resizeHeight)];if(!target[0]||!target[1]||target.some(v=>!Number.isFinite(v)||v<72||v>3000))throw Error("Enter valid page dimensions between 72 and 3000 points.");
    const pages=doc.getPages();const selected=resizeRange.trim().toLowerCase()==="all"?pages.map((_,index)=>index):parseRanges(resizeRange,pages.length);if(!selected.length)throw Error("Choose at least one page to resize.");selected.forEach(index=>{const page=pages[index],old=page.getSize();page.setSize(target[0],target[1]);page.scaleContent(target[0]/old.width,target[1]/old.height);page.setMediaBox(0,0,target[0],target[1]);page.setCropBox(0,0,target[0],target[1]);});await download(await doc.save(),name+"-resized.pdf");setNotice("Resized "+selected.length+" page(s). Other pages were left unchanged.");
   }
   else if(active==="header-footer"){
    if(!headerText.trim()&&!footerText.trim())throw Error("Enter header or footer text.");const font=await doc.embedFont(StandardFonts.Helvetica);const size=Math.max(6,Math.min(24,Number(headerFontSize)||9));doc.getPages().forEach((page,index)=>{const {width,height}=page.getSize();const values=[{text:headerText,y:height-24},{text:footerText,y:12}];for(const item of values){if(!item.text.trim())continue;const text=item.text.replaceAll("{page}",String(index+1)).replaceAll("{pages}",String(count));page.drawText(text,{x:24,y:item.y,size,font,color:rgb(.2,.2,.2),maxWidth:width-48});}});await download(await doc.save(),name+"-header-footer.pdf");
   }
   else if(active==="pdf-to-ppt"){
    const pptxModule=await import("pptxgenjs");const PptxGenJS=pptxModule.default;const deck=new PptxGenJS();const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const pdf=await task.promise;try{const first=await pdf.getPage(1);const firstViewport=first.getViewport({scale:1});const slideWidth=firstViewport.width/72,slideHeight=firstViewport.height/72;deck.defineLayout({name:"JAI_CUSTOM",width:slideWidth,height:slideHeight});deck.layout="JAI_CUSTOM";first.cleanup();for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){const page=await pdf.getPage(pageNo);const viewport=page.getViewport({scale:1.5});const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext("2d");if(!context)throw Error("This browser could not create a slide image.");await page.render({canvasContext:context,viewport}).promise;const slide=deck.addSlide();slide.addImage({data:canvas.toDataURL("image/png"),x:0,y:0,w:slideWidth,h:slideHeight});page.cleanup();setProcessProgress(Math.round(pageNo/pdf.numPages*100));}const output=await deck.write({outputType:"uint8array"});await download(output as Uint8Array,base(files[0].name)+".pptx","application/vnd.openxmlformats-officedocument.presentationml.presentation");}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}setNotice("PowerPoint created with one raster image per slide. Page appearance is retained, but PDF text and objects are not editable individually.");
   }
   else if(active==="pdf-to-tiff"){
    const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const pdf=await task.promise;try{const zip=new JSZip();for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){const page=await pdf.getPage(pageNo);const viewport=page.getViewport({scale:2});const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext("2d");if(!context)throw Error("Could not create TIFF page canvas.");await page.render({canvasContext:context,viewport}).promise;zip.file(`page-${String(pageNo).padStart(4,"0")}.tiff`,encodeTiff(canvas));page.cleanup();setProcessProgress(Math.round(pageNo/pdf.numPages*100));}await download(await zip.generateAsync({type:"uint8array"}),base(files[0].name)+"-tiff.zip","application/zip");}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}setNotice("TIFF images exported at 144 DPI in a ZIP archive. The TIFF files use uncompressed RGB pixels.");
   }
   else if(active==="pdf-to-csv"){
    const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const pdf=await task.promise;try{const rows:string[]=["page,line,text"];for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){const page=await pdf.getPage(pageNo);const content=await page.getTextContent();const items=content.items.filter((item:any):item is import("pdfjs-dist/types/src/display/api").TextItem=>typeof (item as any).str==="string"&&(item as any).str.trim());const lines=new Map<number,string[]>();for(const item of items){const y=Math.round(item.transform?.[5]||0);const bucket=lines.get(y)||[];bucket.push(item.str);lines.set(y,bucket);}const ordered=Array.from(lines.entries()).sort((a,b)=>b[0]-a[0]);ordered.forEach(([_,parts],index)=>{const value=parts.join(" ").replace(/"/g,'""');rows.push(`${pageNo},${index+1},"${value}"`);});page.cleanup();setProcessProgress(Math.round(pageNo/pdf.numPages*100));}await download(new TextEncoder().encode("\uFEFF"+rows.join("\r\n")),base(files[0].name)+"-text.csv","text/csv");}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}setNotice("CSV created with page and line text. This extracts selectable text; it does not reconstruct complex table columns.");
   }
   else if(active==="rename"){
    const meta=await PDFDocument.load(await files[0].arrayBuffer());const info=[meta.getTitle(),meta.getSubject(),meta.getAuthor()].find(value=>value&&value.trim());let suggested=info||"";if(!suggested){const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});try{const pdf=await task.promise;try{const page=await pdf.getPage(1);const content=await page.getTextContent();suggested=content.items.map((item:any)=>typeof item.str==="string"?item.str:"").join(" ").trim().slice(0,80);page.cleanup();}finally{await pdf.destroy();}}catch(error){await task.destroy();throw error;}}const safe=(suggested||base(files[0].name)).normalize("NFKD").replace(/[^a-z0-9 _-]/gi,"").trim().replace(/\s+/g,"-").slice(0,64)||"document";await download(new Uint8Array(await files[0].arrayBuffer()),safe+".pdf");setNotice("PDF downloaded with a suggested filename. The original document contents were not changed.");
   }
   else if(active==="split-text"){
    const phrase=splitPhrase.trim().toLocaleLowerCase();if(!phrase)throw Error("Enter the text that marks the start of a new document.");
    const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});const source=await task.promise;const groups:number[][]=[];let current:number[]=[];
    try{for(let pageNo=1;pageNo<=source.numPages;pageNo++){const page=await source.getPage(pageNo);const content=await page.getTextContent();const text=content.items.map((item:any)=>"str" in item?item.str:"").join(" ").toLocaleLowerCase();if(text.includes(phrase)&&current.length){groups.push(current);current=[];}current.push(pageNo-1);page.cleanup();}if(current.length)groups.push(current);}finally{await source.destroy();}
    if(groups.length<2)throw Error("The phrase must appear on at least one page after the first page to create multiple files.");const zip=new JSZip();for(let i=0;i<groups.length;i++){const part=await PDFDocument.create();(await part.copyPages(doc,groups[i])).forEach(p=>part.addPage(p));zip.file(name+"-section-"+(i+1)+".pdf",await part.save());setProcessProgress((i+1)/groups.length);}await download(await zip.generateAsync({type:"uint8array"}),name+"-split-by-text.zip","application/zip");
   }
   else if(active==="split-size"){
    const maxBytes=Math.max(.1,Number(splitMaxMb)||10)*1048576;
    const groups=await buildPdfSizeGroups(doc,maxBytes,(completed,total)=>setProcessProgress(completed/total));
    const zip=new JSZip();for(let i=0;i<groups.length;i++){const part=await PDFDocument.create();(await part.copyPages(doc,groups[i])).forEach(p=>part.addPage(p));const bytes=await part.save();if(bytes.byteLength>maxBytes)throw Error("A split output exceeded the selected size limit. Increase the limit and try again.");zip.file(name+"-part-"+(i+1)+".pdf",bytes);}await download(await zip.generateAsync({type:"uint8array"}),name+"-split-by-size.zip","application/zip");
   }
   else if(active==="bates"){
    const start=Math.max(1,Math.floor(Number(batesStart)||1));const prefix=batesPrefix.trim();if(!prefix)throw Error("Enter a Bates prefix.");const font=await doc.embedFont(StandardFonts.Helvetica);doc.getPages().forEach((p,i)=>{const {width}=p.getSize();const label=prefix+"-"+String(start+i).padStart(6,"0");p.drawText(label,{x:width-150,y:18,size:9,font,color:rgb(.2,.2,.2)});});await download(await doc.save(),name+"-bates-numbered.pdf");
   }
   else if(active==="remove-annotations"){
    const selection=annotationRemovalCategory==="all"?"all":[annotationRemovalCategory];
    const flattenedForms=selection==="all"||annotationRemovalCategory==="forms"?flattenPdfFormsForMerge(doc,files[0].name):0;
    const removed=removePdfAnnotationsByCategory(doc,selection);
    const totalRemoved=flattenedForms+removed;
    if(!totalRemoved)throw Error("No annotations of the selected type were found in this PDF.");
    await download(await doc.save(),name+"-without-"+(annotationRemovalCategory==="all"?"all-annotations":annotationRemovalCategory+"-annotations")+".pdf");
    setNotice("Removed "+totalRemoved+" "+(annotationRemovalCategory==="all"?"annotation(s)":annotationRemovalCategory+" annotation(s)")+"."+(flattenedForms?" Form field appearances remain visible as static page content.":"")+" Other annotation categories were preserved.");
   }
   else if(active==="remove-links"){
    const removed=removePdfHyperlinks(doc);
    if(!removed)throw Error("No clickable link annotations were found in this PDF.");
    await download(await doc.save(),name+"-without-links.pdf");
    setNotice("Removed "+removed+" hyperlink annotation(s). Comments, form fields and other annotations were preserved.");
   }
   else if(active==="bookmarks"){    const entries=bookmarkLines.split("\n").map(line=>{const parts=line.split("|");return{page:Number(parts[0]?.trim()),title:parts.slice(1).join("|").trim()};}).filter(item=>item.title);
    if(!entries.length)throw Error("Add at least one bookmark as page number | title.");
    for(const item of entries){if(!Number.isInteger(item.page)||item.page<1||item.page>count)throw Error("Bookmark page numbers must be between 1 and "+count+".");}
    const outline=doc.context.obj({Type:PDFName.of("Outlines"),Count:entries.length});const outlineRef=doc.context.register(outline);const refs=entries.map(()=>doc.context.nextRef());
    const nodes=entries.map((item,index)=>{const node=doc.context.obj({Title:PDFHexString.fromText(item.title),Parent:outlineRef,Dest:[doc.getPage(item.page-1).ref,PDFName.of("Fit")]});if(index>0)node.set(PDFName.of("Prev"),refs[index-1]);if(index<entries.length-1)node.set(PDFName.of("Next"),refs[index+1]);doc.context.assign(refs[index],node);return refs[index];});
    outline.set(PDFName.of("First"),nodes[0]);outline.set(PDFName.of("Last"),nodes[nodes.length-1]);doc.catalog.set(PDFName.of("Outlines"),outlineRef);doc.catalog.set(PDFName.of("PageMode"),PDFName.of("UseOutlines"));await download(await doc.save(),name+"-bookmarked.pdf");
   }
   else if(active==="split-bookmarks"){
    const pdfjs=await loadPdfJs();const task=pdfjs.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),isEvalSupported:false});const source=await task.promise;let outline:any[]=[];
    try{
     const raw=await source.getOutline();const flatten=(items:any[])=>{for(const item of items||[]){outline.push(item);if(item.items?.length)flatten(item.items);}};flatten(raw||[]);
     const starts:{page:number;title:string}[]=[];
     for(const item of outline){if(!item.dest)continue;try{const dest=typeof item.dest==="string"?await source.getDestination(item.dest):item.dest;if(dest?.[0]){const page=await source.getPageIndex(dest[0]);if(Number.isInteger(page)&&page>=0)starts.push({page,title:item.title||"Bookmark"});}}catch{}}
     const sections=buildPdfBookmarkSections(source.numPages,starts);const zip=new JSZip();
     for(let i=0;i<sections.length;i++){const section=sections[i];const part=await PDFDocument.create();(await part.copyPages(doc,section.pageIndices)).forEach(p=>part.addPage(p));const safe=section.title.replace(/[^a-z0-9-_ ]/gi,"").trim().replace(/\\s+/g,"-").slice(0,50)||"section";zip.file((i+1)+"-"+safe+".pdf",await part.save());setProcessProgress((i+1)/sections.length);}
     await download(await zip.generateAsync({type:"uint8array"}),name+"-split-by-bookmarks.zip","application/zip");
    }finally{await source.destroy();}
   }
    else if(active==="split"){const groups=range.split(",").map(s=>parseRanges(s,count)).filter(a=>a.length);if(!groups.length)throw Error("Enter page ranges such as 1-3,4-6.");const zip=new JSZip();for(let i=0;i<groups.length;i++){const part=await PDFDocument.create();(await part.copyPages(doc,groups[i])).forEach(p=>part.addPage(p));zip.file(`${name}-part-${i+1}.pdf`,await part.save());}const blob=await zip.generateAsync({type:"uint8array"});await download(blob,name+"-split.zip","application/zip");}
    else if(active==="delete"||active==="extract"||active==="reorder"){const chosen=parseRanges(range,count,active==="reorder");if(active==="reorder"&&(chosen.length!==count||new Set(chosen).size!==count))throw Error(`Enter every page exactly once in the desired order (1-${count}).`);const indices=active==="delete"?doc.getPageIndices().filter(i=>!chosen.includes(i)):chosen;if(!indices.length)throw Error("You cannot remove every page.");const out=await PDFDocument.create();(await out.copyPages(doc,indices)).forEach(p=>out.addPage(p));await download(await out.save(),name+`-${active}.pdf`);}
    else if(active==="watermark"||active==="page-numbers"){
    if(active==="watermark"&&watermarkImageMode){
     if(!watermarkImageFile)throw Error("Choose a PNG or JPG image for the watermark.");
     const bytes=await watermarkImageFile.arrayBuffer();
     const image=isPngFile(watermarkImageFile)?await doc.embedPng(bytes):await doc.embedJpg(bytes);
     const scale=Math.max(.1,Math.min(.8,Number(watermarkImageScale)||.35));
     doc.getPages().forEach(page=>{const {width,height}=page.getSize();const fit=Math.min(width*.7/image.width,height*.7/image.height)*scale/.7;const drawWidth=image.width*fit,drawHeight=image.height*fit;page.drawImage(image,{x:(width-drawWidth)/2,y:(height-drawHeight)/2,width:drawWidth,height:drawHeight,opacity:.24});});
    }else{
     if(active==="watermark"&&!watermark.trim())throw Error("Enter watermark text or choose an image.");
     const advanced=await import("../lib/advanced-pdf");
     const font=active==="watermark"?await advanced.embedDocumentFont(doc,editorFont,customFontFile):await doc.embedFont(StandardFonts.Helvetica);
     doc.getPages().forEach((page,index)=>{const {width,height}=page.getSize();if(active==="watermark")page.drawText(watermark,{x:width*.18,y:height*.48,size:30,font,color:rgb(.55,.58,.64),opacity:.24,rotate:degrees(-28)});else {
       const start=Number(pageNumberStart);
       if(!Number.isSafeInteger(start)||start<1||start>999999)throw Error("The starting page number must be between 1 and 999999.");
       const size=Math.max(6,Math.min(24,Number(pageNumberFontSize)||10));
       const label=(pageNumberFormat.trim()||"{page}").replaceAll("{page}",String(start+index)).replaceAll("{pages}",String(count));
       const textWidth=font.widthOfTextAtSize(label,size),parts=pageNumberPosition.split("-");
       const x=parts[1]==="left"?24:parts[1]==="right"?Math.max(12,width-24-textWidth):(width-textWidth)/2;
       const y=parts[0]==="top"?height-24-size:24;
       page.drawText(label,{x:Math.max(12,Math.min(width-textWidth-12,x)),y,size,font,color:rgb(.35,.38,.43)});
      }});
    }
    await download(await doc.save(),name+`-${active}.pdf`);if(flattenedFormFields)completionNotice+=" "+flattenedFormFields+" interactive form field(s) were flattened and are now non-editable.";
   }
   }
   setNotice(completionNotice);
  }catch(e){setNotice(e instanceof Error?e.message:"Could not process this file. It may be encrypted or malformed.");}finally{setBusy(false);}
 }
 function open(id:ToolId){setActive(id);setEditorMode("text");setSelectedPdfTextItem(null);setEditorText("");setFiles([]);setWorkflowSteps([]);setMergeCreateBookmarks(false);setCommentText("");setCommentAuthor("");setRange("1-2");setOrganizedPages([]);setPageHistory([]);setPageRedoHistory([]);setEditorPage(1);setEditorPreview("");setEditorPlacement(null);setActiveGraphicObjectId(null);setEditorGraphicObjects([]);setEditorGraphicObjectUndo([]);setEditorGraphicObjectRedo([]);setFormFields([]);setEditorImage(null);setWatermarkImageFile(null);setWatermarkImageMode(false);setCertificateFile(null);setCustomFontFile(null);setPassword("");setPasswordConfirm("");setCertificatePassphrase("");setFontSearch("");setNotice("");setProcessProgress(0);}
 return <main className="shell">
  <header className="topbar"><button className="brand" onClick={()=>setActive("home")} aria-label="PDFly home"><img src="/jai/logo.svg?v=green-contrast-2" alt="PDFly" className="brand-logo"/></button><nav><button onClick={()=>{setActive("home");setCategory("All tools");setSearch("");document.getElementById("pdfly-tools")?.scrollIntoView({behavior:"smooth"});}}>Tools</button><button onClick={()=>document.getElementById("pdfly-features")?.scrollIntoView({behavior:"smooth"})}>Features</button><button onClick={()=>document.getElementById("pdfly-pricing")?.scrollIntoView({behavior:"smooth"})}>Pricing</button><button onClick={()=>document.getElementById("pdfly-download")?.scrollIntoView({behavior:"smooth"})}>Download</button></nav><button type="button" className="theme-toggle" onClick={()=>setDarkMode(v=>!v)} aria-label={darkMode?"Switch to light mode":"Switch to dark mode"} title={darkMode?"Switch to light mode":"Switch to dark mode"}>{darkMode?"☀":"☾"} <span>{darkMode?"Light mode":"Dark mode"}</span></button><div className="privacy"><ShieldCheck size={16}/> 100% private · Files stay on your device</div><button className="header-cta" onClick={installPdfly}>{installed?"Installed":installPrompt?"Install App":"Install on Windows"} <ArrowRight size={15}/></button></header>
  <div className={`layout ${active==="home"?"home-layout":""}`}><aside><b>WORKSPACE</b><button onClick={()=>{setActive("home");setCategory("All tools")}}>Dashboard</button><b>PDF TOOLS</b>{groups.map(g=><button className={category===g?"selected":""} key={g} onClick={()=>{setCategory(g);setActive("home")}}>{g}</button>)}<div className="side-note"><ShieldCheck/>Your files stay private. PDF operations run locally in your browser.</div></aside>
   <section className="main">
    {active==="home"?<div className="sejda-home">
      <section className="landing-hero landing-hero-centered">
<div className="landing-copy landing-copy-centered"><div className="landing-eyebrow"><span>✦</span> PDFLY · FREE ONLINE PDF TOOLS</div><h1>Edit PDF Online<br/><em>Free &amp; Fast</em></h1><p>No signup. No watermark. 100% secure and privacy-first. Edit, merge, convert and sign PDFs right in your browser.</p><div className="landing-actions"><button className="landing-primary" onClick={()=>open("editor")}><PenLine size={17}/> Edit PDF <ArrowRight size={16}/></button><button className="landing-secondary" onClick={()=>{setCategory("All tools");setSearch("");}}>Explore All Tools</button></div><div className="landing-proof"><span>✓ No signup</span><span>✓ Free tools</span><span>✓ Files stay on your device</span></div></div>
<div className="landing-upload landing-drop-card" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void choose(e.dataTransfer.files)}}><div className="upload-glow"><Upload size={54}/></div><b>📄 Drag &amp; Drop Your PDF Here</b><span>or click below to browse from your device</span><button onClick={()=>open("editor")}><FolderOpen size={17}/> Choose PDF File</button><small>PDF files are processed locally in your browser</small></div></section><section className="popular-section" id="pdfly-features">
       <div className="catalog-heading"><div><span className="catalog-kicker">GET STARTED</span><h2>Most popular PDF tools</h2><p>Quick access to the tools people use most</p></div><button className="text-link" onClick={()=>{setCategory("All tools");setSearch("");}}>View all tools <ArrowRight size={15}/></button></div>
       <div className="popular-grid">{["editor","merge","split","compress","pdf-to-word","protect"].map(id=>tools.find(t=>t.id===id)).filter((t):t is Tool=>Boolean(t)).map(t=>{const Icon=t.icon;return <button className="popular-tool" key={t.id} onClick={()=>open(t.id)}><span className="popular-icon"><Icon size={21}/></span><span className="popular-copy"><b>{t.name}</b><small>{t.description}</small></span><ArrowRight className="popular-arrow" size={16}/></button>})}</div>
      </section>
      <section className="catalog-section" id="pdfly-tools">
       <div className="catalog-heading"><div><span className="catalog-kicker">EXPLORE THE WORKSPACE</span><h2>All PDF tools</h2><p>Choose a task or search for exactly what you need</p></div><span className="tool-count">{visible.length} tools</span></div>
       <div className="catalog-controls"><div className="search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search PDF tools…"/></div><div className="category-tabs">{groups.map(g=><button className={category===g?"active":""} key={g} onClick={()=>setCategory(g)}>{g}</button>)}</div></div>
       {catalogSections.map(section=>{const sectionTools=visible.filter(t=>section.ids.includes(t.id));if(!sectionTools.length)return null;return <div className="catalog-group" key={section.title}><h3>{section.title}</h3><div className="grid">{sectionTools.map(t=>{const Icon=t.icon;return <button className="tool" key={t.id} onClick={()=>open(t.id)}><span><Icon size={21}/></span><b>{t.name}<ArrowRight size={14}/></b><p>{t.description}</p></button>})}</div></div>})}
       {!visible.length&&<div className="empty-tools">No tools match that search. Try a different keyword.</div>}
      </section>
      <section className="pdfly-pricing-section" id="pdfly-pricing">
       <div className="catalog-heading"><div><span className="catalog-kicker">SIMPLE, TRANSPARENT PLANS</span><h2>Choose the way you work</h2><p>Start free and use the PDF tools you need, right in your browser.</p></div></div>
       <div className="pdfly-pricing-grid">
        <article className="pdfly-price-card"><span className="plan-icon">✦</span><h3>Free</h3><h2>$0 <small>/ forever</small></h2><p>For everyday PDF tasks</p><ul><li>✓ Edit and organize PDFs</li><li>✓ Merge and split files</li><li>✓ Basic PDF tools</li></ul><button onClick={()=>open("editor")}>Get started free</button></article>
        <article className="pdfly-price-card"><span className="plan-icon">✎</span><h3>PDF editing</h3><h2>Free <small>/ online</small></h2><p>For people who work with documents</p><ul><li>✓ Add and replace text</li><li>✓ Images, signatures and shapes</li><li>✓ Export edited PDFs</li></ul><button onClick={()=>open("editor")}>Edit a PDF</button></article>
        <article className="pdfly-price-card featured"><span className="plan-icon">▦</span><h3>All tools</h3><h2>Explore <small>/ workspace</small></h2><p>For more advanced PDF tasks</p><ul><li>✓ Convert and optimize files</li><li>✓ Organize and protect PDFs</li><li>✓ Discover the full toolset</li></ul><button onClick={()=>{setCategory("All tools");setSearch("");document.getElementById("pdfly-tools")?.scrollIntoView({behavior:"smooth"});}}>Explore all tools</button></article>
        <article className="pdfly-price-card"><span className="plan-icon">✍</span><h3>Sign &amp; protect</h3><h2>Free <small>/ online</small></h2><p>For secure document workflows</p><ul><li>✓ Add a signature</li><li>✓ Protect supported PDFs</li><li>✓ Keep files on your device</li></ul><button onClick={()=>open("sign")}>Sign a PDF</button></article>
        <article className="pdfly-price-card"><span className="plan-icon">⌘</span><h3>Team</h3><h2>Coming soon</h2><p>For teams and businesses</p><ul><li>✓ Browser-based tools</li><li>✓ No account required today</li><li>✓ More collaboration features planned</li></ul><button onClick={()=>setNotice("Team features are not available yet. You can use the free PDF tools today.")}>Learn more</button></article>
       </div>
      </section>
      <section className="pdfly-download-section" id="pdfly-download"><div><span className="catalog-kicker">WORK OFFLINE, WHEN AVAILABLE</span><h2>Use PDFly on your desktop</h2><p>Install PDFly as an app for quick access and supported offline use on your computer.</p><div className="download-platforms"><span>▦ Windows</span><span>◉ macOS</span><span>◈ Linux · Browser</span></div></div><button className="landing-primary" onClick={installPdfly}>{installed?"PDFly Installed":installPrompt?"Install PDFly App":"Install PDFly"} <ArrowRight size={16}/></button></section>
      <footer className="pdfly-footer"><span>© 2026 PDFly</span><span>Privacy-first PDF tools · Files stay on your device</span><button onClick={()=>{setActive("home");setCategory("All tools");window.scrollTo({top:0,behavior:"smooth"});}}>Back to top ↑</button></footer>
      <div className="banner"><ShieldCheck/> <div><b>Your files stay yours.</b><p>Jai processes supported PDF tasks locally in your browser. Documents are not uploaded to an application server.</p></div></div>
     </div>:<div className={`workspace ${active==="editor"?"workspace-editor":""}`}><button className="back" onClick={()=>setActive("home")}>← All tools</button><h1>{selected?.name}</h1><p>{selected?.description}</p><div className="panel"><h3>1. Add your files</h3><div className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void choose(e.dataTransfer.files)}}><Upload size={30}/><b>Drop files here</b><span>or browse from your device</span><button onClick={()=>fileRef.current?.click()}><FolderOpen size={16}/> Choose files</button><input ref={fileRef} hidden type="file" multiple={active==="merge"||active==="images"||active==="alternate-mix"||active==="compare"} accept={active==="images"?"image/jpeg,image/png,image/webp":active==="merge"?"application/pdf,image/jpeg,image/png,image/webp":active==="word-to-pdf"?".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document":active==="excel-to-pdf"?".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/pdf"} onChange={e=>{void choose(e.target.files);e.currentTarget.value="";}}/><small>{active==="merge"?"Select multiple PDFs and/or JPG, PNG or WebP images":active==="alternate-mix"?"Select two PDFs in the order to alternate":active==="compare"?"Select two PDF versions to compare":active==="images"?"JPG, PNG and WebP supported":active==="word-to-pdf"?"Select one DOCX file":active==="excel-to-pdf"?"Select one XLSX or CSV file":active==="organize"?"Select one PDF · Preview pages and drag to reorder":active==="editor"||active==="redact"?"Select one PDF · Click the preview to place content":"Select one PDF · Files stay on your device"}</small></div>
    {active==="find"&&<><label>Word or phrase to find<input value={findQuery} onChange={e=>{setFindQuery(e.target.value);setFindResults([]);}} placeholder="Enter text to search"/></label><small className="hint">Searches selectable PDF text locally, case-insensitively. Scanned pages without an OCR text layer are not searchable; run OCR first.</small>{findResults.length>0&&<section className="form-editor"><b>Search results</b>{findResults.map(result=><div className="file" key={result.page}><FileText size={17}/><span><b>Page {result.page}</b> · {result.matches} match(es)<small>{result.excerpt}</small></span></div>)}</section>}{notice&&findResults.length===0&&notice.startsWith("No matches")&&<small className="hint">{notice}</small>}</>}
    {active==="workflow"&&<section className="form-editor workflow-builder">
      <div className="editor-preview-head"><b>Build your PDF workflow</b><small>{workflowSteps.length} step(s) · runs from top to bottom</small></div>
      <p className="hint">Add operations in the order you want them applied. Each step receives the output of the previous step. Everything runs locally in this browser.</p>
      {workflowSteps.map((step,index)=><div className="workflow-step" key={step.id}>
       <div className="workflow-step-head"><b>Step {index+1}</b><div className="workflow-step-actions"><button type="button" className="secondary-action" disabled={index===0} onClick={()=>setWorkflowSteps(list=>{const next=[...list];[next[index-1],next[index]]=[next[index],next[index-1]];return next;})}>↑</button><button type="button" className="secondary-action" disabled={index===workflowSteps.length-1} onClick={()=>setWorkflowSteps(list=>{const next=[...list];[next[index+1],next[index]]=[next[index],next[index+1]];return next;})}>↓</button><button type="button" className="secondary-action" onClick={()=>setWorkflowSteps(list=>list.filter(item=>item.id!==step.id))}>Remove</button></div></div>
       <label>Operation<select value={step.action} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,action:e.target.value,value:e.target.value==="remove-annotations"?"all":""}:item))}>
        <option value="rotate">Rotate all pages</option><option value="rotate-selected">Rotate selected pages</option><option value="delete-selected">Delete selected pages</option><option value="keep-selected">Keep selected pages only</option><option value="watermark">Add text watermark</option><option value="page-numbers">Add page numbers</option><option value="resize-a4">Resize pages to A4</option><option value="flatten-forms">Flatten interactive forms</option><option value="metadata-title">Set document title</option><option value="metadata-author">Set document author</option><option value="metadata-subject">Set document subject</option><option value="metadata-creator">Set document creator</option><option value="metadata-keywords">Set document keywords</option><option value="crop-margins">Crop equal margins</option><option value="remove-annotations">Remove selected annotation type</option><option value="remove-links">Remove hyperlinks only</option><option value="bates">Add Bates numbering</option><option value="header-footer">Add header and footer</option>
       </select></label>
       {step.action==="remove-annotations"&&<label>Annotation type<select value={step.value||"all"} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))}><option value="all">All annotations</option><option value="markup">Highlights, underlines and strikeouts</option><option value="comments">Comments and sticky notes</option><option value="links">Hyperlinks</option><option value="forms">Form fields</option><option value="drawings">Freehand and shapes</option><option value="stamps">Stamps</option><option value="other">Other annotation types</option></select></label>}
       {step.action==="rotate"&&<label>Rotation<select value={step.value||"90"} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))}><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">270° clockwise</option></select></label>}
       {step.action==="rotate-selected"&&<><label>Pages to rotate<input value={step.value.split("|")[0]||""} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value+"|"+(item.value.split("|")[1]||"90")}:item))} placeholder="e.g. 1, 3-5, 8"/></label><label>Rotation<select value={step.value.split("|")[1]||"90"} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:(item.value.split("|")[0]||"1")+"|"+e.target.value}:item))}><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">270° clockwise</option></select></label></>}
       {(step.action==="delete-selected"||step.action==="keep-selected")&&<label>{step.action==="keep-selected"?"Pages to keep":"Pages to delete"}<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="e.g. 1, 3-5, 8"/></label>}
       {step.action==="watermark"&&<label>Watermark text<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="Jai PDF Tools"/></label>}
       {step.action==="page-numbers"&&<label>Number format<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="Page {page} of {pages}"/></label>}
       {step.action==="metadata-title"&&<label>Document title<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="Enter document title"/></label>}
       {step.action==="metadata-author"&&<label>Document author<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="Enter author name"/></label>}
       {step.action==="metadata-subject"&&<label>Document subject<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="Enter document subject"/></label>}
       {step.action==="metadata-creator"&&<label>Document creator<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="Application or organization"/></label>}
       {step.action==="metadata-keywords"&&<label>Document keywords<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="contract, finance, 2026"/></label>}
       {step.action==="crop-margins"&&<label>Margin to crop (points)<input type="number" min="0" value={step.value||"24"} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))}/></label>}{step.action==="bates"&&<label>Bates prefix<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="JAI"/></label>}{step.action==="header-footer"&&<label>Header and footer (separate with |)<input value={step.value} onChange={e=>setWorkflowSteps(list=>list.map(item=>item.id===step.id?{...item,value:e.target.value}:item))} placeholder="Confidential | Page {page} of {pages}"/></label>}
      </div>)}
      <button type="button" className="secondary-action" onClick={()=>setWorkflowSteps(list=>[...list,{id:Date.now()+Math.floor(Math.random()*1000),action:"rotate",value:"90"}])}>＋ Add workflow step</button>
      <small className="hint">Available steps: rotate all or selected pages, keep selected pages, delete selected pages, watermark, page numbering, A4 resize, flatten forms, set title/author/subject/creator/keywords, crop margins, remove all or selected annotation categories, Bates numbering and header/footer. Use Secure Redaction separately when you need permanent content removal.</small>
     </section>}
    {active==="html-to-pdf"&&<label>HTML source<textarea rows={14} value={htmlSource} onChange={e=>setHtmlSource(e.target.value)} spellCheck={false}/></label>}
    {files.map((f,i)=><div className="file" key={i}><FileText size={17}/>{f.name} <small>{(f.size/1048576).toFixed(2)} MB</small>{active==="merge"&&<><button type="button" aria-label={`Move ${f.name} up`} disabled={i===0} onClick={()=>setFiles(prev=>{const next=[...prev];[next[i-1],next[i]]=[next[i],next[i-1]];return next;})}>↑</button><button type="button" aria-label={`Move ${f.name} down`} disabled={i===files.length-1} onClick={()=>setFiles(prev=>{const next=[...prev];[next[i],next[i+1]]=[next[i+1],next[i]];return next;})}>↓</button></>}<button aria-label={`Remove ${f.name}`} onClick={()=>setFiles(prev=>prev.filter((_,n)=>n!==i))}><X size={16}/></button>{active==="merge"&&(f.type==="application/pdf"||/\.pdf$/i.test(f.name))&&<label className="merge-range">Pages to include (blank = all)<input value={mergePageRanges[f.name+"::"+f.size+"::"+f.lastModified]||""} onChange={e=>setMergePageRanges(prev=>({...prev,[f.name+"::"+f.size+"::"+f.lastModified]:e.target.value}))} placeholder="e.g. 1-3, 5, 8-10"/></label>}</div>)}
    {active==="merge"&&<><button type="button" className="secondary-action" onClick={()=>setFiles(current=>[...current].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:"base"})))}>Sort files A–Z</button><label>Optional cover page title<input value={mergeCoverTitle} onChange={e=>setMergeCoverTitle(e.target.value)} placeholder="e.g. Project report · December 2026"/></label><small className="hint">When a title is entered, Jai adds a clean title page before the merged PDFs.</small><label className="check-row"><input type="checkbox" checked={mergeFileNames} onChange={e=>setMergeFileNames(e.target.checked)}/> Add source filename to each page footer</label><label className="check-row"><input type="checkbox" checked={mergeCreateBookmarks} onChange={e=>setMergeCreateBookmarks(e.target.checked)}/> Create PDF bookmarks from source filenames</label><small className="hint">Each source PDF gets a top-level bookmark pointing to its first included page in the merged document.</small><label className="check-row"><input type="checkbox" checked={mergeFlattenForms} onChange={e=>setMergeFlattenForms(e.target.checked)}/> Flatten interactive form fields before merging</label><small className="hint">Keeps filled form appearances visible in the merged PDF. Flattened fields can no longer be edited or filled; turn this off to stop if a source contains forms.</small><label className="check-row"><input type="checkbox" checked={mergeCreateContents} onChange={e=>setMergeCreateContents(e.target.checked)}/> Add a clickable table of contents</label><small className="hint">Adds a contents section after the optional cover page. Each source entry links to the first page included from that file; long lists continue on additional pages.</small></>}{active==="alternate-mix"&&<label>Start alternating with<select value={alternateStart} onChange={event=>setAlternateStart(event.target.value as AlternateStart)}><option value="first">First selected PDF</option><option value="second">Second selected PDF</option></select><small className="hint">Pages alternate one at a time. If one PDF runs out first, the remaining pages from the other PDF are appended in order. Interactive forms are flattened so their visible values remain in the output.</small></label>}
    {["split","delete","extract","reorder"].includes(active)&&<label>{active==="split"?"Output page ranges":active==="reorder"?"New page order":"Page numbers or ranges"}<input value={range} onChange={e=>setRange(e.target.value)} placeholder="e.g. 1-3,4-6"/></label>}
    {active==="split-size"&&<><label>Maximum target size (MB)<input type="number" min="0.1" step="0.5" value={splitMaxMb} onChange={e=>setSplitMaxMb(e.target.value)}/></label><small className="hint">Pages stay intact. A single page can exceed the target size; actual sizes may vary slightly after serialization.</small></>}
    {active==="split-text"&&<><label>Start a new file when a page contains<input value={splitPhrase} onChange={e=>setSplitPhrase(e.target.value)} placeholder="e.g. Chapter"/></label><small className="hint">Uses selectable PDF text. Matching pages start new output sections. Run OCR first for scanned pages.</small></>}
    {active==="bates"&&<><label>Bates prefix<input value={batesPrefix} onChange={e=>setBatesPrefix(e.target.value)} placeholder="e.g. ACME"/></label><label>Starting number<input type="number" min="1" value={batesStart} onChange={e=>setBatesStart(e.target.value)}/></label><small className="hint">Adds sequential identifiers at the bottom-right of each page, with six-digit zero padding.</small></>}
    {active==="bookmarks"&&<><label>Bookmark entries (one per line: page number | title)<textarea rows={6} value={bookmarkLines} onChange={e=>setBookmarkLines(e.target.value)} placeholder={"1 | Introduction\n5 | Appendix"}/></label><small className="hint">Creates top-level clickable bookmarks in the PDF outline. Page numbers must refer to existing pages.</small></>}
    {active==="edit-links"&&<section className="form-editor"><div className="editor-preview-head"><b>Existing PDF hyperlinks</b><small>{pdfHyperlinks.length} links found</small></div>{pdfHyperlinks.length?pdfHyperlinks.map((link,index)=><label className="form-field" key={link.pageIndex+"-"+link.annotationIndex}><span><input type="radio" name="pdf-link-choice" checked={selectedPdfHyperlink===index} disabled={link.kind==="other"} onChange={()=>{setSelectedPdfHyperlink(index);setReplacementLinkType(link.kind==="internal"?"page":link.kind as "web"|"email"|"phone");setReplacementLinkUrl(link.kind==="email"?(link.url||"").replace(/^mailto:/i,""):link.kind==="phone"?(link.url||"").replace(/^tel:/i,""):link.url||"");setReplacementLinkPage(String(link.destinationPageNumber||1));}}/> Page {link.pageIndex+1} · {link.kind==="web"?"Website link":link.kind==="email"?"Email link":link.kind==="phone"?"Phone link":link.kind==="internal"?"Internal page link":"Other link"}</span><small>{link.url||(link.destinationPageNumber?"Page "+link.destinationPageNumber:"Internal or unsupported destination")}</small></label>):<div className="organizer-loading">No link annotations were found in this PDF.</div>}<label>Destination type<select value={replacementLinkType} onChange={e=>setReplacementLinkType(e.target.value as "web"|"email"|"phone"|"page")}><option value="web">Website URL</option><option value="email">Email address</option><option value="phone">Phone number</option><option value="page">Page in this PDF</option></select></label>{replacementLinkType==="page"?<label>Destination page<input type="number" min="1" value={replacementLinkPage} onChange={e=>setReplacementLinkPage(e.target.value)} placeholder="Page number"/></label>:<label>{replacementLinkType==="web"?"Website URL":replacementLinkType==="email"?"Email address":"Phone number"}<input type={replacementLinkType==="web"?"url":replacementLinkType==="email"?"email":"tel"} value={replacementLinkUrl} onChange={e=>setReplacementLinkUrl(e.target.value)} placeholder={replacementLinkType==="web"?"https://example.com":replacementLinkType==="email"?"name@example.com":"+1 415 555 0100"}/></label>}<small className="hint">Retarget website, email, phone and internal-page links. Link rectangles, borders and unrelated annotation properties are preserved. Unsupported actions remain visible but read-only.</small></section>}
    {active==="replace-link-host"&&<section className="form-editor"><div className="editor-preview-head"><b>Bulk hyperlink domain migration</b><small>All matching web links</small></div><label>Current domain<input value={oldLinkHost} onChange={e=>setOldLinkHost(e.target.value)} placeholder="old.example.com"/></label><label>Replacement domain<input value={newLinkHost} onChange={e=>setNewLinkHost(e.target.value)} placeholder="new.example.com"/></label><small className="hint">Enter domain names only (a protocol is optional). Every HTTP/HTTPS web link whose hostname matches the current domain will be updated. Each link keeps its original scheme, path, query and fragment. Internal destinations and other annotations are untouched.</small></section>}
    {active==="resize"&&<><label>Pages to resize<input value={resizeRange} onChange={e=>setResizeRange(e.target.value)} placeholder="all or 1-3,5"/></label><label>Paper size<select value={resizePreset} onChange={e=>setResizePreset(e.target.value)}><option value="a4">A4</option><option value="letter">US Letter</option><option value="legal">US Legal</option><option value="a3">A3</option><option value="a5">A5</option><option value="custom">Custom dimensions</option></select></label>{resizePreset==="custom"&&<div className="option-grid"><label>Width (pt)<input type="number" min="72" max="3000" value={resizeWidth} onChange={e=>setResizeWidth(e.target.value)}/></label><label>Height (pt)<input type="number" min="72" max="3000" value={resizeHeight} onChange={e=>setResizeHeight(e.target.value)}/></label></div>}<small className="hint">Scales page content to fit the selected dimensions. Values are PDF points (72 points = 1 inch).</small></>}
    {active==="header-footer"&&<><label>Header text<input value={headerText} onChange={e=>setHeaderText(e.target.value)} placeholder="Company name"/></label><label>Footer text<input value={footerText} onChange={e=>setFooterText(e.target.value)} placeholder="Confidential · Page {page} of {pages}"/></label><label>Font size<input type="number" min="6" max="24" value={headerFontSize} onChange={e=>setHeaderFontSize(e.target.value)}/></label><small className="hint">Use {"{page}"} and {"{pages}"} as page-number placeholders. Text is placed at the left margin.</small></>}
    {active==="metadata"&&<><label>Title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Document title"/></label><label>Author<input value={author} onChange={e=>setAuthor(e.target.value)} placeholder="Author name"/></label><label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Document subject"/></label><label>Creator<input value={creator} onChange={e=>setCreator(e.target.value)} placeholder="Application or organization"/></label><label>Keywords<input value={keywords} onChange={e=>setKeywords(e.target.value)} placeholder="contract, finance, 2026"/></label><small className="hint">Separate keywords with commas. Existing metadata fields are updated in the output PDF.</small></>}
    {active==="split-spreads"&&<><label>Split direction<select value={splitSpreadAxis} onChange={e=>setSplitSpreadAxis(e.target.value)}><option value="vertical">Left / right · landscape spreads</option><option value="horizontal">Top / bottom · stacked pages</option></select></label><small className="hint">Each source page is rendered and divided into two consecutive pages. The result is rasterized at 108 DPI; review the split line before relying on the output.</small></>}
    {active==="page-labels"&&<><label>Label numbering style<select value={pageLabelStyle} onChange={e=>setPageLabelStyle(e.target.value)}><option value="D">1, 2, 3… (Decimal)</option><option value="R">I, II, III… (Roman numerals)</option><option value="r">i, ii, iii… (Roman numerals)</option><option value="A">A, B, C… (Uppercase letters)</option><option value="a">a, b, c… (Lowercase letters)</option></select></label><label>Optional label prefix<input value={pageLabelPrefix} onChange={e=>setPageLabelPrefix(e.target.value)} maxLength={120} placeholder="e.g. Appendix - "/></label><label>Start numbering at<input type="number" min="1" max="999999" value={pageLabelStart} onChange={e=>setPageLabelStart(e.target.value)}/></label><small className="hint">Adds document-level page labels recognized by compatible PDF viewers. This does not print labels onto the page content.</small></>}
    {active==="insert-blank-pages"&&<><label>Insert a blank page before page number(s)<input value={blankBefore} onChange={e=>setBlankBefore(e.target.value)} placeholder="e.g. 1, 3-5, 8"/></label><small className="hint">Use original page numbers. A new blank page is inserted immediately before each selected page and matches that page size.</small></>}
    {active==="rotate"&&<><label>Pages to rotate<input value={rotationRange} onChange={e=>setRotationRange(e.target.value)} placeholder="all or e.g. 1, 3-5, 8"/></label><label>Rotation<select value={rotation} onChange={e=>setRotation(e.target.value)}><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">270° clockwise</option></select></label><small className="hint">Enter all to rotate every page, or use page numbers and ranges. Example: 1, 3-5, 8.</small></>}
    {active==="page-numbers"&&<section className="form-editor"><label>Number format<input value={pageNumberFormat} onChange={e=>setPageNumberFormat(e.target.value)} placeholder="Page {page} of {pages}"/></label><label>Position<select value={pageNumberPosition} onChange={e=>setPageNumberPosition(e.target.value)}><option value="bottom-left">Bottom left</option><option value="bottom-center">Bottom center</option><option value="bottom-right">Bottom right</option><option value="top-left">Top left</option><option value="top-center">Top center</option><option value="top-right">Top right</option></select></label><div className="option-grid"><label>Starting number<input type="number" min="1" max="999999" value={pageNumberStart} onChange={e=>setPageNumberStart(e.target.value)}/></label><label>Font size<input type="number" min="6" max="24" value={pageNumberFontSize} onChange={e=>setPageNumberFontSize(e.target.value)}/></label></div><small className="hint">Use {"{page}"} for the current page and {"{pages}"} for the total. Place numbers in any corner or centered at the top or bottom.</small></section>}
    {active==="watermark"&&<section className="form-editor"><label className="check-row"><input type="checkbox" checked={watermarkImageMode} onChange={e=>setWatermarkImageMode(e.target.checked)}/> Use an image watermark instead of text</label>{watermarkImageMode?<><button type="button" className="secondary-action" onClick={()=>watermarkImageRef.current?.click()}>{watermarkImageFile?watermarkImageFile.name:"Choose watermark image (PNG or JPG)"}</button><input ref={watermarkImageRef} hidden type="file" accept="image/png,image/jpeg" onChange={e=>setWatermarkImageFile(e.target.files?.[0]||null)}/><label>Image size<select value={watermarkImageScale} onChange={e=>setWatermarkImageScale(e.target.value)}><option value="0.2">Small · 20% of page</option><option value="0.35">Medium · 35% of page</option><option value="0.5">Large · 50% of page</option><option value="0.7">Extra large · 70% of page</option></select></label><small className="hint">Centers a semi-transparent image on every page. PNG transparency is retained. Supported formats: PNG and JPG.</small></>:<><label>Watermark text<input value={watermark} onChange={e=>setWatermark(e.target.value)}/></label><small className="hint">Adds a diagonal, semi-transparent text watermark to every page.</small></>}</section>}
    {active==="edit"&&<><label>Text to add<textarea value={editText} onChange={e=>setEditText(e.target.value)} placeholder="Type English, हिन्दी or मराठी text"/></label><label>Page number or all pages<input value={targetPage} onChange={e=>setTargetPage(e.target.value)} placeholder="1 or all"/></label><label>Font size<input type="number" min="6" max="96" value={fontSize} onChange={e=>setFontSize(e.target.value)}/></label><small className="hint">Choose an embedded multilingual font below. Text is placed near the lower-left corner of each selected page.</small></>}
    {active==="remove-annotations"&&<section className="form-editor"><label>Annotation type to remove<select value={annotationRemovalCategory} onChange={e=>setAnnotationRemovalCategory(e.target.value as "all"|PdfAnnotationCategory)}><option value="all">All annotations</option><option value="markup">Highlights, underlines and strikeouts</option><option value="comments">Comments and sticky notes</option><option value="links">Hyperlinks</option><option value="forms">Interactive form fields</option><option value="drawings">Freehand and shape annotations</option><option value="stamps">Stamps</option><option value="other">Other annotation types</option></select></label><small className="hint">Only the selected annotation type is removed. Other categories are preserved. Choosing Forms or All annotations removes interactive form fields while keeping their filled appearance static on the page.</small></section>}
    {active==="sign"&&<><label>Signature text<input value={signature} onChange={e=>setSignature(e.target.value)} placeholder="Type your name"/></label><label>Place on page<input type="number" min="1" value={targetPage} onChange={e=>setTargetPage(e.target.value)}/></label><small className="hint">Adds a stylized typed signature and today’s date. This is not a certificate-based digital signature.</small></>}
    {active==="comment"&&<><label>Comment<textarea value={commentText} onChange={e=>setCommentText(e.target.value)} rows={4} maxLength={4000} placeholder="Write a review note or instruction"/></label><label>Author (optional)<input value={commentAuthor} onChange={e=>setCommentAuthor(e.target.value)} maxLength={120} placeholder="Jai PDF Tools"/></label><label>Page number<input type="number" min="1" value={targetPage} onChange={e=>setTargetPage(e.target.value)}/></label><div className="option-grid"><label>Left position (pt)<input type="number" value={markX} onChange={e=>setMarkX(e.target.value)}/></label><label>Bottom position (pt)<input type="number" value={markY} onChange={e=>setMarkY(e.target.value)}/></label></div><small className="hint">Adds a standard PDF sticky-note annotation. Coordinates are in PDF points from the bottom-left corner; viewers display the note icon and its comment text.</small></>}
    {active==="annotate"&&<><label>Page number<input type="number" min="1" value={targetPage} onChange={e=>setTargetPage(e.target.value)}/></label><div className="option-grid"><label>Left (pt)<input type="number" value={markX} onChange={e=>setMarkX(e.target.value)}/></label><label>Bottom (pt)<input type="number" value={markY} onChange={e=>setMarkY(e.target.value)}/></label><label>Width (pt)<input type="number" value={markWidth} onChange={e=>setMarkWidth(e.target.value)}/></label><label>Height (pt)<input type="number" value={markHeight} onChange={e=>setMarkHeight(e.target.value)}/></label></div><small className="hint">Adds a translucent yellow highlight rectangle using PDF point coordinates.</small></>}
    {active==="crop"&&<><div className="option-grid"><label>Pages to crop<input value={cropRange} onChange={e=>setCropRange(e.target.value)} placeholder="all or 1-3,5"/></label><label>Crop margin on each edge (points)<input type="number" min="0" value={cropMargin} onChange={e=>setCropMargin(e.target.value)}/></label></div><small className="hint">Enter all pages or a range such as 1-3,5. Unselected pages keep their original crop box. The crop changes the visible page area; it does not permanently erase content outside the crop.</small></>}
    {active==="flip"&&<><label>Flip direction<select value={flipDirection} onChange={e=>setFlipDirection(e.target.value as "horizontal"|"vertical")}><option value="horizontal">Horizontal · mirror left/right</option><option value="vertical">Vertical · mirror top/bottom</option></select></label><small className="hint">Both directions rebuild each page as an image. Selectable text, links, form fields and vector objects are not preserved; existing digital signatures are invalidated.</small></>}
{active==="repair"&&<><label>Repair method<select value={repairMode} onChange={e=>setRepairMode(e.target.value as "structural"|"raster")}><option value="structural">Structural recovery · preserve content</option><option value="raster">Raster recovery · rebuild readable pages</option></select></label><small className="hint">{repairMode==="structural"?"QPDF rebuilds damaged cross-reference/object structures where possible. It preserves selectable content when recovery succeeds; encrypted or severely damaged files may still fail. Rewriting invalidates digital signatures.":"PDF.js renders pages it can still read into images. This can salvage visible pages when structural repair fails, but removes selectable text, links, forms and vector content and invalidates existing digital signatures."}</small></>}
    {active==="optimize-web"&&<small className="hint">Creates a linearized PDF for Fast Web View and recompresses PDF streams/object structures without rasterizing pages. A rewrite can invalidate existing digital signatures. Best for PDFs hosted on servers that support HTTP byte-range requests.</small>}
    {active==="compress"&&<div className="option-grid"><label>Compression mode<select value={compressMode} onChange={e=>setCompressMode(e.target.value as "preserve"|"raster")}><option value="preserve">Preserve text, links and forms</option><option value="raster">Rasterize pages · strongest reduction</option></select></label>{compressMode==="raster"&&<label>Resolution<select value={compressScale} onChange={e=>setCompressScale(e.target.value)}><option value="0.8">Small file · 58 DPI</option><option value="1">Standard · 72 DPI</option><option value="1.5">High · 108 DPI</option><option value="2">Print · 144 DPI</option></select></label>}<label>Image quality<select value={compressQuality} onChange={e=>setCompressQuality(e.target.value)}><option value="0.42">Smaller · 42%</option><option value="0.62">Balanced · 62%</option><option value="0.82">Better quality · 82%</option><option value="0.92">Maximum · 92%</option></select></label><small className="hint">{compressMode==="preserve"?"QPDF recompresses eligible images and PDF streams while preserving text, links, forms and vector content. It may not shrink every file; existing digital signatures are invalidated by rewriting.":"This image-based mode rasterizes each page into JPEG. It can shrink scanned PDFs more aggressively but removes selectable text, links and form fields and invalidates existing digital signatures."}</small></div>}
    {active==="protect"&&<><label>Open password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label><label>Confirm password<input type="password" autoComplete="new-password" value={passwordConfirm} onChange={e=>setPasswordConfirm(e.target.value)} placeholder="Type the same password again"/></label><small className="hint">Uses AES-256 PDF encryption. The same password is used for opening and owner access.</small></>}
    {active==="unlock"&&<><label>Existing PDF password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter the PDF password"/></label><small className="hint">Supports AES-256 and older RC4 files. AES-128 and some PDFs with compressed object streams are not supported by the selected browser library.</small></>}
    {active==="ocr"&&<label>OCR language<select value={ocrLanguage} onChange={e=>setOcrLanguage(e.target.value)}><option value="eng">English</option><option value="hin">Hindi</option><option value="mar">Marathi</option><option value="eng+hin">English + Hindi</option><option value="eng+mar">English + Marathi</option><option value="eng+hin+mar">English + Hindi + Marathi</option></select></label>}
    {active==="certificate-sign"&&<><label>PKCS#12 certificate (.p12 or .pfx)<button type="button" className="secondary-action" onClick={()=>certificateRef.current?.click()}>{certificateFile?certificateFile.name:"Choose certificate file"}</button><input ref={certificateRef} hidden type="file" accept=".p12,.pfx,application/x-pkcs12" onChange={e=>setCertificateFile(e.target.files?.[0]||null)}/></label><label>Certificate password<input type="password" autoComplete="off" value={certificatePassphrase} onChange={e=>setCertificatePassphrase(e.target.value)} placeholder="Certificate passphrase"/></label><label>Signer name<input value={signerName} onChange={e=>setSignerName(e.target.value)} placeholder="Name on the certificate"/></label><label>Signing reason<input value={signReason} onChange={e=>setSignReason(e.target.value)} placeholder="e.g. Approved by signer"/></label><small className="hint">Your private key and certificate password are used in this browser. The signature does not automatically establish certificate trust or check revocation. Signing already-signed PDFs may invalidate earlier signatures.</small></>}
    {(active==="pdf-to-jpg"||active==="pdf-to-png"||active==="pdf-to-webp")&&<label>Image resolution<select value={jpgScale} onChange={e=>setJpgScale(e.target.value)}><option value="1">Standard · 72 DPI</option><option value="1.5">High · 108 DPI</option><option value="2">Print · 144 DPI</option><option value="3">Very high · 216 DPI</option></select></label>}{active==="pdf-to-webp"&&<label>WebP image quality<select value={webpQuality} onChange={e=>setWebpQuality(e.target.value)}><option value="0.55">Smaller files · 55%</option><option value="0.72">Balanced · 72%</option><option value="0.82">High quality · 82%</option><option value="0.92">Maximum quality · 92%</option></select></label>}
    {(["edit","ocr","word-to-pdf","excel-to-pdf"].includes(active)||(active==="watermark"&&!watermarkImageMode))&&<section className="font-library"><div className="section-title"><div><b>Multilingual font library</b><p>{googleFontFamilies.length.toLocaleString()} Google Fonts families + 28 bundled English / Devanagari fonts</p></div><small>Searchable</small></div><label>Search fonts<input value={fontSearch} onChange={e=>setFontSearch(e.target.value)} placeholder="Search font, Hindi, Marathi or Devanagari"/></label><label>Font family<select value={editorFont} onChange={e=>{setEditorFontChanged(true);setEditorFont(e.target.value);}}>{fontCatalog.filter(font=>(font.name+" "+font.script+" "+font.id).toLowerCase().includes(fontSearch.toLowerCase())).map(font=><option key={font.id} value={font.id}>{font.name} · {font.script}</option>)}</select></label><button type="button" className="secondary-action" onClick={()=>customFontRef.current?.click()}>{customFontFile?customFontFile.name:"Upload custom TTF / OTF font"}</button><input ref={customFontRef} hidden type="file" accept=".ttf,.otf,font/ttf,font/otf" onChange={e=>setCustomFontFile(e.target.files?.[0]||null)}/><div className="font-sample" style={{fontFamily:customFontPreview?"JaiCustomFont":googleFontPreviewName?'"'+googleFontPreviewName+'", sans-serif':fontCatalog.find(font=>font.id===editorFont)?.family||"sans-serif"}}>English text · नमस्ते · मराठी अक्षरे</div>{editorFont.startsWith("google:")&&googleFontPreviewName&&<small className="hint">Selected: {googleFontPreviewName} · Script coverage: {googleFontPreviewScript}</small>}<small className="hint">Browse the Google Fonts catalogue and embed the selected TTF/OTF in the PDF on demand. For Hindi and Marathi, choose a bundled Devanagari family or check the the selected font&apos;s script coverage. Custom fonts can be uploaded from your device. Complex Indic conjunct shaping can vary between PDF readers.</small></section>}
    {active==="editor"&&<section className="visual-editor">
      <div className="pdfly-editor-workspace"><div className="pdfly-editor-toolbar" role="toolbar" aria-label="Choose an editing tool"><span className="toolbar-caption">EDIT</span>{[["text","T","Text"],["replace","✎","Edit text"],["image","▧","Image"],["sign","✍","Sign"],["highlight","▰","Highlight text"],["whiteout","▱","Whiteout"]].map(([mode,glyph,label])=><button type="button" key={mode} className={editorMode===mode?"active":""} onClick={()=>{setEditorMode(mode);setSelectedPdfTextItem(null);setEditorPlacement(null);clearEditorInkDraw();if(mode==="text"||mode==="replace")setEditorText("");}}><b>{glyph}</b>{label}</button>)}<button type="button" className={showMoreEditorTools?"active":""} onClick={()=>setShowMoreEditorTools(v=>!v)}><b>•••</b>More tools</button></div>{showMoreEditorTools&&<div className="pdfly-more-tools">{[["link","↗","Add link"],["form","▤","Form field"],["draw","✎","Freehand draw"],["underline","＿","Underline text"],["strikeout","S̶","Strikeout text"],["area-highlight","▰","Highlight area"],["rectangle","□","Rectangle"],["ellipse","○","Circle"]].map(([mode,glyph,label])=><button type="button" key={mode} className={editorMode===mode?"active":""} onClick={()=>{setEditorMode(mode);setSelectedPdfTextItem(null);setEditorPlacement(null);clearEditorInkDraw();}}><b>{glyph}</b>{label}</button>)}</div>}<div className="pdfly-editor-instruction"><b>{editorMode==="text"?"Add text":editorMode==="image"?"Insert an image":editorMode==="sign"?"Add your signature":editorMode==="highlight"?"Highlight selected text":editorMode==="area-highlight"?"Highlight an area":editorMode==="draw"?"Freehand draw":editorMode==="whiteout"?"Cover an area":editorMode==="link"?"Add a clickable link":editorMode==="form"?"Add a fillable field":editorMode==="underline"?"Underline content":editorMode==="strikeout"?"Strike through content":editorMode==="rectangle"?"Draw a rectangle":"Draw a circle"}</b><span>{editorMode==="text"?"Tap anywhere on the page to place new text.":editorMode==="replace"?"EDIT TEXT IS ACTIVE: click directly on an existing line of PDF text to select and replace it.":editorMode==="image"?"Choose an image, then tap the page to place it.":editorMode==="sign"?"Draw or type your signature, then tap the page.":editorMode==="draw"?"Press and drag on the PDF page to draw freehand lines; use Clear strokes to start over.":["highlight","underline","strikeout"].includes(editorMode)?"Tap a visible text line to select it, then apply a native PDF text-markup annotation.":"Tap the page where you want to place this item. Adjust its size below."}</span></div></div><div className="sejda-editor-top"><div className="sejda-editor-page-controls"><button type="button" title="Previous page" disabled={editorPage<=1} onClick={()=>{setEditorPage(p=>Math.max(1,p-1));clearEditorInkDraw();setEditorPlacement(null);setSelectedPdfTextItem(null);setEditorText("");setEditorPlacementUndo([]);setEditorPlacementRedo([]);}}>‹</button><input aria-label="Page number" type="number" min="1" max={editorPageCount||1} value={editorPage} onChange={e=>{setEditorPage(Math.max(1,Math.min(editorPageCount||1,Number(e.target.value)||1)));clearEditorInkDraw();setEditorPlacement(null);setSelectedPdfTextItem(null);setEditorText("");setEditorPlacementUndo([]);setEditorPlacementRedo([]);}}/><span>/ {editorPageCount||"—"}</span><button type="button" title="Next page" disabled={!editorPageCount||editorPage>=editorPageCount} onClick={()=>{setEditorPage(p=>Math.min(editorPageCount,p+1));clearEditorInkDraw();setEditorPlacement(null);setSelectedPdfTextItem(null);setEditorText("");setEditorPlacementUndo([]);setEditorPlacementRedo([]);}}>›</button><i></i><button type="button" title="Zoom out" disabled={editorZoom<=.6} onClick={()=>setEditorZoom(z=>Math.max(.6,Number((z-.2).toFixed(1))))}>−</button><span>{Math.round(editorZoom*100)}%</span><button type="button" title="Reset zoom to 100%" aria-label="Reset zoom to 100%" disabled={editorZoom===1} onClick={()=>setEditorZoom(1)}>100%</button><button type="button" title="Zoom in" disabled={editorZoom>=2.4} onClick={()=>setEditorZoom(z=>Math.min(2.4,Number((z+.2).toFixed(1))))}>＋</button></div></div>
      {editorMode==="text"&&<div className="editor-text-object-panel"><div className="editor-text-object-head"><b>Text objects · {editorTextObjects.filter(item=>item.page===editorPage).length}</b><div><button type="button" className="secondary-action" onClick={undoTextObjectChange} disabled={!editorTextObjectUndo.length}>↶ Undo</button><button type="button" className="secondary-action" onClick={redoTextObjectChange} disabled={!editorTextObjectRedo.length}>↷ Redo</button><button type="button" className="secondary-action" onClick={saveCurrentTextObject} disabled={!editorPlacement||!editorText.trim()}>＋ Add text object</button></div></div>{editorTextObjects.filter(item=>item.page===editorPage).map((item,index)=><div className={"editor-text-object-row"+(activeTextObjectId===item.id?" active":"")} key={item.id}><button type="button" onClick={()=>selectTextObject(item)}>Text {index+1}: {item.text.slice(0,36)||"Untitled"}</button><button type="button" title="Send text object backward" aria-label="Send text object backward" onClick={()=>moveTextObjectLayer(item.id,"back")}>↓</button><button type="button" title="Bring text object forward" aria-label="Bring text object forward" onClick={()=>moveTextObjectLayer(item.id,"front")}>↑</button><button type="button" title="Remove text object" onClick={()=>removeTextObject(item.id)}>×</button></div>)}<small>Save several independent text placements on this page, select one to revise it, then apply all saved text objects together.</small></div>}{["image","sign","rectangle","ellipse"].includes(editorMode)&&<div className="editor-text-object-panel"><div className="editor-text-object-head"><b>Saved objects · {editorGraphicObjects.filter(item=>item.page===editorPage).length}</b><button type="button" className="secondary-action" onClick={saveCurrentGraphicObject} disabled={!editorPlacement||(editorMode==="image"&&!editorImage)||(editorMode==="sign"&&!signatureImage)}>＋ Save {editorMode==="sign"?"signature":editorMode==="rectangle"?"rectangle":editorMode==="ellipse"?"circle":"image"}</button></div>{editorGraphicObjects.filter(item=>item.page===editorPage).map(item=><div className="editor-text-object-row" key={item.id}><button type="button" onClick={()=>selectGraphicObject(item)}>{item.kind==="signature"?"Signature":item.kind==="rectangle"?"Rectangle":item.kind==="ellipse"?"Circle":"Image"}: {item.name}</button><button type="button" title="Send object backward" aria-label={"Send "+item.name+" backward"} onClick={()=>moveGraphicObjectLayer(item.id,"back")}>↓</button><button type="button" title="Bring object forward" aria-label={"Bring "+item.name+" forward"} onClick={()=>moveGraphicObjectLayer(item.id,"front")}>↑</button><button type="button" className="editor-graphic-duplicate" title="Duplicate saved object" aria-label={"Duplicate "+item.name} onClick={()=>duplicateGraphicObject(item)}>＋</button><button type="button" title="Remove saved object" aria-label={"Remove "+item.name} onClick={()=>removeGraphicObject(item.id)}>×</button></div>)}<small>Saved images, signatures and shapes are exported on their respective pages. Select an item to reuse or adjust it.</small></div>}<div className="editor-align-controls"><b>Align selected objects to page</b><div><button type="button" className="secondary-action" disabled={!activeGraphicObjectId&&!activeTextObjectId} onClick={()=>alignSelectedEditorObject("left")}>Left</button><button type="button" className="secondary-action" disabled={!activeGraphicObjectId&&!activeTextObjectId} onClick={()=>alignSelectedEditorObject("center")}>Center</button><button type="button" className="secondary-action" disabled={!activeGraphicObjectId&&!activeTextObjectId} onClick={()=>alignSelectedEditorObject("right")}>Right</button><button type="button" className="secondary-action" disabled={!activeGraphicObjectId&&!activeTextObjectId} onClick={()=>alignSelectedEditorObject("top")}>Top</button><button type="button" className="secondary-action" disabled={!activeGraphicObjectId&&!activeTextObjectId} onClick={()=>alignSelectedEditorObject("middle")}>Middle</button><button type="button" className="secondary-action" disabled={!activeGraphicObjectId&&!activeTextObjectId} onClick={()=>alignSelectedEditorObject("bottom")}>Bottom</button></div><small>Ctrl/Cmd-click or Shift-click canvas objects to multi-select on one page. Arrow keys move the group; Delete removes it; alignment and group changes are undoable.</small></div><div className="editor-history-controls"><button type="button" className="secondary-action" disabled={!editorGraphicObjectUndo.length} onClick={undoGraphicObjectChange}>↶ Undo objects</button><button type="button" className="secondary-action" disabled={!editorGraphicObjectRedo.length} onClick={redoGraphicObjectChange}>↷ Redo objects</button><button type="button" className="secondary-action" disabled={!editorPlacementUndo.length} onClick={undoEditorPlacement}>↶ Undo edit</button><button type="button" className="secondary-action" disabled={!editorPlacementRedo.length} onClick={redoEditorPlacement}>↷ Redo edit</button><button type="button" className="secondary-action" disabled={!editorPlacement} onClick={clearEditorPlacement}>Clear placement</button><small>Drag the page anchor or focus the page and use arrow keys to fine-tune it. Hold Shift for 10 pt steps. Undo/redo restores position, size, text and color before exporting.</small></div><div className="editor-preview-head"><b>{editorMode==="text"?"Click the page to add text":editorMode==="replace"?"Click existing text to load it for replacement":["highlight","underline","strikeout"].includes(editorMode)?"Click an existing text line to select markup":editorMode==="sign"?"Click the page to place your signature":editorMode==="image"?"Choose an image and click the page":editorMode==="form"?"Click the page to place a fillable field":editorMode==="link"?"Click the page to place a clickable link":editorMode==="area-highlight"?"Click the page to choose a rectangular highlight area":"Click the page to choose the placement of your "+editorMode}</b><small>{editorPageCount?("Page "+editorPage+" of "+editorPageCount):"Load a PDF to start"}</small></div>
      {editorPreviewLoading?<div className="organizer-loading">Rendering page preview…</div>:editorPreview?<div className="editor-page-wrap"><div className="editor-canvas-layer" style={{zoom:editorZoom}}><img ref={editorPreviewImageRef} src={editorPreview} alt="PDF page preview — click to place an edit; drag the selected edit box to move it or draw freehand" tabIndex={0} onKeyDown={handleEditorPlacementKey} onPointerDown={startEditorPlacementDrag} onPointerMove={moveEditorPlacementDrag} onPointerUp={finishEditorInkDraw} onPointerCancel={cancelEditorInkDraw} style={{touchAction:editorMode==="draw"?"none":"pan-y"}}/>{editorViewportRef.current&&<div className="pdf-existing-text-layer" aria-label="Selectable PDF objects and existing text">{["text","replace","highlight","underline","strikeout"].includes(editorMode)&&pdfTextItems.map((item,index)=>{const viewport=editorViewportRef.current!;const [vx,vy]=viewport.convertToViewportPoint(Number(item.transform?.[4])||0,Number(item.transform?.[5])||0);const h=Math.max(8,Number(item.height)||Number(item.size)||10)*viewport.scale;const w=Math.max(8,Number(item.width)||String(item.str||"").length*4)*viewport.scale;return <span key={item.id||index} role="button" aria-label={"Select PDF text line: "+String(item.str||"").slice(0,100)} title={String(item.str||"")} className={"pdf-existing-text-hit"+(selectedPdfTextItem===item?" selected":"")} style={{left:(vx/viewport.width*100)+"%",top:((vy-h)/viewport.height*100)+"%",width:(w/viewport.width*100)+"%",height:(h/viewport.height*100)+"%"}} onPointerDown={event=>editorMode==="replace"?selectPdfTextItem(event,item):["highlight","underline","strikeout"].includes(editorMode)?selectPdfTextMarkup(event,item):undefined}>{item.str}</span>;})}
       {editorTextObjects.filter(item=>item.page===editorPage).map(item=>{const viewport=editorViewportRef.current!;const [left,top]=viewport.convertToViewportPoint(item.x,item.y+Math.max(12,Number(item.height)||24));const [right,bottom]=viewport.convertToViewportPoint(item.x+Math.max(12,Number(item.width)||120),item.y);return <button type="button" key={"text-object-hit-"+item.id} className={"pdf-existing-object-hit text"+(selectedTextObjectIds.includes(item.id)?" selected":"")} aria-label={"Select text object: "+item.text.slice(0,80)} title={"Text: "+item.text.slice(0,80)} style={{left:(left/viewport.width*100)+"%",top:(top/viewport.height*100)+"%",width:(Math.max(12,right-left)/viewport.width*100)+"%",height:(Math.max(12,bottom-top)/viewport.height*100)+"%"}} onPointerDown={event=>{event.preventDefault();event.stopPropagation();}} onClick={event=>{event.preventDefault();event.stopPropagation();if(event.ctrlKey||event.metaKey||event.shiftKey)toggleTextObjectSelection(item);else{setSelectedGraphicObjectIds([]);selectTextObject(item);}}}><span>Text</span></button>;})}
       {editorGraphicObjects.filter(item=>item.page===editorPage).map(item=>{const viewport=editorViewportRef.current!;const [left,top]=viewport.convertToViewportPoint(item.x,item.y+Math.max(12,Number(item.height)||48));const [right,bottom]=viewport.convertToViewportPoint(item.x+Math.max(12,Number(item.width)||160),item.y);return <button type="button" key={"graphic-object-hit-"+item.id} className={"pdf-existing-object-hit graphic"+(selectedGraphicObjectIds.includes(item.id)?" selected":"")} aria-label={"Select "+item.kind+": "+item.name} title={"Select "+item.kind+": "+item.name} style={{left:(left/viewport.width*100)+"%",top:(top/viewport.height*100)+"%",width:(Math.max(12,right-left)/viewport.width*100)+"%",height:(Math.max(12,bottom-top)/viewport.height*100)+"%"}} onPointerDown={event=>{event.preventDefault();event.stopPropagation();}} onClick={event=>{event.preventDefault();event.stopPropagation();if(event.ctrlKey||event.metaKey||event.shiftKey)toggleGraphicObjectSelection(item);else{setSelectedTextObjectIds([]);void selectGraphicObject(item);}}}><span>{item.kind==="signature"?"Signature":item.kind==="rectangle"?"Rectangle":item.kind==="ellipse"?"Ellipse":"Image"}</span></button>;})}
      </div>}{editorMode==="draw"&&editorViewportRef.current&&(editorInkStrokes.length>0||editorInkCurrentStroke.length>0)&&<svg className="editor-ink-preview" viewBox={`0 0 ${editorViewportRef.current.width} ${editorViewportRef.current.height}`} preserveAspectRatio="none" aria-label="Freehand drawing preview">{[...editorInkStrokes,...(editorInkCurrentStroke.length?[editorInkCurrentStroke]:[])].map((stroke,index)=><polyline key={index} points={stroke.map(point=>{const [x,y]=editorViewportRef.current.convertToViewportPoint(point.x,point.y);return x+","+y;}).join(" ")} fill="none" stroke={editorInkColor} strokeWidth={Number(editorInkWidth)||2.5} strokeLinecap="round" strokeLinejoin="round" />)}</svg>}{editorPlacement&&editorViewportRef.current&&(()=>{const viewport=editorViewportRef.current!;const [vx,vy]=viewport.convertToViewportPoint(editorPlacement.x,editorPlacement.y);const boxWidth=Math.max(editorMode==="replace"?8:28,Number(editorWidth)||160)*viewport.scale;const boxHeight=Math.max(editorMode==="replace"?8:18,Number(editorHeight)||48)*viewport.scale;return <div className="editor-selection-overlay" style={{left:(vx/viewport.width*100)+"%",top:((vy-boxHeight)/viewport.height*100)+"%",width:(boxWidth/viewport.width*100)+"%",height:(boxHeight/viewport.height*100)+"%",minHeight:(editorMode==="replace"?Math.max(8,Number(editorHeight)||8):18)*viewport.scale+"px","--selected-text-background":editorBackgroundColor} as React.CSSProperties} onPointerDown={startEditorOverlayDrag} onPointerMove={moveEditorOverlayDrag} onPointerUp={endEditorOverlayDrag} onPointerCancel={endEditorOverlayDrag}><span className="editor-selection-label">Selected · drag to move</span>{["text","replace","sign"].includes(editorMode)&&<div className="editor-floating-toolbar" onPointerDown={e=>e.stopPropagation()}><button type="button" className={editorBold?"active":""} title="Bold" aria-pressed={editorBold} onClick={()=>{setEditorBold(v=>!v);setEditorBoldChanged(true);}}><b>B</b></button><button type="button" className={editorItalic?"active":""} title="Italic" aria-pressed={editorItalic} onClick={()=>{setEditorItalic(v=>!v);setEditorItalicChanged(true);}}><i>I</i></button><button type="button" title="Decrease font size" onClick={()=>{setEditorFontSizeChanged(true);setEditorFontSize(v=>String(Math.max(6,(Number(v)||18)-1)));}}>−</button><input aria-label="Selected text font size" type="number" min="6" max="96" value={editorFontSize} onChange={e=>{setAutoMatchPdfStyle(false);setEditorFontSizeChanged(true);setEditorFontSize(e.target.value);}}/><button type="button" title="Increase font size" onClick={()=>{setEditorFontSizeChanged(true);setEditorFontSize(v=>String(Math.min(96,(Number(v)||18)+1)));}}>+</button><select aria-label="Text alignment" title="Text alignment" value={editorTextAlign} onChange={e=>setEditorTextAlign(e.target.value as "left"|"center"|"right")}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select><input aria-label="Selected text color" title="Text color" type="color" value={editorTextColor} onChange={e=>{setEditorTextColorChanged(true);setEditorTextColor(e.target.value);}}/></div>}{["text","replace"].includes(editorMode)&&<textarea className="editor-inline-text-editor" aria-label={editorMode==="replace"?"Edit selected PDF text":"Type text directly on the PDF page"} autoFocus value={editorText} onChange={e=>setEditorText(e.target.value)} placeholder={editorMode==="replace"?"Edit selected text…":"Type here…"} onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()} spellCheck={false} style={{fontSize:Math.max(4,Number(editorFontSize)||12)*editorViewportRef.current!.scale+"px",fontFamily:fontCatalog.find(font=>font.id===editorFont)?.family||"Arial, sans-serif",fontWeight:editorBold?"700":"400",fontStyle:editorItalic?"italic":"normal",textAlign:editorTextAlign,color:editorTextColor,background:editorMode==="replace"?"var(--selected-text-background, #fff)":"transparent"}}/>}<i className="editor-resize-handle" title="Drag to resize" onPointerDown={startEditorOverlayResize}/></div>;})()}</div>{editorPlacement&&<span className="editor-coord">Selected placement: {Math.round(editorPlacement.x)} × {Math.round(editorPlacement.y)} pt · drag the box to move</span>}</div>:<div className="organizer-loading">Choose a PDF file to display a page preview.</div>}
      <div className="option-grid">
       {editorMode==="sign"&&<SignaturePad onChange={setSignatureImage}/ >}{["text","replace","sign"].includes(editorMode)&&<label>{editorMode==="replace"?"Replacement text":editorMode==="sign"?"Optional typed signature":"Text to add"}<input value={editorText} onChange={e=>setEditorText(e.target.value)} placeholder={editorMode==="replace"?"Type replacement text":"Type text here or directly on the page"}/></label>}
       {["text","replace","sign"].includes(editorMode)&&<><label>Font size<input type="number" min="6" max="96" value={editorFontSize} onChange={e=>{setAutoMatchPdfStyle(false);setEditorFontSizeChanged(true);setEditorFontSize(e.target.value);}}/></label>{editorMode==="text"&&<label className="auto-font-match"><input type="checkbox" checked={autoMatchPdfStyle} onChange={e=>setAutoMatchPdfStyle(e.target.checked)}/> Match nearby PDF text style automatically</label>}</>}
       {editorMode==="image"&&<div className="editor-image-field"><label>Image file</label><button type="button" className="secondary-action" onClick={()=>imageRef.current?.click()}>{editorImage?editorImage.name:"Choose JPG or PNG"}</button><input ref={imageRef} hidden type="file" accept="image/png,image/jpeg" onChange={e=>setEditorImage(e.target.files?.[0]||null)}/></div>}
       {editorMode==="draw"&&<><label>Drawing color<input type="color" value={editorInkColor} onChange={e=>setEditorInkColor(e.target.value)}/></label><label>Stroke width (pt)<input type="number" min="0.5" max="30" step="0.5" value={editorInkWidth} onChange={e=>setEditorInkWidth(e.target.value)}/></label><button type="button" className="secondary-action" disabled={!editorInkStrokes.length&&!editorInkCurrentStroke.length} onClick={clearEditorInkDraw}>Clear strokes</button><small className="hint">Draw continuously on the page with a mouse, pen or finger. Each stroke is saved as a native PDF Ink annotation.</small></>}
       {["rectangle","ellipse","highlight","underline","strikeout","area-highlight"].includes(editorMode)&&<label>{["highlight","underline","strikeout"].includes(editorMode)?"Markup color":"Color"}<input type="color" value={editorColor} onChange={e=>setEditorColor(e.target.value)}/></label>}
       {["rectangle","ellipse"].includes(editorMode)&&<label>Fill color<input type="color" value={editorColor} onChange={e=>setEditorColor(e.target.value)}/></label>}
       {["rectangle","ellipse","whiteout","replace","image","link","form","area-highlight"].includes(editorMode)&&<><label>Width (points)<input type="number" min="8" value={editorWidth} onChange={e=>setEditorWidth(e.target.value)}/></label><label>Height (points)<input type="number" min="8" value={editorHeight} onChange={e=>setEditorHeight(e.target.value)}/></label></>}
       {editorMode==="link"&&<><label>Link destination<select value={editorLinkType} onChange={e=>setEditorLinkType(e.target.value as "web"|"email"|"phone"|"page")}><option value="web">Website URL</option><option value="email">Email address</option><option value="phone">Phone number</option><option value="page">Page in this PDF</option></select></label>{editorLinkType==="page"?<label>Destination page<input type="number" min="1" max={editorPageCount||1} value={editorLinkPage} onChange={e=>setEditorLinkPage(e.target.value)} placeholder="Page number"/></label>:<label>{editorLinkType==="web"?"Website URL":editorLinkType==="email"?"Email address":"Phone number"}<input value={editorLink} onChange={e=>setEditorLink(e.target.value)} placeholder={editorLinkType==="web"?"https://example.com":editorLinkType==="email"?"name@example.com":"+1 415 555 0100"}/></label>}</>}{editorMode==="form"&&<><label>Form field type<select value={formFieldType} onChange={e=>setFormFieldType(e.target.value)}><option value="text">Text field</option><option value="multiline">Multiline text field</option><option value="checkbox">Checkbox</option><option value="dropdown">Dropdown</option><option value="radio">Radio group</option></select></label>{["dropdown","radio"].includes(formFieldType)&&<label>{formFieldType==="radio"?"Radio choices (comma-separated)":"Dropdown choices (comma-separated)"}<input value={formFieldOptions} onChange={e=>setFormFieldOptions(e.target.value)} placeholder={formFieldType==="radio"?"Yes, No":"Option 1, Option 2"}/></label>}</>}
      </div>
      {["text","replace"].includes(editorMode)&&detectedPdfStyle&&<small className="hint auto-style-detected">{editorMode==="replace"?"Selected text":"Detected nearby text"}: {detectedPdfStyle.font} · {detectedPdfStyle.size} pt. The size is matched automatically; font family uses the closest available embedded font.</small>}
      {["text","replace"].includes(editorMode)&&<details className="editor-font-options"><summary>Font &amp; text style options <span>Optional · English, Hindi &amp; Marathi</span></summary><label>Search fonts<input value={fontSearch} onChange={e=>setFontSearch(e.target.value)} placeholder="Search font family"/></label><label>Font family<select value={editorFont} onChange={e=>{setEditorFontChanged(true);setEditorFont(e.target.value);}}>{fontCatalog.filter(font=>(font.name+" "+font.script+" "+font.id).toLowerCase().includes(fontSearch.toLowerCase())).map(font=><option key={font.id} value={font.id}>{font.name} · {font.script}</option>)}</select></label><button type="button" className="secondary-action" onClick={()=>customFontRef.current?.click()}>{customFontFile?customFontFile.name:"Upload custom TTF / OTF font"}</button><small className="hint">Font support varies by language and PDF reader.</small></details>}
      <small className="hint">Edit text: click an existing line, then change its wording or formatting. Supported standard-font text is edited in its original PDF content stream. If a text run cannot be safely rewritten, PDFly stops without changing it. Choose Text to insert new text. Use Secure Redaction for permanent removal.</small>
    </section>}
    {active==="redact"&&<section className="redact-editor"><div className="editor-toolbar"><label>Page to redact<input type="number" min="1" max={editorPageCount||1} value={editorPage} onChange={e=>setEditorPage(Math.max(1,Number(e.target.value)||1))}/></label><label>Redaction color<select disabled value="black"><option value="black">Permanent black</option></select></label></div><div className="editor-preview-head"><b>Click near the lower-left corner of the redaction area</b><small>{editorPageCount?("Page "+editorPage+" of "+editorPageCount):"Load a PDF to start"}</small></div>{editorPreviewLoading?<div className="organizer-loading">Rendering page preview…</div>:editorPreview?<div className="editor-page-wrap"><img src={editorPreview} alt="PDF page redaction preview" onClick={placeEditorRedaction}/>{editorPlacement&&<span className="editor-coord">Redaction anchor: {Math.round(editorPlacement.x)} × {Math.round(editorPlacement.y)} pt</span>}</div>:<div className="organizer-loading">Choose a PDF to preview its page.</div>}<div className="option-grid"><label>Redaction width (pt)<input type="number" min="4" value={editorWidth} onChange={e=>setEditorWidth(e.target.value)}/></label><label>Redaction height (pt)<input type="number" min="4" value={editorHeight} onChange={e=>setEditorHeight(e.target.value)}/></label></div><small className="hint warning-hint">This permanently flattens every page to an image, removing underlying text and objects. Links, forms, selectable text and vectors are lost throughout the output.</small></section>}
    {active==="fill"&&<section className="form-editor"><div className="editor-preview-head"><b>Interactive form fields</b><small>{formLoading?"Scanning PDF…":formFields.length+" fields found"}</small></div>{formLoading?<div className="organizer-loading">Checking this PDF for form fields…</div>:formFields.length?formFields.map(field=><label className="form-field" key={field.name}>{field.name}{field.type==="PDFCheckBox"?<select value={field.value} onChange={e=>updateFormField(field.name,e.target.value)}><option value="false">Unchecked</option><option value="true">Checked</option></select>:field.options.length?<select value={field.value} onChange={e=>updateFormField(field.name,e.target.value)}><option value="">Select an option</option>{field.options.map(option=><option key={option} value={option}>{option}</option>)}</select>:<input value={field.value} onChange={e=>updateFormField(field.name,e.target.value)} placeholder={field.type==="PDFSignature"?"Signature fields need a digital certificate":"Enter a value"} disabled={field.type==="PDFSignature"}/>}<small>{field.type}</small></label>):<div className="organizer-loading">No fillable fields found yet. This PDF may be scanned or flattened. Use Visual PDF editor to add text over a non-fillable document.</div>}<small className="hint">Fills existing AcroForm text, checkbox, dropdown and radio fields. Certificate-based signature fields are not signed here.</small></section>}
    {active==="organize"&&<section className="organizer"><div className="organizer-head"><div><b>Page organizer</b><small>{organizedPages.length} pages · Drag to change order</small></div><button type="button" disabled={!pageHistory.length} onClick={undoPageChange}>Undo</button><button type="button" disabled={!pageRedoHistory.length} onClick={redoPageChange}>Redo</button></div>{organizeLoading?<div className="organizer-loading">Creating page previews…</div>:organizedPages.length>0?<div className="organizer-grid">{organizedPages.map((p,index)=><div className="page-card" key={p.id} draggable onDragStart={()=>setDragPageId(p.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(dragPageId)moveOrganizedPage(dragPageId,index);setDragPageId(null);}} onDragEnd={()=>setDragPageId(null)}><div className="page-preview"><img src={p.preview} alt={`Preview of page ${p.index+1}`} style={{transform:`rotate(${p.rotation}deg)`}}/><span>{index+1}</span></div><div className="page-actions"><button type="button" title="Move page left" disabled={index===0} onClick={()=>moveOrganizedPage(p.id,index-1)}>←</button><button type="button" title="Rotate page" onClick={()=>rotateOrganizedPage(p.id)}>↻</button><button type="button" title="Duplicate page" onClick={()=>duplicateOrganizedPage(p.id)}>＋</button><button type="button" title="Delete page" onClick={()=>deleteOrganizedPage(p.id)}>×</button><button type="button" title="Move page right" disabled={index===organizedPages.length-1} onClick={()=>moveOrganizedPage(p.id,index+1)}>→</button></div></div>)}</div>:<div className="organizer-loading">Choose a PDF to load its page previews.</div>}</section>}
    <h3>2. Process your file</h3><button className="process" disabled={!files.length||(active==="compare"&&files.length!==2)||busy||organizeLoading||formLoading||(active==="workflow"&&!workflowSteps.length)||(active==="organize"&&!organizedPages.length)||((active==="editor"&&(editorMode==="draw"?!editorInkStrokes.length:(["highlight","underline","strikeout"].includes(editorMode)?!selectedPdfTextItem:!editorPlacement)))||(active==="redact"&&!editorPlacement))||(active==="editor"&&editorMode==="link"&&(editorLinkType==="page"?!editorLinkPage.trim():!editorLink.trim()))||(active==="fill"&&!formFields.length)||(active==="edit-links"&&(selectedPdfHyperlink<0||(replacementLinkType==="page"?!replacementLinkPage.trim():!replacementLinkUrl.trim())))||(active==="replace-link-host"&&(!oldLinkHost.trim()||!newLinkHost.trim()))||(active==="certificate-sign"&&(!certificateFile||!certificatePassphrase))||(active==="protect"&&(!password||!passwordConfirm))||(active==="unlock"&&!password)||(active==="split-text"&&!splitPhrase.trim())||(active==="insert-blank-pages"&&!blankBefore.trim())||(active==="bates"&&!batesPrefix.trim())||(active==="bookmarks"&&!bookmarkLines.trim())} onClick={process}>{busy?"Processing...":active==="workflow"?"Run PDF workflow":active==="compare"?"Compare PDFs":active==="organize"?"Apply page changes":active==="pdf-to-png"?"Convert to PNG":active==="pdf-to-webp"?"Convert to WebP":active==="reverse-pages"?"Reverse page order":active==="insert-blank-pages"?"Insert blank pages":active==="page-size"?"Export page sizes":active==="comment"?"Add PDF comment":active==="page-numbers"?"Add page numbers":active==="watermark"?"Add watermark":active==="page-labels"?"Add page labels":active==="split-spreads"?"Split scanned spreads":active==="pdf-fonts"?"List PDF fonts":active==="text-positions"?"Export text positions":active==="grayscale"?"Convert to grayscale":active==="flip"?"Flip pages":active==="n-up"?"Create 2-up PDF":active==="pdf-to-jpg"?"Convert to JPG":active==="editor"?"Apply editor changes":active==="split-size"?"Split by size":active==="split-text"?"Split by text":active==="split-bookmarks"?"Split by bookmarks":active==="split-pages"?"Split into pages":active==="split-odd-even"?"Separate odd & even pages":active==="bates"?"Add Bates numbers":active==="remove-annotations"?(annotationRemovalCategory==="all"?"Remove all annotations":"Remove selected annotations"):active==="remove-links"?"Remove hyperlinks":active==="extract-links"?"Extract hyperlinks":active==="edit-links"?"Update hyperlink":active==="bookmarks"?"Create bookmarks":active==="resize"?"Resize PDF":active==="header-footer"?"Add header & footer":active==="pdf-to-csv"?"Export CSV":active==="rename"?"Suggest filename":active==="pdf-to-ppt"?"Convert to PowerPoint":active==="pdf-to-tiff"?"Export TIFF images":active==="repair"?"Repair PDF":active==="deskew"?"Deskew pages":active==="html-to-pdf"?"Create PDF":active==="redact"?"Burn redaction into PDF":active==="fill"?"Save filled PDF":active==="certificate-sign"?"Sign with certificate":active==="protect"?"Protect PDF":active==="unlock"?"Unlock PDF":active==="ocr"?"Recognize text":active==="compress"?"Compress PDF":active==="optimize-web"?"Optimize for Web":active==="pdf-to-word"?"Convert to Word":active==="pdf-to-excel"?"Convert to Excel":active==="word-to-pdf"||active==="excel-to-pdf"?"Convert to PDF":"Process file"} <ArrowRight size={17}/></button>{busy&&<div className="progress-wrap"><div className="progress-bar" style={{width:Math.max(5,processProgress*100)+"%"}}/></div>}{notice&&<div className="notice">{notice}</div>}<div className="local"><ShieldCheck size={15}/> Secure processing — your files are not uploaded.</div>
   </div></div>}
    <footer>© 2026 PDFly · Powerful PDF tools, right in your browser · Privacy-first</footer>
   </section>
  </div>
 </main>
}