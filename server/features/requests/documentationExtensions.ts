import type {RequestRecord,SessionUser} from '../../../shared/domain';
import {evaluateDocumentationExtension,documentationExtensionSuggestedStartDate,documentationExtensionOfferState,documentationExtensionSubmissionAllowed} from '../../../shared/documentationExtensions';
import {localDate,isReviewer} from '../../../shared/surplus';
import {submittedRequest,submittedRequests} from './persistence';

function fail(statusCode:number,statusMessage:string):never { throw Object.assign(new Error(statusMessage),{statusCode,statusMessage}); }
function dateForMonth(month:string){return `${month}-01`;}
function sourceHasExtensionDocument(source:RequestRecord){return !!source.prescriptionAttachment&&source.requestKind!=='extension'&&!source.documentationExtensionSourceRequestId&&Number.isInteger(source.durationMonths)&&source.durationMonths! >=1&&source.durationMonths! <=6&&!!source.participantDob;}

async function extensionContext(db:D1Database,id:number,user:SessionUser,enabled:boolean){
 if(!enabled)fail(409,'Medical documentation extensions are currently disabled.');
 if(isReviewer(user)||user.memberType!=='agency'||!user.agencyId)fail(403,'Only the Local Agency assigned to this request can submit an extension.');
 const source=await submittedRequest(db,id,user);
 if(!source||source.agencyId!==user.agencyId)fail(404,'Request not found.');
 if(!source.documentationExtensionOffer?.enabled)fail(409,'The extension offer is no longer active.');
 if(!sourceHasExtensionDocument(source))fail(409,'This request does not have eligible medical documentation for an extension.');
 const records=await submittedRequests(db,user);
 const linked=records.filter(request=>request.documentationExtensionSourceRequestId===source.id);
 return {source,linked};
}

export async function getDocumentationExtension(db:D1Database,id:number,user:SessionUser,enabled:boolean){
 const {source,linked}=await extensionContext(db,id,user,enabled);
 const suggestedDate=documentationExtensionSuggestedStartDate(source,linked,localDate());
 const suggestedMonth=suggestedDate.slice(0,7);
 const evaluation=evaluateDocumentationExtension(source,linked,suggestedDate,[]);
 const monthLimit=Math.min(3,evaluation.remainingMonths);
 const suggestedMonths:string[]=[];
 for(let i=0;i<monthLimit;i++){
  const month=new Date(Date.UTC(Number(suggestedMonth.slice(0,4)),Number(suggestedMonth.slice(5,7))-1+i,1)).toISOString().slice(0,7);
  if(evaluation.ageOutMonth&&month>evaluation.ageOutMonth)break;
  suggestedMonths.push(month);
 }
 const initial=evaluateDocumentationExtension(source,linked,suggestedDate,suggestedMonths);
 if(initial.error)fail(409,initial.error);
 return {source,remainingMonths:evaluation.remainingMonths,ageOutMonth:evaluation.ageOutMonth,suggestedBenefitsStartDate:suggestedDate,suggestedMonths,offerState:documentationExtensionOfferState(source.documentationExtensionOffer,localDate())};
}

export async function createDocumentationExtension(db:D1Database,id:number,user:SessionUser,enabled:boolean,input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Enter the extension request details.');
 const body=input as Record<string,unknown>;
 const allowed=new Set(['operationId','sourceRevision','benefitsStartDate','benefitMonthsRequested','note','medicalStatus','mediCalStatus']);
 if(Object.keys(body).some(key=>!allowed.has(key)))fail(400,'The extension request contains unsupported fields.');
 const operationId=body.operationId;
 const sourceRevision=body.sourceRevision;
 const note=typeof body.note==='string'?body.note.trim():'';
 const medicalStatus=body.medicalStatus;
 const mediCalStatus=body.mediCalStatus;
 if(typeof operationId!=='string'||! /^[\w-]{8,100}$/.test(operationId)||!Number.isInteger(sourceRevision)||!note||note.length>2000||!['yes','no'].includes(String(medicalStatus))||(medicalStatus==='yes'&&!['Denied','Pending PA','Product Not Covered'].includes(String(mediCalStatus)))||(medicalStatus==='no'&&mediCalStatus!==undefined))fail(400,'Enter Health Insurance, the Medi-Cal Status when applicable, and a valid note.');
 const {source,linked}=await extensionContext(db,id,user,enabled);
 const offerState=documentationExtensionOfferState(source.documentationExtensionOffer,localDate());
 if(offerState==='upcoming')fail(409,'This extension offer is not available until its eligibility start date.');
 if(!documentationExtensionSubmissionAllowed(source.documentationExtensionOffer,localDate()))fail(409,'This extension offer has expired. Contact CDPH/WIC to ask whether the eligibility window can be reopened.');
 const prior=linked.find(request=>request.documentationExtensionOperationId===operationId);
 if(prior){
  if(prior.documentationExtensionNote!==note||prior.benefitsStartDate!==body.benefitsStartDate||JSON.stringify(prior.benefitMonthsRequested)!==JSON.stringify(body.benefitMonthsRequested)||prior.medicalStatus!==medicalStatus||prior.mediCalStatus!==mediCalStatus)fail(409,'This extension request reference was already used with different details.');
  return {request:prior};
 }
 if(sourceRevision!==(source.revision??0))fail(409,'The source request changed. Reload the extension form before submitting.');
 if(!Array.isArray(body.benefitMonthsRequested)||body.benefitMonthsRequested.some(month=>typeof month!=='string'))fail(400,'Select the requested benefit months.');
 const requestedMonths=body.benefitMonthsRequested as string[];
 const policy=evaluateDocumentationExtension(source,linked,String(body.benefitsStartDate??''),requestedMonths);
 if(policy.error)fail(400,policy.error);
 const sequence=await db.prepare('INSERT INTO surplus_request_ids DEFAULT VALUES RETURNING id').first<number>('id');
 if(!sequence)fail(503,'Could not allocate request ID.');
 const requestId=1000000+sequence;
 const submissionId=crypto.randomUUID();
 const request:RequestRecord={
  id:requestId,submissionId,revision:0,agencyId:source.agencyId,agencyMemberId:source.agencyMemberId,
  assignedInternalMemberId:source.assignedInternalMemberId,participantFamilyId:source.participantFamilyId,
  participantName:source.participantName,participantFirstName:source.participantFirstName,participantLastName:source.participantLastName,
  participantDob:source.participantDob,wicIndividualId:source.wicIndividualId,productId:source.productId,productName:source.productName,
  productForm:source.productForm,requestedFormulas:source.requestedFormulas,category:source.category,status:'unopened',
  submissionDate:new Date().toISOString(),durationMonths:source.durationMonths,benefitsStartDate:String(body.benefitsStartDate),
  benefitMonthsRequested:requestedMonths,doctorPrintedName:source.doctorPrintedName,doctorHasSignedOff:source.doctorHasSignedOff,
  doctorSignature:source.doctorSignature,doctorOfficeName:source.doctorOfficeName,doctorOfficeAddress:source.doctorOfficeAddress,
  doctorOfficePhone:source.doctorOfficePhone,prescriptionAttachment:source.prescriptionAttachment,prescriptionSignedDate:source.prescriptionSignedDate,
  medicalStatus:medicalStatus as RequestRecord['medicalStatus'],mediCalStatus:mediCalStatus as RequestRecord['mediCalStatus'],diagnosis:source.diagnosis,wicFoodRestrictions:source.wicFoodRestrictions,
  wicFoodRestrictionDetails:source.wicFoodRestrictionDetails,wicStaffFoodRestrictions:source.wicStaffFoodRestrictions,
  wicNutritionStaffNotes:source.wicNutritionStaffNotes,wicNutritionStaffName:source.wicNutritionStaffName,formulaFlavor:source.formulaFlavor,
  genericFields:source.genericFields,company:source.company,breastfeedingStatus:source.breastfeedingStatus,
  breastfeedingDiscontinuedDate:source.breastfeedingDiscontinuedDate,shipping:source.shipping,
  requestKind:'extension',documentationExtensionSourceRequestId:source.id,
  documentationExtensionOperationId:operationId,documentationExtensionNote:note,
  documentationExtensionOfferWindow:{eligibleFrom:source.documentationExtensionOffer!.eligibleFrom!,eligibleThrough:source.documentationExtensionOffer!.eligibleThrough!},
  documentationExtensionSubmittedLate:offerState==='late',approved:false,
 };
 const sourceUpdated:RequestRecord={...source,revision:(source.revision??0)+1};
 const payload=JSON.stringify(request);
 try{
  await db.batch([
   db.prepare('INSERT INTO surplus_guard(ok) SELECT CASE WHEN EXISTS(SELECT 1 FROM surplus_submissions WHERE id=? AND request_json=? AND agency_id=?) THEN 1 ELSE 0 END').bind(source.submissionId??`legacy-${source.id}`,JSON.stringify(source),source.agencyId),
   db.prepare('UPDATE surplus_submissions SET request_json=? WHERE id=?').bind(JSON.stringify(sourceUpdated),source.submissionId??`legacy-${source.id}`),
   db.prepare('INSERT INTO surplus_submissions(id,agency_id,request_json,payload,actor_id) VALUES(?,?,?,?,?)').bind(submissionId,request.agencyId,payload,payload,user.id),
   db.prepare('INSERT INTO request_attachments(request_id,attachment_type,file_name,storage_key_stub,content_type,file_size) VALUES(?,?,?,?,?,?)').bind(request.id,'prescription',source.prescriptionAttachment!.fileName,source.prescriptionAttachment!.storageKey,source.prescriptionAttachment!.contentType,source.prescriptionAttachment!.size),
   db.prepare('DELETE FROM surplus_guard'),
  ]);
 }catch{fail(409,'The source request changed or the extension was already submitted. Reload the request and try again.');}
 return {request};
}
