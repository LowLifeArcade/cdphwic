import {describe,it,expect,vi} from 'vitest';
import {surplusDb} from './helpers/surplusDb';
import {ensureSubmittedRequest} from '../server/utils/submittedRequests';
import {getDemoUser} from '../server/utils/session';
import {localDate} from '../shared/surplus';
import type {RequestRecord} from '../shared/domain';

vi.stubGlobal('defineEventHandler',(handler:unknown)=>handler);
vi.stubGlobal('getRouterParam',(event:{params?:Record<string,string>},key:string)=>event.params?.[key]);
vi.stubGlobal('getHeader',(event:{identity?:string})=>event.identity);
vi.stubGlobal('readBody',(event:{body:unknown})=>event.body);
vi.stubGlobal('createError',(detail:any)=>Object.assign(new Error(detail.statusMessage),detail));
let enabled=true;
vi.stubGlobal('useRuntimeConfig',()=>({public:{medicalDocumentationExtensions:enabled}}));
const {default:get}=await import('../server/api/requests/[id]/extensions.get');
const {default:post}=await import('../server/api/requests/[id]/extensions.post');

async function fixture(){
 const {db,sqlite}=surplusDb();
 sqlite.exec('CREATE TABLE request_attachments(id INTEGER PRIMARY KEY,request_id INTEGER,attachment_type TEXT,file_name TEXT,storage_key_stub TEXT,content_type TEXT,file_size INTEGER)');
 const source=await ensureSubmittedRequest(db,{id:4401,submissionId:'documentation-extension-source',agencyId:10,agencyMemberId:100,participantName:'Child Example',participantFirstName:'Child',participantLastName:'Example',participantDob:'2022-01-20',productName:'Formula',productForm:'powder',status:'approved',durationMonths:6,benefitsStartDate:'2026-01-01',benefitMonthsRequested:['2026-01','2026-02','2026-03'],prescriptionSignedDate:'2025-12-01',doctorPrintedName:'Provider',doctorOfficeName:'Clinic',doctorOfficeAddress:'Address',doctorOfficePhone:'5555555555',prescriptionAttachment:{storageKey:'private/rx.pdf',fileName:'rx.pdf',contentType:'application/pdf',size:100},documentationExtensionOffer:{enabled:true,eligibleFrom:'2026-01-01',eligibleThrough:'2027-01-31',updatedAt:'2026-11-01T00:00:00.000Z',updatedBy:getDemoUser('internal').id},benefitIssuances:[{month:'2026-01',quantity:1},{month:'2026-02',quantity:1},{month:'2026-03',quantity:1}] } as RequestRecord);
 const event=(identity='agency',body:any={},id=source.id)=>({params:{id:String(id)},identity,body,context:{cloudflare:{env:{CDPHWIC:db}}},db});
 return {db,sqlite,source,event};
}

describe('documentation extension routes',()=>{
 it('returns source details and remaining months only to the offered source agency',async()=>{
  const f=await fixture();
  const result=await get(f.event() as never);
  expect(result).toMatchObject({source:{id:f.source.id,participantName:'Child Example',prescriptionAttachment:{fileName:'rx.pdf'}},remainingMonths:3});
  const other=await ensureSubmittedRequest(f.db,{id:4402,submissionId:'other-agency-extension-source',agencyId:11,agencyMemberId:101,participantName:'Other Child',productName:'Formula',status:'approved',durationMonths:6,prescriptionAttachment:{storageKey:'private/other.pdf',fileName:'other.pdf',contentType:'application/pdf',size:10},documentationExtensionOffer:{enabled:true,updatedAt:'2026-11-01T00:00:00.000Z',updatedBy:getDemoUser('internal').id}} as RequestRecord);
  await expect(get(f.event('agency',undefined,other.id) as never)).rejects.toMatchObject({statusCode:404});
 });

 it('creates a clean linked request, reuses the source attachment, and makes retries idempotent',async()=>{
  const f=await fixture();const body={operationId:'extension-attempt-0001',sourceRevision:f.source.revision??0,benefitsStartDate:'2026-04-01',benefitMonthsRequested:['2026-04','2026-05'],note:'Continue the same plan.',medicalStatus:'yes' as const,mediCalStatus:'Pending PA' as const};
  const created=await post(f.event('agency',body) as never);
  expect(created.request).toMatchObject({requestKind:'extension',documentationExtensionSourceRequestId:f.source.id,benefitsStartDate:body.benefitsStartDate,benefitMonthsRequested:body.benefitMonthsRequested,documentationExtensionNote:body.note,medicalStatus:'yes',mediCalStatus:'Pending PA',prescriptionAttachment:f.source.prescriptionAttachment,status:'unopened',approved:false});
  expect(created.request).not.toHaveProperty('benefitIssuances');
  expect(created.request).not.toHaveProperty('authorizationVersions');
  const retry=await post(f.event('agency',body) as never);
  expect(retry.request.id).toBe(created.request.id);
  expect((await f.db.prepare('SELECT request_id,storage_key_stub FROM request_attachments').all()).results).toContainEqual(expect.objectContaining({request_id:created.request.id,storage_key_stub:'private/rx.pdf'}));
 });

 it('rejects a withdrawn offer, a disabled flag, and age-out or duration violations',async()=>{
  const f=await fixture();const body={operationId:'extension-attempt-0002',sourceRevision:f.source.revision??0,benefitsStartDate:'2026-04-01',benefitMonthsRequested:['2026-04'],note:'Continue',medicalStatus:'no' as const};
  await expect(post(f.event('agency',{...body,operationId:'extension-missing-insurance',medicalStatus:undefined}) as never)).rejects.toMatchObject({statusCode:400,statusMessage:expect.stringContaining('Health Insurance')});
  enabled=false;await expect(get(f.event() as never)).rejects.toMatchObject({statusCode:409});
  await expect(post(f.event('agency',{operationId:'extension-attempt-flag',sourceRevision:f.source.revision??0,benefitsStartDate:'2026-04-01',benefitMonthsRequested:['2026-04'],note:'Continue',medicalStatus:'no'}) as never)).rejects.toMatchObject({statusCode:409});
  enabled=true;
  const withdrawn={...f.source,documentationExtensionOffer:{...f.source.documentationExtensionOffer!,enabled:false}};
  await import('../server/utils/submittedRequests').then(async({updateSubmittedRequest})=>updateSubmittedRequest(f.db,f.source,{documentationExtensionOffer:withdrawn.documentationExtensionOffer}));
  await expect(post(f.event('agency',body) as never)).rejects.toMatchObject({statusCode:409});
 });

 it('rechecks the exact birthday date, duration, and source revision at submission',async()=>{
  const f=await fixture();
  const base={operationId:'extension-attempt-0003',sourceRevision:f.source.revision??0,benefitMonthsRequested:['2027-01'],note:'Continue',medicalStatus:'no'};
  await expect(post(f.event('agency',{...base,benefitsStartDate:'2027-01-21'}) as never)).rejects.toMatchObject({statusCode:400,statusMessage:expect.stringContaining('aged out')});
  await expect(post(f.event('agency',{...base,benefitsStartDate:'2026-04-01',prescriptionAttachment:{storageKey:'attacker/file.pdf'}}) as never)).rejects.toMatchObject({statusCode:400,statusMessage:expect.stringContaining('unsupported fields')});
  const {updateSubmittedRequest}=await import('../server/utils/submittedRequests');
  await updateSubmittedRequest(f.db,f.source,{nextSteps:'Changed after form load'});
  await expect(post(f.event('agency',{...base,benefitsStartDate:'2026-04-01',benefitMonthsRequested:['2026-04']}) as never)).rejects.toMatchObject({statusCode:409,statusMessage:expect.stringContaining('source request changed')});
 });

 it('blocks early and expired submissions, and records late submissions for reviewer decision',async()=>{
  const shift=(days:number)=>{const date=new Date(`${localDate()}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);};
  const early=await fixture();
  const {updateSubmittedRequest}=await import('../server/utils/submittedRequests');
  const earlySource=await updateSubmittedRequest(early.db,early.source,{documentationExtensionOffer:{...early.source.documentationExtensionOffer!,eligibleFrom:shift(1),eligibleThrough:shift(10)}});
  const input={operationId:'extension-early-attempt',sourceRevision:earlySource.revision??0,benefitsStartDate:'2026-04-01',benefitMonthsRequested:['2026-04'],note:'Continue',medicalStatus:'no'};
  await expect(post(early.event('agency',input) as never)).rejects.toMatchObject({statusCode:409,statusMessage:expect.stringContaining('not available until')});
  const expired=await updateSubmittedRequest(early.db,earlySource,{documentationExtensionOffer:{...earlySource.documentationExtensionOffer!,eligibleFrom:shift(-12),eligibleThrough:shift(-6)}});
  await expect(post(early.event('agency',{...input,operationId:'extension-expired-attempt',sourceRevision:expired.revision??0}) as never)).rejects.toMatchObject({statusCode:409,statusMessage:expect.stringContaining('expired')});

  const late=await fixture();
  const lateSource=await updateSubmittedRequest(late.db,late.source,{documentationExtensionOffer:{...late.source.documentationExtensionOffer!,eligibleFrom:shift(-10),eligibleThrough:shift(-1)}});
  const created=await post(late.event('agency',{...input,operationId:'extension-late-attempt',sourceRevision:lateSource.revision??0}) as never);
  expect(created.request).toMatchObject({documentationExtensionSubmittedLate:true,documentationExtensionOfferWindow:{eligibleFrom:shift(-10),eligibleThrough:shift(-1)}});
 });
});
