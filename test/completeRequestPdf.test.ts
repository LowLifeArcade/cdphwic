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
