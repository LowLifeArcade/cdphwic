import type { RequestRecord } from './domain';
export type RequestShipment = NonNullable<RequestRecord['shipments']>[number];
export const blankShipment = (): RequestShipment => ({eta:'',casesShipped:0,carrier:'fedex',trackingNumbers:[]});
export function ensureShipmentIds(rows:RequestShipment[],previous:RequestShipment[]=[]):RequestShipment[] {
    return rows.map((row,index)=>{
        const knownId=row.shipmentId?previous.find(candidate=>candidate.shipmentId===row.shipmentId)?.shipmentId:undefined;
        return {...row,shipmentId:knownId??previous[index]?.shipmentId??row.shipmentId??crypto.randomUUID()};
    });
}
export function matchingShipment(row:RequestShipment,index:number,candidates:RequestShipment[]):RequestShipment|undefined {
    if(!row.shipmentId)return candidates[index];
    return candidates.find(candidate=>candidate.shipmentId===row.shipmentId)??(!candidates[index]?.shipmentId?candidates[index]:undefined);
}
export function resolveShipmentIndex(rows:RequestShipment[],shipmentId?:string,index?:number):number {
    if(shipmentId!==undefined)return rows.findIndex(row=>row.shipmentId===shipmentId);
    return Number.isSafeInteger(index)&&index!>=0&&index!<rows.length?index!:-1;
}
export function hasShipmentDetails(row:Partial<RequestShipment>):boolean {
    return !!(
        row.shipmentFormula || row.shipmentSource || row.sourceAgencyId || row.sourceAgencyName?.trim() ||
        row.sourceLotId || row.transferId || row.distributorId || row.supplier?.trim() || row.eta?.trim() ||
        row.etaSentAt || row.transferEtaSentAt || row.dispatched || row.casesShipped || row.looseUnitsShipped ||
        row.unitsToTransfer || row.transferQuantity || row.trackingNumbers?.some(number=>number.trim()) ||
        row.receivedAt || row.receivedBy || row.receiptConfirmed || row.receivedCases!==undefined ||
        row.receivedUnits!==undefined || row.damagedUnits!==undefined || row.issue || row.deletedIssues?.length ||
        row.replacedAt || row.replacementFor!==undefined
    );
}
export function requestShipments(request: Partial<RequestRecord>): RequestShipment[] {
    if (request.shipments !== undefined) return request.shipments.map(row => ({...row,trackingNumbers:[...row.trackingNumbers]}));
    const carriers = [...new Set(request.trackingNumbers?.map(row => row.carrier) ?? [])];
    if (!carriers.length) carriers.push('fedex');
    return carriers.map((carrier,index) => ({eta:request.eta ?? '',casesShipped:index === 0 ? request.unitsIssued ?? 0 : 0,carrier,trackingNumbers:request.trackingNumbers?.filter(row => row.carrier === carrier).map(row => row.number) ?? []}));
}
export function validateShipments(rows: RequestShipment[], requireComplete = false): string {
    if (!Array.isArray(rows) || !rows.length) return 'Add a Shipment.';
    for (const [index,row] of rows.entries()) {
        const prefix = `Shipment ${index + 1}: `;
        if (row?.supplier!==undefined && (typeof row.supplier!=='string' || row.supplier.length>200)) return prefix+'Enter a valid Supplier (200 characters or fewer).';
        if (row?.unitsPerCase!==undefined && (!Number.isSafeInteger(row.unitsPerCase) || row.unitsPerCase<1)) return prefix+'Enter a positive whole number for Units per Case.';
        if (row?.looseUnitsShipped !== undefined) {
            if (!Number.isSafeInteger(row.looseUnitsShipped) || row.looseUnitsShipped < 0) return prefix + 'Enter a nonnegative whole number for Loose Units Shipped.';
            if (row.looseUnitsShipped > 0 && !row.unitsPerCase) return prefix + 'Enter Units per Case before entering Loose Units Shipped.';
            if (row.looseUnitsShipped > 0 && row.unitsPerCase && row.looseUnitsShipped >= row.unitsPerCase) return prefix + 'Loose Units Shipped must be fewer than Units per Case.';
        }
        if (row?.replacementBasis==='cases' && row.looseUnitsShipped) return prefix+'This distributor requires whole-case replacements.';
        if (!row || !['fedex','dhl','ups','agency','gso'].includes(row.carrier)) return prefix + 'Select a valid Carrier.';
        if (!Number.isInteger(row.casesShipped) || row.casesShipped < 0) return prefix + 'Cases Shipped must be a nonnegative whole number.';
        if (typeof row.eta !== 'string' || (row.eta && (!/^\d{4}-\d{2}-\d{2}$/.test(row.eta) || Number.isNaN(Date.parse(row.eta)) || new Date(row.eta).toISOString().slice(0,10) !== row.eta))) return prefix + 'Enter a valid ETA.';
        if (!Array.isArray(row.trackingNumbers) || row.trackingNumbers.some(number => typeof number !== 'string')) return prefix + 'Enter valid Tracking Numbers.';
        if ((requireComplete || row.etaSentAt) && (!row.eta || !row.trackingNumbers.some(number => number.trim()))) return prefix + 'Enter an ETA and at least one tracking number before marking the request as shipped.';
    }
    return '';
}
export function shipmentUpdates(rows: RequestShipment[]): Partial<RequestRecord> {
    const shipments = rows.map(row => ({...row,...(row.supplier!==undefined?{supplier:row.supplier.trim()}:{}),trackingNumbers:row.trackingNumbers.map(number => number.trim()).filter(Boolean)}));
    return {
        shipments,
        eta:shipments.map(row => row.eta).filter(Boolean).sort()[0] ?? '',
        unitsIssued:shipments.reduce((total,row) => total + row.casesShipped,0),
        trackingNumbers:shipments.flatMap(row => row.trackingNumbers.map(number => ({number,carrier:row.carrier}))),
    };
}
