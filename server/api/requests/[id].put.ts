import {formulaOrders,allFormulasSpecialOrder,validateFormulaOrders} from '../../../shared/formulaOrders';
import {normalizeShipping,validateShipping} from '../../../shared/shipping';
import {resolveShipping} from '../../utils/clinicStore';
import {validateFormulaAuthorizations} from '../../../shared/formulaAuthorizations';
import type {SimpleShipmentReceiptCommand} from '../../../shared/simpleShipmentReceipts';
import {authorizeRequestTransfer} from '../../utils/requestTransfers';
import {shipmentFeatureFlags,shipmentCaseActionEnabled} from '../../../shared/featureFlags';
import type {ShipmentCaseCommand} from '../../../shared/shipmentCaseTracking';
import type {ShipmentPolicyCommand} from '../../../shared/shipmentPolicy';
import type {ShipmentIssueCommand} from '../../../shared/shipmentIssues';
import {requestShipments} from '../../../shared/requestShipments';
import {confirmShipmentReceipts,shipmentReceived,shipmentFinished,type ShipmentReceiptSelection} from '../../../shared/shipmentReceipts';
import type { RequestRecord } from '../../../shared/domain';
import { getRequestById, updateRequestRecord } from '../../utils/requestStore';
import { reviewSubmittedRequest, submittedRequest, ensureSubmittedRequest, requestMoreInfo, reopenMoreInfoSubmission, resolveMoreInfo, editMoreInfoNote, editMoreInfoMessage, replyToMoreInfo, deleteSubmittedShipment, updateSubmittedRequest, updateSubmittedShipmentIssue, updateSubmittedShipmentCases, updateSubmittedShipmentReceipt, updateSubmittedShipmentPolicy, updateSubmittedSimpleShipmentReceipt } from '../../utils/submittedRequests';
import { getSessionFromHeaders } from '../../utils/session';
import { canSeeAgency, isReviewer } from '../../../shared/surplus';
import { submissionFields } from '../../../shared/requestEditing';
import {issueRequestLocalSurplus,syncRequestLocalSurplus} from '../../utils/requestLocalSurplus';
import {shipmentFormulaKey} from '../../../shared/shipmentFormulas';
import {documentationExtensionFeatureFlags} from '../../../shared/featureFlags';
import {evaluateDocumentationExtension,documentationExtensionSuggestedStartDate,isValidDocumentationExtensionOfferWindow} from '../../../shared/documentationExtensions';
import {localDate} from '../../../shared/surplus';
import {submittedRequests} from '../../features/requests/persistence';
export default defineEventHandler(async (event) => {
    const id = Number(getRouterParam(event, 'id'));
    const updates = await readBody<Partial<RequestRecord> & {recordLocalSurplusIssue?:{formulaIndex:number;month:string;units:number};reviewDecision?:import('../../utils/submittedRequests').ReviewDecisionCommand;editMoreInfoMessage?:import('../../utils/submittedRequests').MoreInfoMessageEdit;reopenMoreInfo?:boolean;resolveMoreInfo?:boolean;moreInfoReply?:import('../../utils/submittedRequests').MoreInfoReply;moreInfoNote?:import('../../utils/submittedRequests').MoreInfoNoteCommand;requestMoreInfo?:{notes:string};confirmShipmentReceipt?:SimpleShipmentReceiptCommand;shipmentPolicy?:ShipmentPolicyCommand;reserveTransferIndex?:number;deleteShipmentIndex?:number;deleteShipmentId?:string;sendEtaShipmentIndex?:number;sendEtaShipmentId?:string;confirmShipmentReceipts?:ShipmentReceiptSelection[];shipmentIssue?:ShipmentIssueCommand;shipmentCases?:ShipmentCaseCommand}>(event);
    const user = getSessionFromHeaders({ 'x-demo-user': getHeader(event, 'x-demo-user') });
    const env = event.context.cloudflare?.env as Partial<Env> | undefined;
    if (!env?.CDPHWIC) throw createError({ statusCode: 503, statusMessage: 'Request database unavailable.' });
    const saved = await submittedRequest(env.CDPHWIC, id, user);
    const raw = saved ?? getRequestById(id);
    if (!raw || !canSeeAgency(user, raw.agencyId))
        throw createError({ statusCode: 404, statusMessage: 'Request not found.' });
    const previous = saved ?? (await ensureSubmittedRequest(env.CDPHWIC, raw));
    if(updates.documentationExtensionOffer!==undefined){
        if(!documentationExtensionFeatureFlags(useRuntimeConfig(event).public).medicalDocumentationExtensions)throw createError({statusCode:409,statusMessage:'Medical documentation extensions are currently disabled.'});
        if(!isReviewer(user))throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can offer a documentation extension.'});
        if(updates.revision!==(previous.revision??0))throw createError({statusCode:409,statusMessage:'Request changed. Reload before changing the extension offer.'});
        const offerInput=updates.documentationExtensionOffer as unknown as {enabled?:unknown;eligibleFrom?:unknown;eligibleThrough?:unknown};
        const enabled=offerInput?.enabled;
        if(typeof enabled!=='boolean')throw createError({statusCode:400,statusMessage:'Select whether to offer a documentation extension.'});
        const eligibleFrom=typeof offerInput.eligibleFrom==='string'?offerInput.eligibleFrom:previous.documentationExtensionOffer?.eligibleFrom;
        const eligibleThrough=typeof offerInput.eligibleThrough==='string'?offerInput.eligibleThrough:previous.documentationExtensionOffer?.eligibleThrough;
        if(enabled){
            if(!isValidDocumentationExtensionOfferWindow(eligibleFrom,eligibleThrough))throw createError({statusCode:400,statusMessage:'Enter a valid eligibility start and end date.'});
            if(!previous.prescriptionAttachment||previous.requestKind==='extension'||previous.documentationExtensionSourceRequestId||!Number.isInteger(previous.durationMonths)||previous.durationMonths!<1||previous.durationMonths!>6||!previous.participantDob)throw createError({statusCode:409,statusMessage:'This request does not have eligible medical documentation for an extension.'});
            const linked=(await submittedRequests(env.CDPHWIC,user)).filter(request=>request.documentationExtensionSourceRequestId===previous.id);
            const suggestedStart=documentationExtensionSuggestedStartDate(previous,linked,localDate());
            const policy=evaluateDocumentationExtension(previous,linked,suggestedStart,[]);
            if(policy.remainingMonths<=0||!policy.ageOutDate||policy.error.includes('aged out'))throw createError({statusCode:409,statusMessage:'No eligible documentation months remain for an extension.'});
        }
        const request=await updateSubmittedRequest(env.CDPHWIC,previous,{documentationExtensionOffer:{enabled,eligibleFrom,eligibleThrough,updatedAt:new Date().toISOString(),updatedBy:user.id}});
        updateRequestRecord(id,request);return {request};
    }
    if(updates.recordLocalSurplusIssue){
        if(updates.revision!==(previous.revision??0))throw createError({statusCode:409,statusMessage:'Request changed. Reload before recording the monthly issue.'});
        if(previous.status==='denied')throw createError({statusCode:409,statusMessage:'Reopen this request before recording a surplus issue.'});
        const command=updates.recordLocalSurplusIssue;
        const issued=await issueRequestLocalSurplus(env.CDPHWIC,previous,command.formulaIndex,command.month,command.units,user);
        const authorizations=(previous.formulaAuthorizations??[]).map((row,index)=>index===command.formulaIndex?{...row,localSurplusIssued:issued}:row);
        const request=await updateSubmittedRequest(env.CDPHWIC,previous,{formulaAuthorizations:authorizations},false,undefined,user.id);
        updateRequestRecord(id,request);return {request};
    }
    if(updates.reviewDecision!==undefined){const request=await reviewSubmittedRequest(env.CDPHWIC,previous,user,updates.reviewDecision,updates.revision!);updateRequestRecord(id,request);return {request};}
    if(previous.status==='denied')throw createError({statusCode:409,statusMessage:'Reopen this request before making changes.'});
    if(!isReviewer(user) && (updates.approved!==undefined || (updates.status!==undefined && updates.status!=='complete')))throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can make review decisions.'});
    if(updates.approved!==undefined)throw createError({statusCode:400,statusMessage:'Use the review decision controls to change approval.'});
    if(updates.status==='denied')throw createError({statusCode:400,statusMessage:'Use Deny and provide a reason for denial.'});
    if(updates.editMoreInfoMessage!==undefined){const request=await editMoreInfoMessage(env.CDPHWIC,previous,user,updates.editMoreInfoMessage,updates.revision!);updateRequestRecord(id,request);return {request};}
    if(updates.reopenMoreInfo!==undefined){
        if(updates.reopenMoreInfo!==true)throw createError({statusCode:400,statusMessage:'Select a valid reopen action.'});
        const request=await reopenMoreInfoSubmission(env.CDPHWIC,previous,user,updates.revision!);updateRequestRecord(id,request);return {request};
    }
    if(updates.resolveMoreInfo!==undefined){
        if(updates.resolveMoreInfo!==true)throw createError({statusCode:400,statusMessage:'Select a valid resolution action.'});
        const request=await resolveMoreInfo(env.CDPHWIC,previous,user,updates.revision!);updateRequestRecord(id,request);return {request};
    }
    if(updates.moreInfoReply!==undefined){const request=await replyToMoreInfo(env.CDPHWIC,previous,user,updates.moreInfoReply,updates.revision!);updateRequestRecord(id,request);return {request};}
    if(updates.moreInfoNote!==undefined){const request=await editMoreInfoNote(env.CDPHWIC,previous,user,updates.moreInfoNote,updates.revision!);updateRequestRecord(id,request);return {request};}
    if(updates.requestMoreInfo!==undefined){const request=await requestMoreInfo(env.CDPHWIC,previous,user,updates.requestMoreInfo?.notes,updates.revision!);updateRequestRecord(id,request);return {request};}
    if(updates.reserveTransferIndex!==undefined){
        if(!isReviewer(user))throw createError({statusCode:403,statusMessage:'Only Admin or CDPH/WIC can authorize agency transfers.'});
        if(!previous.formulaAuthorizations?.length)throw createError({statusCode:409,statusMessage:'Save the State-Issued Formula Authorization and supply plan before reserving transfer stock.'});
        if(updates.revision!==(previous.revision??0))throw createError({statusCode:409,statusMessage:'Shipment details changed. Reload before authorizing a transfer.'});
        const request=await authorizeRequestTransfer(env.CDPHWIC,previous,updates.shipmentDrafts??[],updates.reserveTransferIndex,user);
        updateRequestRecord(id,request);return {request};
    }
    if(updates.deleteShipmentIndex!==undefined || updates.deleteShipmentId!==undefined){
        if(!isReviewer(user))throw createError({statusCode:403,statusMessage:'Only Admin or CDPH/WIC can delete shipments.'});
        if(updates.revision!==(previous.revision??0))throw createError({statusCode:409,statusMessage:'Shipment details changed. Reload the request before deleting a shipment.'});
        const request=await deleteSubmittedShipment(env.CDPHWIC,previous,updates.deleteShipmentIndex ?? -1,user.id,updates.deleteShipmentId);
        updateRequestRecord(id,request);
        return {request};
    }
    if(updates.shipmentPolicy!==undefined){
        if(!isReviewer(user))throw createError({statusCode:403});
        const request=await updateSubmittedShipmentPolicy(env.CDPHWIC,previous,updates.shipmentPolicy,user.id);updateRequestRecord(id,request);return {request};
    }
    if (updates.shipmentCases!==undefined) {
        if(!shipmentCaseActionEnabled(updates.shipmentCases?.action,shipmentFeatureFlags(useRuntimeConfig(event).public)))throw createError({statusCode:409,statusMessage:'Case reconciliation is currently disabled.'});
        if (['replacement','close-replaced'].includes(updates.shipmentCases?.action) && !isReviewer(user)) throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can create replacements or close originals as replaced.'});
        const request=await updateSubmittedShipmentCases(env.CDPHWIC,previous,updates.shipmentCases,user.id,user.memberType==='agency'?'agency':'reviewer');
        updateRequestRecord(id,request);
        return {request,demo:true};
    }
    if (updates.shipmentIssue !== undefined) {
        if(updates.shipmentIssue?.action==='resolve-received'&&!shipmentFeatureFlags(useRuntimeConfig(event).public).receiptQuantities)throw createError({statusCode:409,statusMessage:'Quantity tracking is currently disabled.'});
        if (updates.shipmentIssue?.action==='respond') {
            if (!isReviewer(user) && user.memberType!=='agency') throw createError({statusCode:403,statusMessage:'Only Local Agency, CDPH/WIC, or Admin can respond to a shipment issue.'});
        } else if (updates.shipmentIssue?.action==='update') {
            // Users with access to this agency may correct an existing issue report.
        } else if (updates.shipmentIssue?.action==='reopen') {
            if (!isReviewer(user)) throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can reopen a shipment issue.'});
        } else if (updates.shipmentIssue?.action==='resolve') {
            if (!isReviewer(user)) throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can resolve a shipment issue.'});
        } else if (user.memberType !== 'agency' && user.role !== 'admin') throw createError({statusCode:403,statusMessage:'Only Local Agency or Admin can report or resolve a shipment issue.'});
        const request=await updateSubmittedShipmentIssue(env.CDPHWIC,previous,updates.shipmentIssue,user.id,user.memberType==='agency'?'agency':'reviewer');
        updateRequestRecord(id,request);
        return {request,demo:true};
    }
    if(updates.confirmShipmentReceipt!==undefined){
        if(user.memberType!=='agency'&&user.role!=='admin')throw createError({statusCode:403});
        if(shipmentFeatureFlags(useRuntimeConfig(event).public).receiptQuantities)throw createError({statusCode:409,statusMessage:'Use quantity receipt confirmation.'});
        const request=await updateSubmittedSimpleShipmentReceipt(env.CDPHWIC,previous,updates.confirmShipmentReceipt,user.id,user.memberType==='agency'?'agency':'reviewer');updateRequestRecord(id,request);return {request};
    }
    if (updates.confirmShipmentReceipts !== undefined) {
        if(!shipmentFeatureFlags(useRuntimeConfig(event).public).receiptQuantities)throw createError({statusCode:409,statusMessage:'Quantity tracking is currently disabled.'});
        if (user.memberType !== 'agency' && user.role !== 'admin') throw createError({statusCode:403,statusMessage:'Only Local Agency or Admin can confirm receipt.'});
        if (!Array.isArray(updates.confirmShipmentReceipts) || updates.confirmShipmentReceipts.some(row=>row?.receivedCases===undefined || typeof row?.expectedReceipt!=='string')) throw createError({statusCode:400,statusMessage:'Enter actual quantities received before confirming receipt.'});
        const request=await updateSubmittedShipmentReceipt(env.CDPHWIC,previous,updates.confirmShipmentReceipts,user.id,user.memberType==='agency'?'agency':'reviewer');
        updateRequestRecord(id,request);
        return {request,demo:true};
    }
    if(updates.formulaOrders!==undefined || updates.specialOrder!==undefined){
        if(!isReviewer(user))throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can change formula order types.'});
        if(updates.revision!==(previous.revision??0))throw createError({statusCode:409,statusMessage:'Request details changed. Reload before changing formula order types.'});
        const current={...previous,...updates};
        if(updates.formulaOrders!==undefined){
            const message=validateFormulaOrders(current,updates.formulaOrders);
            if(message)throw createError({statusCode:400,statusMessage:message});
        } else {
            if(typeof updates.specialOrder!=='boolean')throw createError({statusCode:400,statusMessage:'Select a valid order type.'});
            updates.formulaOrders=formulaOrders(current).map(row=>({...row,specialOrder:updates.specialOrder!}));
        }
        updates.specialOrder=allFormulasSpecialOrder({...current,formulaOrders:updates.formulaOrders});
        if(updates.status===undefined && (previous.status==='opened'||previous.status==='approved'))updates.status='in_progress';
    }
    if(updates.formulaAuthorizations!==undefined){
        if(!isReviewer(user))throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can edit issuance.'});
        if(updates.revision!==(previous.revision??0))throw createError({statusCode:409,statusMessage:'Request changed. Reload before assigning Local Agency surplus.'});
        const errors=validateFormulaAuthorizations(updates.formulaAuthorizations);if(errors.length)throw createError({statusCode:400,statusMessage:errors[0]});
        const specialOrderKeys=new Set(formulaOrders({...previous,...updates}).filter(row=>row.specialOrder).map(shipmentFormulaKey));
        const issuanceSavedAt=new Date().toISOString();
        updates.formulaAuthorizations=updates.formulaAuthorizations.map(row=>({...row,specialOrderSavedAt:specialOrderKeys.has(shipmentFormulaKey(row))?issuanceSavedAt:undefined}));
        updates.status='in_progress';
        updates.specialOrder=previous.formulaOrders?.length || updates.formulaOrders?.length
            ? allFormulasSpecialOrder({...previous,...updates}) : false;
        await syncRequestLocalSurplus(env.CDPHWIC,previous,updates.formulaAuthorizations,user);
    }
    if (!isReviewer(user) && (updates.shipmentDrafts!==undefined || updates.shipments!==undefined || updates.approvedCases!==undefined))
        throw createError({statusCode:403,statusMessage:'Only CDPH/WIC or Admin can edit shipment plans or Approved Cases.'});
    const incomingShipmentPlans=updates.shipmentDrafts??updates.shipments;
    const existingShipmentCount=(previous.shipmentDrafts??previous.shipments??((previous.eta||previous.trackingNumbers?.length)?requestShipments(previous):[])).length;
    if(!previous.formulaAuthorizations?.length&&incomingShipmentPlans&&incomingShipmentPlans.length>existingShipmentCount)throw createError({statusCode:409,statusMessage:'Save the State-Issued Formula Authorization and supply plan before creating shipments.'});
    if ((updates.shipments!==undefined || updates.shipmentDrafts!==undefined) && updates.revision!==(previous.revision ?? 0))
        throw createError({statusCode:409,statusMessage:'Shipment details changed. Reload the request before saving shipments.'});
    const changesForm = Object.entries(submissionFields(updates)).some(
        ([key, value]) => JSON.stringify(key === 'surplusItems' ? value ?? [] : value) !== JSON.stringify(key === 'surplusItems' ? previous.surplusItems ?? [] : previous[key as keyof RequestRecord]),
    );
    if (!isReviewer(user) && changesForm)
        throw createError({
            statusCode: 409,
            statusMessage: 'Use Edit submission to update the complete form before Admin/FPU opens it.',
        });
    const {reviewDecision:_reviewDecision,approvedByName:_approvedByName,denialReason:_denialReason,editMoreInfoMessage:_editMoreInfoMessage,reopenMoreInfo:_reopenMoreInfo,resolveMoreInfo:_resolveMoreInfo,moreInfoReply:_moreInfoReply,moreInfoNote:_moreInfoNote,moreInfoRequests:_moreInfo,authorizationVersions:_authorizationVersions,requestMoreInfo:_requestMoreInfo,recordLocalSurplusIssue:_recordLocalSurplusIssue, confirmShipmentReceipt:_simpleReceipt, reserveTransferIndex:_reserveTransferIndex, deletedShipments:_deletedShipments, deleteShipmentIndex:_deleteShipmentIndex, deleteShipmentId:_deleteShipmentId, prescriptionAttachment, openedAt, revision, shipmentPolicy:_policy, sendEtaShipmentIndex, sendEtaShipmentId, confirmShipmentReceipts: _receiptSelection, shipmentIssue:_shipmentIssue, shipmentCases:_shipmentCases, originalApprovedCases:_originalApproval, ...safe } = updates;
    if (!isReviewer(user) && (safe.receivedStatus==='received' || safe.status==='complete') && !requestShipments(previous).every(row=>shipmentFinished(previous,row)))
        throw createError({statusCode:409,statusMessage:'Select individual shipments to confirm receipt.'});
    if (safe.shipments) safe.shipments=safe.shipments.map(({receivedAt,receivedBy,receiptConfirmed,dispatched,receivedCases,receivedUnits,damagedUnits,dispositions,receiptCountHistory,replacedAt,replacedBy,replacementClosureNote,issue,deletedIssues,distributorPolicy,policyHistory,replacementBasis,replacementIssueId,...shipment})=>shipment);
    // Older clients also save plans through `shipments`; they must not bypass publication.
    if(safe.shipments){safe.shipmentDrafts=safe.shipments;delete safe.shipments;}
    if ((sendEtaShipmentIndex !== undefined || sendEtaShipmentId !== undefined) && !isReviewer(user)) throw createError({statusCode:403,statusMessage:'Only Admin or CDPH/WIC can send shipment ETAs.'});
    if(safe.shipping!==undefined){
        if(!safe.shipping || typeof safe.shipping!=='object')throw createError({statusCode:400,statusMessage:'Complete the Shipping address.'});
        if(updates.revision!==(previous.revision??0))throw createError({statusCode:409,statusMessage:'Request details changed. Reload before saving Shipping.'});
        if(safe.shipping.clinicId)safe.shipping=await resolveShipping(env.CDPHWIC,user,previous.agencyId,safe.shipping,previous.shipping);
        else {safe.shipping=normalizeShipping(safe.shipping);const message=validateShipping(safe.shipping);if(message)throw createError({statusCode:400,statusMessage:message});}
    }
    const request = await updateSubmittedRequest(env.CDPHWIC, previous, safe, !isReviewer(user) && changesForm, sendEtaShipmentIndex, user.id, undefined, shipmentFeatureFlags(useRuntimeConfig(event).public).quantityTracking,sendEtaShipmentId);
    updateRequestRecord(id, request);
    return { request, demo: true };
});
