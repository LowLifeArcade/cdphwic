import type {RequestRecord} from './domain';
import {hasShipmentDetails,requestShipments,type RequestShipment} from './requestShipments';
import {shipmentReceived} from './shipmentReceipts';
import {isMcKessonDistributorName} from './distributors';
import {resolveShipmentFormula,shipmentFormulaKey} from './shipmentFormulas';
import {validUnitSize} from './shipmentQuantities';
export function shipmentPlan(row:RequestShipment) {
 return {shipmentId:row.shipmentId,shipmentFormula:row.shipmentFormula,fulfillmentType:row.fulfillmentType,unitsToTransfer:row.unitsToTransfer,shipmentSource:row.shipmentSource,sourceAgencyId:row.sourceAgencyId,sourceLotId:row.sourceLotId,eta:row.eta,casesShipped:row.casesShipped,carrier:row.carrier,trackingNumbers:row.trackingNumbers,unitsPerCase:row.unitsPerCase,distributorId:row.distributorId,supplier:row.supplier,looseUnitsShipped:row.looseUnitsShipped};
}
export function publishedShipmentIndex(published:RequestShipment[],draft:RequestShipment,draftIndex:number) {
 if(draft.shipmentId)return published.findIndex(row=>row.shipmentId===draft.shipmentId);
 return draftIndex>=0&&draftIndex<published.length?draftIndex:-1;
}
export function publishedShipmentForDraft(published:RequestShipment[],draft:RequestShipment,draftIndex:number) {
 const index=publishedShipmentIndex(published,draft,draftIndex);
 return index>=0?published[index]:undefined;
}
export function shipmentHasUnsentChanges(row:RequestShipment,published?:RequestShipment) {
 return !published?.etaSentAt || JSON.stringify(shipmentPlan(row))!==JSON.stringify(shipmentPlan(published));
}
export function staffShipmentRows(request:RequestRecord):RequestShipment[] {
 const published=requestShipments(request);
 const rows=request.shipmentDrafts?[...request.shipmentDrafts,...published.slice(request.shipmentDrafts.length)]:published;
 return rows.map((row,index)=>{
  const old=publishedShipmentForDraft(published,row,index);
  if(old && (shipmentReceived(request,old)||old.receivedCases!==undefined||old.issue||old.deletedIssues?.length))return {...old,trackingNumbers:[...old.trackingNumbers]};
  return {...old,...shipmentPlan(row),etaSentAt:old?.etaSentAt,trackingNumbers:[...row.trackingNumbers]};
 });
}
export function removeShipmentDraftRow(rows:RequestShipment[],index:number,shipmentId?:string):RequestShipment[] {
 const targetIndex=shipmentId===undefined?index:rows.findIndex(row=>row.shipmentId===shipmentId);
 return targetIndex<0?rows:[...rows.slice(0,targetIndex),...rows.slice(targetIndex+1)];
}
export function withoutShipmentDrafts<T extends Partial<RequestRecord>>(request:T):T {
 const {shipmentDrafts,deletedShipments,pendingSpecialOrders:_pendingSpecialOrders,anticipatedShipmentCount:_anticipatedShipmentCount,...publicRequest}=request;
 const anticipatedShipmentCount=(shipmentDrafts??[]).filter(hasShipmentDetails).length;
 const pendingSpecialOrders=new Map<string,{formulaKey:string;units:number;cases:number;looseUnits:number;unitsPerCase:number}>();
 for(const [index,row] of (shipmentDrafts??[]).entries()){
  if(row.shipmentSource==='agency'||isMcKessonDistributorName(row.supplier)||row.replacementFor!==undefined)continue;
  const published=request.shipments?publishedShipmentForDraft(request.shipments,row,index):undefined;
  if(published?.etaSentAt)continue;
  const formulaKey=shipmentFormulaKey(resolveShipmentFormula(request,row));
  if(!formulaKey)continue;
  const unitsPerCase=row.unitsPerCase??request.formulaAuthorizations?.find(authorization=>shipmentFormulaKey(authorization)===formulaKey)?.unitsPerCase;
  if(row.casesShipped>0&&!validUnitSize(unitsPerCase))continue;
  const cases=row.casesShipped,looseUnits=row.looseUnitsShipped??0,units=cases*(unitsPerCase??0)+looseUnits;
  const current=pendingSpecialOrders.get(formulaKey);
  pendingSpecialOrders.set(formulaKey,{formulaKey,units:(current?.units??0)+units,cases:(current?.cases??0)+cases,looseUnits:(current?.looseUnits??0)+looseUnits,unitsPerCase:unitsPerCase??0});
 }
 return {...publicRequest,...(anticipatedShipmentCount?{anticipatedShipmentCount}:{}),...(pendingSpecialOrders.size?{pendingSpecialOrders:[...pendingSpecialOrders.values()]}:{})} as T;
}
