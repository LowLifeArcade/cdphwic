import {afterEach,expect,it,vi} from 'vitest';
import {surplusDb} from './helpers/surplusDb';
import {ensureSubmittedRequest,requestMoreInfo} from '../server/utils/submittedRequests';
import {getDemoUser} from '../server/utils/session';

vi.mock('h3',async()=>{const actual=await vi.importActual<any>('h3');return {...actual,getHeader:(event:any)=>event.identity,getRouterParam:()=>String(eventId),readMultipartFormData:(event:any)=>event.parts};});
vi.stubGlobal('defineEventHandler',(handler:any)=>handler);
vi.stubGlobal('getHeader',(event:any)=>event.identity);
vi.stubGlobal('getRouterParam',(event:any,name:string)=>name==='id'?String(eventId):event.attachmentId);
vi.stubGlobal('readMultipartFormData',(event:any)=>event.parts);
vi.stubGlobal('createError',(error:any)=>Object.assign(new Error(error.statusMessage),error));
vi.stubGlobal('setResponseHeader',(event:any,name:string,value:string)=>{event.responseHeaders??={};event.responseHeaders[name]=value;});
let eventId='9971';
const {default:upload}=await import('../server/api/requests/[id]/more-info-reply.post');
const {default:readAttachment}=await import('../server/api/requests/[id]/more-info-attachments/[attachmentId].get');
afterEach(()=>{vi.restoreAllMocks();});
async function fixture(){
 const {db}=surplusDb();const objects=new Map<string,Uint8Array>();const bucket={put:vi.fn(async(key:string,value:Uint8Array)=>{objects.set(key,value);}),get:vi.fn(async(key:string)=>objects.has(key)?{body:objects.get(key)}:null),delete:vi.fn(async(key:string)=>{objects.delete(key);})};
 let request=await ensureSubmittedRequest(db,{id:9971,submissionId:'reply-file-route',agencyId:10,agencyMemberId:100,participantName:'Synthetic',productName:'Fortini',status:'opened'});
 request=await requestMoreInfo(db,request,getDemoUser('internal'),'Please attach the signed form.',request.revision??0);
 const file=Buffer.from('%PDF-1.4 test');
 const event:any={identity:'agency',context:{cloudflare:{env:{CDPHWIC:db,PRESCRIPTIONS:bucket,ENV:'dev'}}},parts:[{name:'noteId',data:Buffer.from(request.moreInfoRequests![0]!.id)},{name:'notes',data:Buffer.from('Attached.')},{name:'revision',data:Buffer.from(String(request.revision))},{name:'file',filename:'signed.pdf',type:'application/pdf',data:file}]};
 return {db,bucket,objects,event,request};
}
it('stores reply uploads privately and attaches metadata to the saved agency response',async()=>{
 const f=await fixture();const result=await upload(f.event);
 expect(result.request.moreInfoRequests![0]!.responses![0]).toMatchObject({notes:'Attached.',respondedAs:'agency',attachments:[{fileName:'signed.pdf',contentType:'application/pdf',size:13}]});
 expect(f.bucket.put).toHaveBeenCalledOnce();expect(f.objects.size).toBe(1);
});
it('rejects non-agency uploaders and cleans R2 objects after a stale revision',async()=>{
 const f=await fixture();f.event.identity='internal';await expect(upload(f.event)).rejects.toMatchObject({statusCode:403});expect(f.bucket.put).not.toHaveBeenCalled();
 f.event.identity='agency';f.event.parts.find((part:any)=>part.name==='revision').data=Buffer.from('0');await expect(upload(f.event)).rejects.toMatchObject({statusCode:409});expect(f.objects.size).toBe(0);
});
it('serves attached files only to users who can access the request',async()=>{
 const f=await fixture();const result=await upload(f.event);f.event.attachmentId=result.request.moreInfoRequests![0]!.responses![0]!.attachments![0]!.id;
 const body=await readAttachment(f.event);expect(body).toBe(f.objects.values().next().value);expect(f.event.responseHeaders).toMatchObject({'content-type':'application/pdf','cache-control':'private, no-store'});
 f.event.identity='agency';f.event.context.cloudflare.env.CDPHWIC=f.db;const stored=await f.db.prepare('SELECT request_json FROM surplus_submissions WHERE id=?').bind(f.request.submissionId).first<string>('request_json');const altered=JSON.parse(stored!);altered.agencyId=11;await f.db.prepare('UPDATE surplus_submissions SET request_json=? WHERE id=?').bind(JSON.stringify(altered),f.request.submissionId).run();
 await expect(readAttachment(f.event)).rejects.toMatchObject({statusCode:404});
});
