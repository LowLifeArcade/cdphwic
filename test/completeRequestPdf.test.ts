import {expect,it} from 'vitest';
import {PDFDocument} from 'pdf-lib';

it('merges PDFs, turns supported image uploads into pages, and embeds WEBP files',async()=>{
 const {mergeRequestDocumentsPdf}=await import('../server/utils/completeRequestPdf');
 const first=await PDFDocument.create();first.addPage();const firstBytes=await first.save();
 const second=await PDFDocument.create();second.addPage();const secondBytes=await second.save();
 const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC','base64'));
 const merged=await mergeRequestDocumentsPdf([
  {fileName:'prescription.pdf',contentType:'application/pdf',data:firstBytes},
  {fileName:'agency-reply.pdf',contentType:'application/pdf',data:secondBytes},
  {fileName:'photo.png',contentType:'image/png',data:png},
  {fileName:'scan.webp',contentType:'image/webp',data:new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80])},
 ]);
 expect((await PDFDocument.load(merged)).getPageCount()).toBe(3);
 const withoutWebp=await mergeRequestDocumentsPdf([
  {fileName:'prescription.pdf',contentType:'application/pdf',data:firstBytes},
  {fileName:'agency-reply.pdf',contentType:'application/pdf',data:secondBytes},
  {fileName:'photo.png',contentType:'image/png',data:png},
 ]);
 expect(merged.byteLength).toBeGreaterThan(withoutWebp.byteLength);
});

it('adds a readable page when WEBP attachments are the only PDF content',async()=>{
 const {mergeRequestDocumentsPdf}=await import('../server/utils/completeRequestPdf');
 const merged=await mergeRequestDocumentsPdf([{fileName:'scan.webp',contentType:'image/webp',data:new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80])}]);
 const pdf=await PDFDocument.load(merged);
 expect(pdf.getPageCount()).toBe(1);
});

it('builds the complete PDF filename from participant, formulas, and submission date',async()=>{
 const {completeRequestPdfFilename}=await import('../shared/completeRequestPdf');
 expect(completeRequestPdfFilename({participantName:'Jordan Lee',productName:'EleCare',submissionDate:'2026-12-08'})).toBe('Jordan Lee EleCare 2026-12-08.pdf');
 expect(completeRequestPdfFilename({participantFirstName:'Jordan',participantLastName:'Lee',participantName:'Ignored Name',requestedFormulas:[{productName:'EleCare',productForm:'powder',ouncesPrescribed:10},{productName:'Alfamino',productForm:'powder',ouncesPrescribed:5}],submissionDate:'2026-12-08'})).toBe('Jordan Lee EleCare + Alfamino 2026-12-08.pdf');
 expect(completeRequestPdfFilename({participantName:'Jordan Lee',productName:'EleCare'})).toBe('Jordan Lee EleCare Unknown Date.pdf');
});

it('orders Authorization before the prescription and remaining request documents',async()=>{
 const {orderCompleteRequestPdfSources}=await import('../server/utils/completeRequestPdf');
 const source=(fileName:string)=>({fileName,contentType:'application/pdf',data:new Uint8Array()});
 expect(orderCompleteRequestPdfSources(source('authorization.pdf'),[source('prescription.pdf'),source('reply.pdf')]).map(item=>item.fileName)).toEqual(['authorization.pdf','prescription.pdf','reply.pdf']);
});
