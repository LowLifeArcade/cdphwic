import {describe,expect,it} from 'vitest';
import type {RequestRecord} from '../shared/domain';
import {documentationExtensionOfferAvailable,documentationExtensionOfferState,documentationExtensionSubmissionAllowed,evaluateDocumentationExtension} from '../shared/documentationExtensions';

const source=(overrides:Partial<RequestRecord>={}):RequestRecord=>({id:1,agencyId:10,agencyMemberId:2,participantName:'Child',participantDob:'2021-08-14',productName:'Formula',status:'approved',durationMonths:6,...overrides});

describe('medical documentation extension policy',()=>{
 it('counts distinct benefit months with positive authorization across linked requests',()=>{
  const result=evaluateDocumentationExtension(source({formulaAuthorizations:[{productName:'Formula',productForm:'powder',benefitIssuances:[{month:'2026-01',quantity:1},{month:'2026-02',quantity:2}]}]}),[
   source({id:2,requestKind:'extension',documentationExtensionSourceRequestId:1,formulaAuthorizations:[{productName:'Formula',productForm:'powder',benefitIssuances:[{month:'2026-02',quantity:3},{month:'2026-03',quantity:1}]}]})
  ],'2026-04-01',['2026-04','2026-05']);
  expect(result).toMatchObject({usedMonths:3,remainingMonths:3,error:''});
 });

 it('reserves months on a pending extension so another request cannot reuse them',()=>{
  const result=evaluateDocumentationExtension(source({benefitIssuances:[{month:'2026-01',quantity:1},{month:'2026-02',quantity:1},{month:'2026-03',quantity:1}]}),[
   source({id:2,requestKind:'extension',documentationExtensionSourceRequestId:1,status:'opened',benefitMonthsRequested:['2026-04','2026-05']})
  ],'2026-06-01',['2026-06']);
  expect(result).toMatchObject({usedMonths:5,remainingMonths:1,error:''});
 });

 it('rejects documentation durations above six months',()=>{
  expect(evaluateDocumentationExtension(source({durationMonths:12}),[],'2026-01-01',['2026-01']).error).toMatch(/1 and 6 months/);
 });

 it('allows the fifth birthday month but blocks months after it',()=>{
  expect(evaluateDocumentationExtension(source(),[],'2026-08-01',['2026-08']).error).toBe('');
  expect(evaluateDocumentationExtension(source(),[],'2026-08-01',['2026-09']).error).toMatch(/birthday month/);
  expect(evaluateDocumentationExtension(source(),[],'2026-08-15',['2026-08']).error).toMatch(/aged out/);
 });

 it('rejects a start date after the fifth birthday month',()=>{
  expect(evaluateDocumentationExtension(source(),[],'2026-09-01',['2026-09']).error).toMatch(/aged out/);
 });

 it('rejects requests that exceed remaining duration',()=>{
  const result=evaluateDocumentationExtension(source({benefitIssuances:[{month:'2026-01',quantity:1},{month:'2026-02',quantity:1},{month:'2026-03',quantity:1},{month:'2026-04',quantity:1}]}),[],'2026-05-01',['2026-05','2026-06','2026-07']);
  expect(result).toMatchObject({remainingMonths:2});
  expect(result.error).toMatch(/remain/);
 });

 it('rejects a benefit month already used by the source request',()=>{
  const result=evaluateDocumentationExtension(source({benefitIssuances:[{month:'2026-01',quantity:1}]}),[],'2026-01-01',['2026-01']);
  expect(result.error).toMatch(/already been used/);
 });

 it('fails closed when the source does not have a valid date of birth',()=>{
  expect(evaluateDocumentationExtension(source({participantDob:undefined}),[],'2026-01-01',['2026-01']).error).toMatch(/Date of Birth/);
 });

 it('shows an active offer while eligible documentation months remain',()=>{
  const eligible=source({
   durationMonths:6,
   prescriptionAttachment:{storageKey:'private/rx.pdf',fileName:'rx.pdf',contentType:'application/pdf',size:100},
   documentationExtensionOffer:{enabled:true,updatedAt:'2026-01-01T00:00:00Z',updatedBy:1,eligibleFrom:'2026-01-01',eligibleThrough:'2026-01-10'},
  });
  expect(documentationExtensionOfferAvailable(eligible,[],'2026-01-01')).toBe(true);
 });

 it('hides offers that are withdrawn, exhausted, missing documentation, or aged out',()=>{
  const eligible=source({
   durationMonths:6,
   prescriptionAttachment:{storageKey:'private/rx.pdf',fileName:'rx.pdf',contentType:'application/pdf',size:100},
   documentationExtensionOffer:{enabled:true,updatedAt:'2026-01-01T00:00:00Z',updatedBy:1,eligibleFrom:'2026-01-01',eligibleThrough:'2026-01-10'},
  });
  const monthsUsed=[1,2,3,4,5,6].map(month=>({month:`2026-${String(month).padStart(2,'0')}`,quantity:1}));
  const linked=[{...source({id:2,requestKind:'extension',documentationExtensionSourceRequestId:1}),benefitMonthsRequested:['2026-07','2026-08','2026-09']} as RequestRecord];
  expect(documentationExtensionOfferAvailable({...eligible,documentationExtensionOffer:{...eligible.documentationExtensionOffer!,enabled:false}},[],'2026-01-01')).toBe(false);
  expect(documentationExtensionOfferAvailable({...eligible,benefitIssuances:monthsUsed},[],'2026-01-01')).toBe(false);
  expect(documentationExtensionOfferAvailable({...eligible,prescriptionAttachment:undefined},[],'2026-01-01')).toBe(false);
  expect(documentationExtensionOfferAvailable({...eligible,benefitIssuances:[{month:'2026-09',quantity:1}]},[],'2026-01-01')).toBe(false);
  expect(documentationExtensionOfferAvailable({...eligible,benefitsStartDate:'2026-02-31'},[],'2026-01-01')).toBe(false);
  expect(documentationExtensionOfferAvailable(eligible,linked,'2026-01-01')).toBe(false);
 });

 it('blocks early submissions, allows a five-day late grace period, then requires staff to reopen',()=>{
  const offer={enabled:true,updatedAt:'2026-01-01T00:00:00Z',updatedBy:1,eligibleFrom:'2026-04-10',eligibleThrough:'2026-04-20'};
  expect(documentationExtensionOfferState(offer,'2026-04-09')).toBe('upcoming');
  expect(documentationExtensionSubmissionAllowed(offer,'2026-04-09')).toBe(false);
  expect(documentationExtensionOfferState(offer,'2026-04-20')).toBe('open');
  expect(documentationExtensionSubmissionAllowed(offer,'2026-04-20')).toBe(true);
  expect(documentationExtensionOfferState(offer,'2026-04-25')).toBe('late');
  expect(documentationExtensionSubmissionAllowed(offer,'2026-04-25')).toBe(true);
  expect(documentationExtensionOfferState(offer,'2026-04-26')).toBe('expired');
  expect(documentationExtensionSubmissionAllowed(offer,'2026-04-26')).toBe(false);
 });
});
