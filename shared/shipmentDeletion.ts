import type {RequestRecord} from './domain';
import {requestShipments,shipmentUpdates,type RequestShipment} from './requestShipments';
import {shipmentReceived} from './shipmentReceipts';
import {shipmentIssueSummary} from './shipmentIssues';
export function storedShipmentRows(request:RequestRecord):RequestShipment[] {
 return request.shipments ?? (request.eta || request.trackingNumbers?.length || request.unitsIssued ? requestShipments(request) : []);
}
export function canDeleteShipment(request:RequestRecord,target:number|string):boolean {
 const published=storedShipmentRows(request);
 const drafts=request.shipmentDrafts ?? published;
 const publishedIndex=typeof target==='string'?published.findIndex(row=>row.shipmentId===target):target<published.length?target:-1;
 const draftIndex=typeof target==='string'?drafts.findIndex(row=>row.shipmentId===target):target;
 const row=publishedIndex>=0?published[publishedIndex]:drafts[draftIndex];
 if((typeof target==='number'&&(!Number.isSafeInteger(target)||target<0))||!row)return false;
 if(row.transferId && row.transferStatus!=='reserved')return false;
 return !(publishedIndex>=0 && shipmentReceived(request,row)) && !row.receiptConfirmed && !row.receivedAt && row.receivedBy===undefined && row.receivedCases===undefined && row.receivedUnits===undefined && row.damagedUnits===undefined && !row.receiptCountHistory?.length && !row.dispositions?.length && !row.issue && !row.deletedIssues?.length && !row.replacedAt && !published.some(other=>other.replacementFor===publishedIndex);
}
export function applyShipmentDeletion(request:RequestRecord,target:number|string,actorId:number,now=new Date().toISOString()):Partial<RequestRecord> {
 if(!canDeleteShipment(request,target))throw Object.assign(new Error('Only shipments without receipt or issue history can be deleted.'),{statusCode:409,statusMessage:'Only shipments without receipt or issue history can be deleted.'});
 const published=storedShipmentRows(request);
 const drafts=request.shipmentDrafts ?? published;
 const publishedIndex=typeof target==='string'?published.findIndex(item=>item.shipmentId===target):target<published.length?target:-1;
 const draftIndex=typeof target==='string'?drafts.findIndex(item=>item.shipmentId===target):target;
 const row=(publishedIndex>=0?published[publishedIndex]:drafts[draftIndex])!;
 const deletingPublished=publishedIndex>=0;
 const remove=(rows:RequestShipment[],removeIndex:number)=>rows.filter((_,i)=>i!==removeIndex).map(row=>({...row,...(deletingPublished && row.replacementFor!==undefined && row.replacementFor>publishedIndex?{replacementFor:row.replacementFor-1}:{})}));
 const updates:Partial<RequestRecord>={shipmentDrafts:remove(drafts,draftIndex),deletedShipments:[...(request.deletedShipments??[]),{shipment:row,...(deletingPublished&&drafts[draftIndex]?{draft:drafts[draftIndex]}:{}),deletedAt:now,deletedBy:actorId}]};
 if(deletingPublished){
  const rows=remove(published,publishedIndex);
  Object.assign(updates,shipmentUpdates(rows));
  if(['shipped','in_progress','complete','damaged','missing','needs_info'].includes(request.status))Object.assign(updates,rows.length?shipmentIssueSummary(request,rows):{status:'in_progress',receivedStatus:undefined});
 }
 return updates;
}
