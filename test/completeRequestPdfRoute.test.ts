import {afterEach,expect,it,vi} from 'vitest';
import {PDFDocument} from 'pdf-lib';
import {surplusDb} from './helpers/surplusDb';
import {ensureSubmittedRequest} from '../server/utils/submittedRequests';

vi.stubGlobal('defineEventHandler',(handler:any)=>handler);
vi.stubGlobal('getHeader',(event:any)=>event.identity);
vi.stubGlobal('getRouterParam',(_event:any)=>'9972');
vi.stubGlobal('createError',(error:any)=>Object.assign(new Error(error.statusMessage),error));
vi.stubGlobal('setResponseHeader',(event:any,name:string,value:string)=>{event.responseHeaders??={};event.responseHeaders[name]=value;});
const {default:complete}=await import('../server/api/requests/[id]/complete-file.pdf.get');
afterEach(()=>vi.restoreAllMocks());
async function fixture(received:boolean){
 const {db}=surplusDb();const pdf=await PDFDocument.create();pdf.addPage();const bytes=await pdf.save();const data=new Map<string,Uint8Array>([['rx-key',bytes],['upload-key',bytes]]);
 const bucket={get:vi.fn(async(key:string)=>data.has(key)?{arrayBuffer:async()=>{const bytes=data.get(key)!;return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);}}:null)};
 const receipt=received?{receiptConfirmed:true,receivedAt:'2026-11-01',receivedCases:1}:{};
 const request=await ensureSubmittedRequest(db,{id:9972,submissionId:`complete-file-${received}`,agencyId:10,agencyMemberId:100,participantName:'Synthetic',productName:'Fortini',productForm:'ready-to-feed',approved:true,status:'complete',dateOrdered:'2026-10-30',prescriptionAttachment:{storageKey:'rx-key',fileName:'rx.pdf',contentType:'application/pdf',size:100},shipments:[{eta:'2026-11-01',casesShipped:1,unitsPerCase:6,carrier:'ups',trackingNumbers:['A'],...receipt}],moreInfoRequests:[{id:'note',notes:'Please upload form',requestedAt:'2026-10-01',requestedBy:3,responses:[{id:'reply',notes:'See attached',respondedAt:'2026-10-02',respondedBy:2,respondedAs:'agency',attachments:[{id:'file',storageKey:'upload-key',fileName:'form.pdf',contentType:'application/pdf',size:100,uploadedAt:'2026-10-02',uploadedBy:2}]}]}]});
 return {db,bucket,request,event:{identity:'agency',context:{cloudflare:{env:{CDPHWIC:db,PRESCRIPTIONS:bucket}}},responseHeaders:{}} as any};
}
it('includes Authorization when available even while order or transfer receipts are pending',async()=>{
 const ready=await fixture(true);const result=await complete(ready.event);expect((await PDFDocument.load(result)).getPageCount()).toBeGreaterThan(2);expect(ready.event.responseHeaders['content-type']).toBe('application/pdf');
 const pending=await fixture(false);const pendingResult=await complete(pending.event);expect((await PDFDocument.load(pendingResult)).getPageCount()).toBeGreaterThan(2);
});
