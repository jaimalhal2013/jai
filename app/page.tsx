"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Files, Scissors, Zap, RotateCw, Trash2, FilePlus2, WandSparkles, Image as ImageIcon, GripVertical, Check, Search, ShieldCheck, Upload, X, ArrowRight, FolderOpen } from "lucide-react";
import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";
import JSZip from "jszip";

type ToolId = "merge"|"split"|"compress"|"rotate"|"delete"|"extract"|"watermark"|"page-numbers"|"images"|"reorder"|"metadata"|"flatten"|"info";
type Tool = {id:ToolId;name:string;description:string;category:string;icon:typeof FileText};
const tools:Tool[]=[
{id:"merge",name:"Merge PDF",description:"Combine multiple PDFs into one document.",category:"Organize",icon:Files},
{id:"split",name:"Split PDF",description:"Create separate PDFs from page ranges.",category:"Organize",icon:Scissors},
{id:"compress",name:"Optimize PDF",description:"Re-save with optimized object streams.",category:"Optimize",icon:Zap},
{id:"rotate",name:"Rotate PDF",description:"Rotate every page by 90, 180 or 270 degrees.",category:"Organize",icon:RotateCw},
{id:"delete",name:"Delete pages",description:"Remove selected pages from a document.",category:"Organize",icon:Trash2},
{id:"extract",name:"Extract pages",description:"Save selected pages as a new PDF.",category:"Organize",icon:FilePlus2},
{id:"watermark",name:"Watermark PDF",description:"Stamp custom text across each page.",category:"Edit",icon:WandSparkles},
{id:"page-numbers",name:"Page numbers",description:"Add page numbers to your PDF.",category:"Edit",icon:FileText},
{id:"images",name:"Images to PDF",description:"Convert JPG and PNG images into a PDF.",category:"Convert",icon:ImageIcon},
{id:"reorder",name:"Reorder pages",description:"Arrange pages in a custom sequence.",category:"Organize",icon:GripVertical},
{id:"metadata",name:"Edit PDF details",description:"Change title, author and subject.",category:"Edit",icon:FileText},
{id:"flatten",name:"Flatten forms",description:"Flatten interactive PDF form fields.",category:"Edit",icon:Check},
{id:"info",name:"PDF information",description:"Export page count and document metadata.",category:"Organize",icon:FileText}
];
const groups=["All tools","Organize","Optimize","Edit","Convert"];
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
const isPngFile=(file:File)=>file.type==="image/png"||/\.png$/i.test(file.name);
const isJpegFile=(file:File)=>file.type==="image/jpeg"||/\.jpe?g$/i.test(file.name);
const isSupportedImage=(file:File)=>isPngFile(file)||isJpegFile(file);
async function download(bytes:Uint8Array,name:string,type="application/pdf"){
 const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type}));
 const link=document.createElement("a");link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export default function Home(){
 useEffect(()=>{if("serviceWorker" in navigator){navigator.serviceWorker.register("/sw.js").then(async()=>{const registration=await navigator.serviceWorker.ready;const urls=performance.getEntriesByType("resource").map(entry=>entry.name).filter(url=>url.startsWith(window.location.origin+"/_next/static/"));registration.active?.postMessage({type:"CACHE_URLS",urls});}).catch(error=>console.error("Service worker registration failed:",error));}},[]);
 const [active,setActive]=useState<ToolId|"home">("home"),[category,setCategory]=useState("All tools"),[files,setFiles]=useState<File[]>([]),[search,setSearch]=useState(""),[range,setRange]=useState("1-2"),[rotation,setRotation]=useState("90"),[watermark,setWatermark]=useState("Jai PDF Tools"),[title,setTitle]=useState(""),[author,setAuthor]=useState(""),[subject,setSubject]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const fileRef=useRef<HTMLInputElement>(null);
 const selected=tools.find(t=>t.id===active);
 const visible=useMemo(()=>tools.filter(t=>(category==="All tools"||t.category===category)&&(`${t.name} ${t.description}`.toLowerCase().includes(search.toLowerCase()))),[category,search]);
 function choose(incoming:FileList|null){if(!incoming)return;const accepted=Array.from(incoming).filter(f=>{const name=f.name.toLowerCase();return active==="images"?isSupportedImage(f):(f.type==="application/pdf"||/\.pdf$/i.test(name));});if(!accepted.length){setNotice(active==="images"?"Choose JPG or PNG images.":"Choose a PDF file.");return;}setFiles(prev=>active==="merge"||active==="images"?[...prev,...accepted]:accepted.slice(0,1));setNotice("");}
 async function process(){
  if(!files.length)return;setBusy(true);setNotice("");
  try{
   if(active==="images"){const doc=await PDFDocument.create();for(const f of files){const b=await f.arrayBuffer();const im=isPngFile(f)?await doc.embedPng(b):await doc.embedJpg(b);const p=doc.addPage([im.width,im.height]);p.drawImage(im,{x:0,y:0,width:im.width,height:im.height});}await download(await doc.save(),"images-to-pdf.pdf");}
   else if(active==="merge"){const out=await PDFDocument.create();for(const f of files){const src=await PDFDocument.load(await f.arrayBuffer());(await out.copyPages(src,src.getPageIndices())).forEach(p=>out.addPage(p));}await download(await out.save(),"merged.pdf");}
   else {const f=files[0];const doc=await PDFDocument.load(await f.arrayBuffer());const count=doc.getPageCount();const name=base(f.name);
    if(active==="info"){const p=doc.getPages()[0];const report=[`File: ${f.name}`,`Size: ${(f.size/1048576).toFixed(2)} MB`,`Pages: ${count}`,`Title: ${doc.getTitle()||""}`,`Author: ${doc.getAuthor()||""}`,`Subject: ${doc.getSubject()||""}`,`First page: ${p.getWidth().toFixed(1)} × ${p.getHeight().toFixed(1)} pt`].join("\n");await download(new TextEncoder().encode(report),name+"-info.txt","text/plain");}
    else if(active==="metadata"){doc.setTitle(title);doc.setAuthor(author);doc.setSubject(subject);doc.setProducer("Jai PDF Tools");doc.setModificationDate(new Date());await download(await doc.save(),name+"-metadata.pdf");}
    else if(active==="flatten"){doc.getForm().flatten();await download(await doc.save(),name+"-flattened.pdf");}
    else if(active==="compress"){await download(await doc.save({useObjectStreams:true,addDefaultPage:false}),name+"-optimized.pdf");}
    else if(active==="rotate"){const deg=Number(rotation);doc.getPages().forEach(p=>p.setRotation(degrees((p.getRotation().angle+deg)%360)));await download(await doc.save(),name+"-rotated.pdf");}
    else if(active==="split"){const groups=range.split(",").map(s=>parseRanges(s,count)).filter(a=>a.length);if(!groups.length)throw Error("Enter page ranges such as 1-3,4-6.");const zip=new JSZip();for(let i=0;i<groups.length;i++){const part=await PDFDocument.create();(await part.copyPages(doc,groups[i])).forEach(p=>part.addPage(p));zip.file(`${name}-part-${i+1}.pdf`,await part.save());}const blob=await zip.generateAsync({type:"uint8array"});await download(blob,name+"-split.zip","application/zip");}
    else if(active==="delete"||active==="extract"||active==="reorder"){const chosen=parseRanges(range,count,active==="reorder");if(active==="reorder"&&(chosen.length!==count||new Set(chosen).size!==count))throw Error(`Enter every page exactly once in the desired order (1-${count}).`);const indices=active==="delete"?doc.getPageIndices().filter(i=>!chosen.includes(i)):chosen;if(!indices.length)throw Error("You cannot remove every page.");const out=await PDFDocument.create();(await out.copyPages(doc,indices)).forEach(p=>out.addPage(p));await download(await out.save(),name+`-${active}.pdf`);}
    else if(active==="watermark"||active==="page-numbers"){const font=await doc.embedFont(StandardFonts.Helvetica);doc.getPages().forEach((p,i)=>{const {width,height}=p.getSize();if(active==="watermark")p.drawText(watermark,{x:width*.18,y:height*.48,size:30,font,color:rgb(.55,.58,.64),opacity:.24,rotate:degrees(-28)});else p.drawText(`${i+1} / ${count}`,{x:width/2-18,y:24,size:10,font,color:rgb(.35,.38,.43)});});await download(await doc.save(),name+`-${active}.pdf`);}
   }
   setNotice("Done — your processed file has been downloaded.");
  }catch(e){setNotice(e instanceof Error?e.message:"Could not process this file. It may be encrypted or malformed.");}finally{setBusy(false);}
 }
 function open(id:ToolId){setActive(id);setFiles([]);setRange("1-2");setNotice("");}
 return <main className="shell">
  <header className="topbar"><button className="brand" onClick={()=>setActive("home")}><span className="mark"><FileText/></span>jai<span>pdf</span><small>TOOLS</small></button><nav><button onClick={()=>{setActive("home");setCategory("All tools")}}>All tools</button><button onClick={()=>open("merge")}>Merge PDF</button><button onClick={()=>open("compress")}>Optimize PDF</button></nav><div className="privacy"><ShieldCheck size={16}/> Files stay on your device</div></header>
  <div className="layout"><aside><b>WORKSPACE</b><button onClick={()=>{setActive("home");setCategory("All tools")}}>Dashboard</button><b>PDF TOOLS</b>{groups.map(g=><button className={category===g?"selected":""} key={g} onClick={()=>{setCategory(g);setActive("home")}}>{g}</button>)}<div className="side-note"><ShieldCheck/>Your files stay private. PDF operations run locally in your browser.</div></aside>
   <section className="main">
    {active==="home"?<><div className="hero"><div><small>✦ YOUR PDF WORKSPACE</small><h1>Make PDFs work <em>for you.</em></h1><p>Everything you need to work with PDF files. Simple, secure, and right in your browser.</p></div><div className="hero-icon"><FileText size={72}/></div></div><div className="search"><Search/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search for a PDF tool..."/></div><div className="section-title"><div><h2>{category==="All tools"?"Popular PDF tools":category}</h2><p>Pick a tool to get started</p></div><small>{visible.length} tools</small></div><div className="grid">{visible.map(t=>{const Icon=t.icon;return <button className="tool" key={t.id} onClick={()=>open(t.id)}><span><Icon size={21}/></span><b>{t.name} ↗</b><p>{t.description}</p></button>})}</div><div className="banner"><ShieldCheck/> <div><b>Privacy comes standard.</b><p>Your documents never leave your device. All supported processing happens locally.</p></div></div></>:<div className="workspace"><button className="back" onClick={()=>setActive("home")}>← All tools</button><h1>{selected?.name}</h1><p>{selected?.description}</p><div className="panel"><h3>1. Add your files</h3><div className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files)}}><Upload size={30}/><b>Drop files here</b><span>or browse from your device</span><button onClick={()=>fileRef.current?.click()}><FolderOpen size={16}/> Choose files</button><input ref={fileRef} hidden type="file" multiple accept={active==="images"?"image/jpeg,image/png":"application/pdf"} onChange={e=>{choose(e.target.files);e.currentTarget.value="";}}/><small>{active==="merge"?"Select multiple PDFs":active==="images"?"JPG and PNG supported":"Select one PDF · Files stay on your device"}</small></div>
    {files.map((f,i)=><div className="file" key={i}><FileText size={17}/>{f.name} <small>{(f.size/1048576).toFixed(2)} MB</small><button aria-label={`Remove ${f.name}`} onClick={()=>setFiles(prev=>prev.filter((_,n)=>n!==i))}><X size={16}/></button></div>)}
    {["split","delete","extract","reorder"].includes(active)&&<label>{active==="split"?"Output page ranges":active==="reorder"?"New page order":"Page numbers or ranges"}<input value={range} onChange={e=>setRange(e.target.value)} placeholder="e.g. 1-3,4-6"/></label>}
    {active==="metadata"&&<><label>Title<input value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Author<input value={author} onChange={e=>setAuthor(e.target.value)}/></label><label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)}/></label></>}
    {active==="rotate"&&<label>Rotation<select value={rotation} onChange={e=>setRotation(e.target.value)}><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label>}
    {active==="watermark"&&<label>Watermark text<input value={watermark} onChange={e=>setWatermark(e.target.value)}/></label>}
    <h3>2. Process your PDF</h3><button className="process" disabled={!files.length||busy} onClick={process}>{busy?"Processing...":"Process PDF"} <ArrowRight size={17}/></button>{notice&&<div className="notice">{notice}</div>}<div className="local"><ShieldCheck size={15}/> Secure processing — your files are not uploaded.</div>
   </div></div>}
    <footer>© 2026 Jai PDF Tools · Made for simpler document workflows · Privacy-first</footer>
   </section>
  </div>
 </main>
}
