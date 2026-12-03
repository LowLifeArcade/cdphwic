import {unitLabel} from '../../shared/quantityLabels';
import {formatDisplayDate} from '../../shared/requestPresentation';
import type {SessionUser,RequestRecord,ShipmentIssueEvent} from '../../shared/domain';
import {isReviewer,canSeeAgency,localDate} from '../../shared/surplus';
import {resolveShipmentFormula,shipmentFormulaLabel,shipmentFormulaKey} from '../../shared/shipmentFormulas';
import {requestFormulas} from '../../shared/requestPresentation';
import {formulaOrders} from '../../shared/formulaOrders';
import {fulfillmentProgress,shipmentFulfillmentType} from '../../shared/fulfillmentAllocations';
import {shipmentQuantities,formatShipmentUnits} from '../../shared/shipmentQuantities';
import {requestShipments} from '../../shared/requestShipments';
import {shipmentDispatched} from '../../shared/shipmentReceipts';
import {normalizeMoreInfoSenders} from './moreInfoPresentation';
import {documentationExtensionOfferAvailable,documentationExtensionOfferState} from '../../shared/documentationExtensions';
type ShipmentIssue=NonNullable<NonNullable<RequestRecord['shipments']>[number]['issue']>;
function shipmentIssueEventDetails(issue:ShipmentIssue,event:ShipmentIssueEvent):string|undefined{
 if(event.details?.trim())return event.details.trim();
 if(event.action==='respond')return issue.responses?.find(response=>response.createdAt===event.createdAt)?.notes.trim()||undefined;
 const matchesCurrentIssueAction=(event.action==='report'&&issue.reportedAt===event.createdAt)
  ||(event.action==='update'&&issue.updatedAt===event.createdAt)
  ||((event.action==='resolve'||event.action==='resolve-received')&&issue.resolvedAt===event.createdAt)
  ||(event.action==='reopen'&&issue.reopenedAt===event.createdAt);
 return matchesCurrentIssueAction?issue.notes.trim()||undefined:undefined;
}
function anticipatedEta(savedAt:string){const savedDate=new Date(savedAt);if(!Number.isFinite(savedDate.getTime()))return undefined;const date=new Date(`${localDate(savedDate)}T00:00:00.000Z`);date.setUTCDate(date.getUTCDate()+21);return date.toISOString().slice(0,10);}
export async function requestNotices(db:D1Database,user:SessionUser,medicalDocumentationExtensions=false){
 const reviewer=isReviewer(user);
 if(!reviewer&&(user.memberType!=='agency'||!user.agencyId))return [];
 const records=await (reviewer?db.prepare('SELECT request_json FROM surplus_submissions'):db.prepare('SELECT request_json FROM surplus_submissions WHERE agency_id=?').bind(user.agencyId)).all<{request_json:string}>();
 const reads=await db.prepare('SELECT notice_id FROM surplus_notice_reads WHERE user_id=?').bind(user.id).all<{notice_id:string}>();
 const seen=new Set(reads.results.map(row=>row.notice_id));
 const allRequests=records.results.map(row=>JSON.parse(row.request_json) as RequestRecord);
 const notices:Array<{id:string;kind:string;title:string;request_id:number;participant_name:string;submission_date?:string;formula_label?:string;anticipated_eta?:string;actual_eta?:string;notes:string;version_id?:string;transfer_id?:string;shipment_id?:string;shipment_index?:number;action?:import('../../shared/domain').ShipmentIssueEventAction;issue_type?:'damaged'|'missing'|'incomplete';is_read:number}>=[];
 for(const row of records.results){
  const request=normalizeMoreInfoSenders(JSON.parse(row.request_json) as RequestRecord);
  if(!canSeeAgency(user,request.agencyId))continue;
  const formulaLabel=requestFormulas(request).map(formula=>shipmentFormulaLabel({productName:formula.otherFormulaName||formula.productName,productForm:formula.productForm,flavor:formula.flavor})).join(' + ');
  const actionText={report:'was reported',update:'was updated',respond:'received a response',resolve:'was resolved','resolve-received':'was resolved and marked received',reopen:'was reopened'} as const;
  for(const [shipmentIndex,shipment] of requestShipments(request).entries()){
   const issueHistory=[...(shipment.issue?[shipment.issue]:[]),...(shipment.deletedIssues??[]).map(entry=>entry.issue)];
   const formula=resolveShipmentFormula(request,shipment);
   for(const issue of issueHistory)for(const event of issue.events??[]){
    if(event.actorSide===(user.memberType==='agency'?'agency':'reviewer'))continue;
    const id=`shipment-issue:${request.id}:${event.id}`;
    const issueType=event.issueType[0]!.toUpperCase()+event.issueType.slice(1);
    const summary=`Shipment ${shipmentIndex+1}: ${issueType} issue ${actionText[event.action]}.`;
    const detail=shipmentIssueEventDetails(issue,event);
    notices.push({id,kind:'shipment-issue',title:'Shipment Issue Update',request_id:request.id,participant_name:request.participantName,submission_date:request.submissionDate,formula_label:formula?shipmentFormulaLabel(formula):formulaLabel,...(shipment.shipmentId?{shipment_id:shipment.shipmentId}:{}),shipment_index:shipmentIndex,action:event.action,issue_type:event.issueType,notes:detail?`${summary} ${event.action==='respond'?'Response':'Details'}: ${detail}`:summary,is_read:seen.has(id)?1:0});
   }
  }
  const offer=request.documentationExtensionOffer;
  if(!reviewer&&medicalDocumentationExtensions&&offer?.enabled){
   const linked=allRequests.filter(candidate=>candidate.documentationExtensionSourceRequestId===request.id);
   if(documentationExtensionOfferAvailable(request,linked,localDate())&&['open','late'].includes(documentationExtensionOfferState(offer,localDate()))){const id=`documentation-extension:${request.id}:${offer.updatedAt}`;notices.push({id,kind:'documentation-extension-offer',title:'Medical Documentation Extension Available',request_id:request.id,participant_name:request.participantName,submission_date:request.submissionDate,formula_label:formulaLabel,notes:'Review the prefilled extension request, confirm Health Insurance and Medi-Cal Status, update the Benefits Start Date and requested months, and add a note. The existing medical documentation will be reused.',is_read:seen.has(id)?1:0});}
  }
  if(reviewer){
   for(const note of request.moreInfoRequests??[])if(!note.deletedAt)for(const response of note.responses??[])if(response.respondedAs!=='reviewer'){const id=`followup-response:${response.id}`;notices.push({id,kind:'request-response',title:'Local Agency Response — Request More Info',request_id:request.id,participant_name:request.participantName,submission_date:request.submissionDate,formula_label:formulaLabel,notes:response.notes,is_read:seen.has(id)?1:0});}
   continue;
  }
  for(const note of request.moreInfoRequests??[])if(!note.deletedAt)for(const response of note.responses??[])if(response.respondedAs==='reviewer'){const id=`followup-response:${response.id}`;notices.push({id,kind:'request-response',title:'CDPH/WIC Response — Request More Info',request_id:request.id,participant_name:request.participantName,submission_date:request.submissionDate,formula_label:formulaLabel,notes:response.notes,is_read:seen.has(id)?1:0});}
  const followup=request.moreInfoRequests?.findLast(entry=>!entry.deletedAt&&(!entry.resubmittedAt||entry.resubmissionOpen)&&!entry.resolvedAt);
  if(request.status==='needs_info'&&followup){const id=followup.resubmissionOpen?`followup:${followup.id}:reopen:${followup.resubmissionOpenedAt}`:`followup:${followup.id}`;notices.push({id,kind:'request-info',title:followup.resubmissionOpen?'Request Reopened for Resubmission':'Request More Info — Pending LA',request_id:request.id,participant_name:request.participantName,submission_date:request.submissionDate,formula_label:formulaLabel,notes:followup.notes,is_read:seen.has(id)?1:0});}
  for(const formula of formulaOrders(request).filter(row=>row.specialOrder)){
   const authorization=request.formulaAuthorizations?.find(row=>shipmentFormulaKey(row)===shipmentFormulaKey(formula));
   const savedAt=authorization?.specialOrderSavedAt;
   const eta=savedAt?anticipatedEta(savedAt):undefined;
   if(!savedAt||!eta)continue;
   const shipped=requestShipments(request).find(row=>shipmentDispatched(request,row)&&shipmentFormulaKey(resolveShipmentFormula(request,row))===shipmentFormulaKey(formula));
   const id=`special-order:${request.id}:${shipmentFormulaKey(formula)}:${savedAt}`;
   notices.push({id,kind:'request-special-order',title:'Special Order Delivery Update',request_id:request.id,participant_name:request.participantName,submission_date:request.submissionDate,formula_label:shipmentFormulaLabel(formula),...(shipped?.eta?{actual_eta:shipped.eta}:{anticipated_eta:eta,notes:'Product will take up to 3+ weeks for delivery.'}),is_read:seen.has(id)?1:0});
  }
  for(const version of request.authorizationVersions??[]){
   const id=`authorization:${version.id}`;const record=version.record;const shipment=requestShipments(record)[version.shipmentIndex];
   const formula=shipment?resolveShipmentFormula(record,shipment):undefined;const orderType=shipment?shipmentFulfillmentType(record,shipment):undefined;
   const typeLabel=orderType==='special'?'Special Order':'Standard';
   const quantity=shipment?formatShipmentUnits(shipmentQuantities(record,shipment).expectedUnits,shipmentQuantities(record,shipment).size):'';
   const progress=fulfillmentProgress(record).find(row=>row.formula===shipmentFormulaLabel(formula));
   const remaining=[
    progress?.standard.pending?`${progress.standard.pending} Standard ${progress.standard.pending===1?'case':'cases'} still pending.`:'',
    progress?.special.pending?`${progress.special.pending} Special Order ${progress.special.pending===1?'case':'cases'} still pending.`:'',
   ].filter(Boolean).join(' ');
   const title=shipment?`${typeLabel} Shipment ETA and Authorization Available`:'Shipment ETA and Authorization Available';
   const details=shipment?`${shipmentFormulaLabel(formula)} · ${typeLabel} · ${quantity}. `:'';
   const pending=remaining?` ${remaining}`:'';
   notices.push({id,kind:'request-eta',title,request_id:request.id,participant_name:request.participantName,submission_date:request.submissionDate,formula_label:formula?shipmentFormulaLabel(formula):formulaLabel,version_id:version.id,notes:`${details}ETA sent ${formatDisplayDate(version.sentAt)}.${pending} Review the shipment details and print the State-Issued Formula Authorization.`,is_read:seen.has(id)?1:0});
  }
 }
 if(reviewer){
  const pickups=await db.prepare("SELECT t.id,t.request_id,t.source_agency_id,t.formula_name,t.form,t.quantity,t.shipped_date,COALESCE(json_extract(s.request_json,'$.participantName'),'') AS participant_name,json_extract(s.request_json,'$.submissionDate') AS submission_date FROM surplus_transfers t LEFT JOIN surplus_submissions s ON json_extract(s.request_json,'$.id')=t.request_id WHERE t.request_id IS NOT NULL AND t.status IN ('shipped','received') AND t.shipped_date IS NOT NULL ORDER BY t.shipped_date DESC").all<{id:string;request_id:number;source_agency_id:number;formula_name:string;form:string;quantity:number;shipped_date:string;participant_name:string;submission_date?:string}>();
  for(const pickup of pickups.results){const id=`transfer-pickup:${pickup.id}`;notices.push({id,kind:'transfer-pickup',title:'Transfer Picked Up',request_id:pickup.request_id,participant_name:pickup.participant_name,submission_date:pickup.submission_date,formula_label:shipmentFormulaLabel({productName:pickup.formula_name,productForm:pickup.form as import('../../shared/domain').ProductForm}),transfer_id:pickup.id,notes:`The sending agency confirmed GSO pickup on ${formatDisplayDate(pickup.shipped_date)}: ${pickup.formula_name}, ${pickup.quantity} ${unitLabel(pickup.quantity)}.`,is_read:seen.has(id)?1:0});}
 }
 return notices;
}
