import type {RequestRecord} from './domain';
import {requestShipments,resolveShipmentCommandIndex,shipmentUpdates,type RequestShipment} from './requestShipments';
import {shipmentReceived} from './shipmentReceipts';
import {shipmentIssueSummary} from './shipmentIssues';
export function storedShipmentRows(request:RequestRecord):RequestShipment[] {
 return request.shipments ?? (request.eta || request.trackingNumbers?.length || request.unitsIssued ? requestShipments(request) : []);
}
export function canDeleteShipment(request:RequestRecord,index:number,shipmentId?:string):boolean {
 const published=storedShipmentRows(request);
 const drafts=request.shipmentDrafts??published;
 const draftIndex=resolveShipmentCommandIndex(drafts,{shipmentId,index});
 const publishedIndex=shipmentId!==undefined?published.findIndex(row=>row.shipmentId===shipmentId):index<published.length?index:-1;
 const row=drafts[draftIndex]??published[publishedIndex];
 if(draftIndex<0||!row)return false;
 if(row.transferId && row.transferStatus!=='reserved')return false;
 const publishedRow=publishedIndex>=0?published[publishedIndex]:undefined;
 return !(publishedRow && shipmentReceived(request,publishedRow)) && !row.receiptConfirmed && !row.receivedAt && row.receivedBy===undefined && row.receivedCases===undefined && row.receivedUnits===undefined && row.damagedUnits===undefined && !row.receiptCountHistory?.length && !row.dispositions?.length && !row.issue && !row.deletedIssues?.length && !publishedRow?.receiptConfirmed && !publishedRow?.receivedAt && publishedRow?.receivedBy===undefined && publishedRow?.receivedCases===undefined && publishedRow?.receivedUnits===undefined && publishedRow?.damagedUnits===undefined && !publishedRow?.receiptCountHistory?.length && !publishedRow?.dispositions?.length && !publishedRow?.issue && !publishedRow?.deletedIssues?.length && !row.replacedAt && !published.some(other=>other.replacementFor===publishedIndex);
}
export function applyShipmentDeletion(request:RequestRecord,index:number,actorId:number,now=new Date().toISOString(),shipmentId?:string):Partial<RequestRecord> {
 if(!canDeleteShipment(request,index,shipmentId))throw Object.assign(new Error('Only shipments without receipt or issue history can be deleted.'),{statusCode:409,statusMessage:'Only shipments without receipt or issue history can be deleted.'});
 const published=storedShipmentRows(request);
 const drafts=request.shipmentDrafts ?? published;
 const draftIndex=resolveShipmentCommandIndex(drafts,{shipmentId,index});
 const publishedIndex=shipmentId!==undefined?published.findIndex(row=>row.shipmentId===shipmentId):index<published.length?index:-1;
 const row=publishedIndex>=0?published[publishedIndex]!:drafts[draftIndex]!;
 const deletingPublished=publishedIndex>=0;
 const nextDrafts=drafts.filter((_,i)=>i!==draftIndex).map(row=>({...row,...(deletingPublished&&row.replacementFor!==undefined&&row.replacementFor>publishedIndex?{replacementFor:row.replacementFor-1}:{})}));
 const updates:Partial<RequestRecord>={shipmentDrafts:nextDrafts,deletedShipments:[...(request.deletedShipments??[]),{shipment:row,...(deletingPublished&&drafts[draftIndex]?{draft:drafts[draftIndex]}:{}),deletedAt:now,deletedBy:actorId}]};
 if(deletingPublished){
  const rows=published.filter((_,i)=>i!==publishedIndex).map(row=>({...row,...(row.replacementFor!==undefined&&row.replacementFor>publishedIndex?{replacementFor:row.replacementFor-1}:{})}));
  Object.assign(updates,shipmentUpdates(rows));
  if(['shipped','in_progress','complete','damaged','missing','needs_info'].includes(request.status))Object.assign(updates,rows.length?shipmentIssueSummary(request,rows):{status:'in_progress',receivedStatus:undefined});
 }
 return updates;
}
