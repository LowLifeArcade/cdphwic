import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';

export interface RequestPdfSource {fileName:string;contentType:string;data:Uint8Array}

export function orderCompleteRequestPdfSources(authorization:RequestPdfSource|undefined,documents:RequestPdfSource[]):RequestPdfSource[]{
 return authorization?[authorization,...documents]:documents;
}

/** Merge request PDFs and render supported images as pages; keep WEBP files embedded in the PDF package. */
export async function mergeRequestDocumentsPdf(sources:RequestPdfSource[]):Promise<Uint8Array>{
 const merged=await PDFDocument.create();
 for(const source of sources){
  if(source.contentType==='application/pdf'){
   const original=await PDFDocument.load(source.data);
   const pages=await merged.copyPages(original,original.getPageIndices());
   for(const page of pages)merged.addPage(page);
   continue;
  }
  if(source.contentType==='image/webp'){
   await merged.attach(source.data,source.fileName,{mimeType:source.contentType});
   continue;
  }
  const image=source.contentType==='image/jpeg'?await merged.embedJpg(source.data):source.contentType==='image/png'?await merged.embedPng(source.data):undefined;
  if(!image)throw new Error(`Unsupported document type: ${source.contentType}`);
  const page=merged.addPage([612,792]);
  const scale=Math.min(540/image.width,720/image.height);
  const width=image.width*scale,height=image.height*scale;
  page.drawImage(image,{x:(612-width)/2,y:(792-height)/2,width,height});
 }
 if(merged.getPageCount()===0){
  const page=merged.addPage([612,792]);
  const font=await merged.embedFont(StandardFonts.Helvetica);
  page.drawText('Request documents are attached to this PDF.',{x:48,y:720,size:16,font,color:rgb(.08,.12,.16)});
  page.drawText('Open the PDF attachments panel to view the included WEBP images.',{x:48,y:690,size:11,font,color:rgb(.35,.38,.42)});
 }
 return merged.save();
}
