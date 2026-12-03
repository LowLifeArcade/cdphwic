import {it,expect} from 'vitest';
import {surplusDb} from './helpers/surplusDb';
import {ensureSurplusLot,executeSurplusCommand,listSurplus} from '../server/utils/surplusStore';
import {getDemoUser} from '../server/utils/session';
import {ensureSubmittedRequest,updateSubmittedShipmentReceipt} from '../server/utils/submittedRequests';
import {authorizeRequestTransfer,shipRequestTransfer,saveRequestTransferEta,confirmRequestTransferStock,recordTransferAvailabilityResponse} from '../server/utils/requestTransfers';
import {shipmentReceiptKey} from '../shared/shipmentReceipts';
import {receiptQuantityKey} from '../shared/shipmentQuantities';
import {syncRequestLocalSurplus} from '../server/utils/requestLocalSurplus';

it('notifies the source immediately on reservation, before any shipping details exist',async()=>{
 const {listSurplusNotices}=await import('../server/utils/surplusNotices');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 const source={...getDemoUser('agency'),agencyId:11};
 const notice=(await listSurplusNotices(f.db,source)).find(n=>n.id===`transfer-stock:${id}`);
 expect(notice).toMatchObject({kind:'transfer-stock',transfer_id:id,quantity:12,is_read:0});
 for(const user of [f.admin,getDemoUser('internal'),getDemoUser('agency'),{...source,agencyId:12}])expect((await listSurplusNotices(f.db,user)).some(n=>n.id===`transfer-stock:${id}`)).toBe(false);
});
it('sends a shortage response to reviewers without confirming stock or exposing the message to the receiving agency', async () => {
 const {listSurplusNotices}=await import('../server/utils/surplusNotices');
 const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);
 const id=reserved.shipments![0]!.transferId!;
 const recipient=getDemoUser('agency');
 const sender={...recipient,agencyId:11};
 await expect(recordTransferAvailabilityResponse(f.db,id,recipient,'Other agency')).rejects.toThrow();
 await recordTransferAvailabilityResponse(f.db,id,sender,'Only 8 units are available.');
 expect((await listSurplus(f.db,sender)).transfers.find(t=>t.id===id)).toMatchObject({availability_response:'Only 8 units are available.',stock_confirmed_at:null});
 expect((await listSurplus(f.db,recipient)).transfers.find(t=>t.id===id)?.availability_response).toBeUndefined();
 expect(await listSurplusNotices(f.db,getDemoUser('internal'))).toContainEqual(expect.objectContaining({kind:'transfer-availability',transfer_id:id,notes:'Only 8 units are available.',is_read:0}));
});
it('allows assigning the exact catalog variant when the submitted request omitted its flavor',async()=>{
 const {db,sqlite}=surplusDb();const admin=getDemoUser('admin');
 const lot=await ensureSurplusLot(db,10,{formulaName:'Kate Farms Pediatric Std 1.2',form:'ready-to-feed',flavor:'Vanilla',expirationDate:'2027-12-23'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:crypto.randomUUID(),lotId:lot.id,quantity:24,expectedVersion:0,reason:'Verified count',confirmerName:'Example'});
 sqlite.prepare("UPDATE products SET name=?,form='ready-to-feed',flavor='Vanilla',active=1 WHERE product_code=?").run('Kate Farms Pediatric Std 1.2','851823006997');
 if(!sqlite.prepare('SELECT 1 FROM products WHERE product_code=?').get('851823006997'))sqlite.prepare("INSERT INTO products(product_id,product_code,name,form,category,active,flavor) VALUES('test','851823006997','Kate Farms Pediatric Std 1.2','ready-to-feed','standard',1,'Vanilla')").run();
 const request={...await ensureSubmittedRequest(db,{id:1000003,submissionId:'request-1000003',agencyId:10,agencyMemberId:100,participantName:'Participant',productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed',status:'in_progress'}),requestedFormulas:[{productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed' as const,ouncesPrescribed:0,flavor:''}]};
 const authorization={productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed' as const,productCode:'851823006997',benefitIssuances:[{month:'2026-11',quantity:12}],localSurplusAllocations:[{lotId:lot.id,units:8}]};
 await expect(syncRequestLocalSurplus(db,request,[authorization],admin)).resolves.toBeUndefined();
 expect(sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(lot.id)).toMatchObject({reserved:8,on_hand:24});
 await expect(syncRequestLocalSurplus(db,request,[{...authorization,productCode:'not-this-product'}],admin)).rejects.toMatchObject({statusCode:400});
 const wrongFlavor=await ensureSurplusLot(db,10,{formulaName:'Kate Farms Pediatric Std 1.2',form:'ready-to-feed',flavor:'Chocolate',expirationDate:'2027-12-23'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:crypto.randomUUID(),lotId:wrongFlavor.id,quantity:6,expectedVersion:0,reason:'Verified count',confirmerName:'Example'});
 await expect(syncRequestLocalSurplus(db,request,[{...authorization,localSurplusAllocations:[{lotId:wrongFlavor.id,units:4}]}],admin)).rejects.toMatchObject({statusCode:400});
});
it('accepts blank surplus flavor for a catalog product marked Unflavored when saving issuance',async()=>{
 const {db}=surplusDb();const admin=getDemoUser('admin');
 const lot=await ensureSurplusLot(db,10,{formulaName:'Nutramigen',form:'ready-to-feed',flavor:'',expirationDate:'2027-12-30'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:'unflavored-surplus-count',lotId:lot.id,quantity:10,expectedVersion:0,reason:'Verified count'});
 const request=await ensureSubmittedRequest(db,{id:1000099,submissionId:'unflavored-surplus-request',agencyId:10,agencyMemberId:100,participantName:'Participant',productName:'Nutramigen',productForm:'ready-to-feed',status:'in_progress',requestedFormulas:[{productName:'Nutramigen',productForm:'ready-to-feed',ouncesPrescribed:0}]});
 const authorization={productName:'Nutramigen',productForm:'ready-to-feed' as const,productCode:'898202',benefitIssuances:[{month:'2026-12',quantity:6}],localSurplusAllocations:[{lotId:lot.id,units:4}]};
 await expect(syncRequestLocalSurplus(db,request,[authorization],admin)).resolves.toBeUndefined();
});
it('validates On Hand against the explicitly selected catalog flavor when it differs from the request flavor',async()=>{
 const {db,sqlite}=surplusDb();const admin=getDemoUser('admin');
 const lot=await ensureSurplusLot(db,10,{formulaName:'Boost Kid Essentials 1.0',form:'ready-to-feed',flavor:'Vanilla',expirationDate:'2027-12-30'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:'selected-vanilla-stock',lotId:lot.id,quantity:12,expectedVersion:0,reason:'Verified count'});
 sqlite.prepare("UPDATE products SET name=?,form='ready-to-feed',flavor='Vanilla',active=1 WHERE product_code=?").run('Boost Kid Essentials 1.0','boost-vanilla');
 if(!sqlite.prepare('SELECT 1 FROM products WHERE product_code=?').get('boost-vanilla'))sqlite.prepare("INSERT INTO products(product_id,product_code,name,form,category,active,flavor) VALUES('boost','boost-vanilla','Boost Kid Essentials 1.0','ready-to-feed','standard',1,'Vanilla')").run();
 const request=await ensureSubmittedRequest(db,{id:1000013,submissionId:'selected-vanilla-on-hand',agencyId:10,agencyMemberId:100,participantName:'Participant',productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed',requestedFormulas:[{productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed',flavor:'Chocolate',ouncesPrescribed:8}],status:'in_progress'});
 const authorization={productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed' as const,flavor:'Vanilla',productCode:'boost-vanilla',benefitIssuances:[{month:'2026-12',quantity:6}],localSurplusAllocations:[{lotId:lot.id,units:4}]};
 await expect(syncRequestLocalSurplus(db,request,[authorization],admin)).resolves.toBeUndefined();
 expect(sqlite.prepare('SELECT reserved FROM surplus_lots WHERE id=?').get(lot.id)).toMatchObject({reserved:4});
});
it('reserves other-agency stock using the selected catalog variant for a request alias',async()=>{
 const {db,sqlite}=surplusDb();const admin=getDemoUser('admin');
 const lot=await ensureSurplusLot(db,11,{formulaName:'Kate Farms Pediatric Std 1.2',form:'ready-to-feed',flavor:'Vanilla',expirationDate:'2027-12-23'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:crypto.randomUUID(),lotId:lot.id,quantity:24,expectedVersion:0,reason:'Verified count',confirmerName:'Example'});
 const request=await ensureSubmittedRequest(db,{id:1000005,submissionId:'request-1000005',agencyId:10,agencyMemberId:100,participantName:'Participant',productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed',requestedFormulas:[{productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed',ouncesPrescribed:0}],formulaAuthorizations:[{productName:'Kate Farms Pediatric Std 1.2 Cal',formulaName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed',flavor:'Vanilla',benefitIssuances:[{month:'2026-11',quantity:12}]}],status:'in_progress'});
 const {shipmentFormulaOptions}=await import('../shared/shipmentFormulas');
 const row={shipmentSource:'agency' as const,sourceAgencyId:11,sourceLotId:lot.id,shipmentFormula:shipmentFormulaOptions(request)[0],unitsPerCase:6,casesShipped:1,looseUnitsShipped:0,unitsToTransfer:6,eta:'',carrier:'gso' as const,trackingNumbers:[]};
 const saved=await authorizeRequestTransfer(db,request,[row],0,admin);
 expect(saved.shipments?.[0]).toMatchObject({transferId:expect.any(String),transferQuantity:6});
 expect(sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(lot.id)).toMatchObject({reserved:6,on_hand:24});
});
it('reserves Other Agency Transfer stock using the uniquely selected authorization flavor',async()=>{
 const {db,sqlite}=surplusDb();const admin=getDemoUser('admin');
 const lot=await ensureSurplusLot(db,11,{formulaName:'Boost Kid Essentials 1.0',form:'ready-to-feed',flavor:'Vanilla',expirationDate:'2027-12-23'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:'selected-vanilla-transfer-stock',lotId:lot.id,quantity:24,expectedVersion:0,reason:'Verified count'});
 sqlite.prepare("UPDATE products SET name=?,form='ready-to-feed',flavor='Vanilla',active=1 WHERE product_code=?").run('Boost Kid Essentials 1.0','boost-transfer-vanilla');
 if(!sqlite.prepare('SELECT 1 FROM products WHERE product_code=?').get('boost-transfer-vanilla'))sqlite.prepare("INSERT INTO products(product_id,product_code,name,form,category,active,flavor) VALUES('boost-transfer','boost-transfer-vanilla','Boost Kid Essentials 1.0','ready-to-feed','standard',1,'Vanilla')").run();
 const request=await ensureSubmittedRequest(db,{id:1000014,submissionId:'selected-vanilla-transfer',agencyId:10,agencyMemberId:100,participantName:'Participant',productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed',requestedFormulas:[{productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed',flavor:'Chocolate',ouncesPrescribed:8}],formulaAuthorizations:[{productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed',flavor:'Vanilla',productCode:'boost-transfer-vanilla',benefitIssuances:[{month:'2026-12',quantity:12}]}],status:'in_progress'});
 const {shipmentFormulaOptions}=await import('../shared/shipmentFormulas');
 const row={shipmentSource:'agency' as const,sourceAgencyId:11,sourceLotId:lot.id,shipmentFormula:shipmentFormulaOptions(request)[0],unitsPerCase:6,casesShipped:1,looseUnitsShipped:0,unitsToTransfer:6,eta:'',carrier:'gso' as const,trackingNumbers:[]};
 const saved=await authorizeRequestTransfer(db,request,[row],0,admin);
 expect(saved.shipments?.[0]).toMatchObject({transferId:expect.any(String),transferQuantity:6,shipmentFormula:{flavor:'Vanilla'}});
 expect(sqlite.prepare('SELECT reserved FROM surplus_lots WHERE id=?').get(lot.id)).toMatchObject({reserved:6});
});
it('assigns a local surplus lot named for the selected catalog product when the request has an alias',async()=>{
 const {db,sqlite}=surplusDb();const admin=getDemoUser('admin');
 const lot=await ensureSurplusLot(db,10,{formulaName:'Kate Farms Pediatric Std 1.2',form:'ready-to-feed',flavor:'Vanilla',expirationDate:'2027-12-23'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:crypto.randomUUID(),lotId:lot.id,quantity:24,expectedVersion:0,reason:'Verified count',confirmerName:'Example'});
 sqlite.prepare("UPDATE products SET name=?,form='ready-to-feed',flavor='Vanilla',active=1,formula_description=? WHERE product_code=?").run('Kate Farms Pediatric Std 1.2','Kate Farms Pediatric Standard 1.2 Cal, 8.45 fl oz RTF, Vanilla','851823006997');
 if(!sqlite.prepare('SELECT 1 FROM products WHERE product_code=?').get('851823006997'))sqlite.prepare("INSERT INTO products(product_id,product_code,name,form,category,active,flavor,formula_description) VALUES('test','851823006997','Kate Farms Pediatric Std 1.2','ready-to-feed','standard',1,'Vanilla','Kate Farms Pediatric Standard 1.2 Cal, 8.45 fl oz RTF, Vanilla')").run();
 const request={...await ensureSubmittedRequest(db,{id:1000004,submissionId:'request-1000004',agencyId:10,agencyMemberId:100,participantName:'Participant',productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed',status:'in_progress'}),requestedFormulas:[{productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed' as const,ouncesPrescribed:0,flavor:'Vanilla'}]};
 const authorization={productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed' as const,productCode:'851823006997',benefitIssuances:[{month:'2026-11',quantity:12}],localSurplusAllocations:[{lotId:lot.id,units:8}]};
 await expect(syncRequestLocalSurplus(db,request,[authorization],admin)).resolves.toBeUndefined();
 expect(sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(lot.id)).toMatchObject({reserved:8,on_hand:24});
});
it('records physical stock confirmation only from the sending agency without deducting inventory',async()=>{
 const {confirmRequestTransferStock}=await import('../server/utils/requestTransfers');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 await expect(confirmRequestTransferStock(f.db,id,f.admin)).rejects.toMatchObject({statusCode:403});
 await expect(confirmRequestTransferStock(f.db,id,getDemoUser('agency'))).rejects.toMatchObject({statusCode:404});
 const sender={...getDemoUser('agency'),agencyId:11};
 await expect(confirmRequestTransferStock(f.db,id,sender,0)).rejects.toMatchObject({statusCode:400});
 const result=await confirmRequestTransferStock(f.db,id,sender,1);
 expect(result.transfer.stock_confirmed_at).toBeTruthy();expect(result.request.shipments![0]!.transferStockConfirmedAt).toBeTruthy();
 expect(result.request.authorizationVersions).toBeUndefined();
 const repeated=await confirmRequestTransferStock(f.db,id,sender,1);expect(repeated.transfer.stock_confirmed_at).toBe(result.transfer.stock_confirmed_at);
 expect(f.sqlite.prepare('SELECT on_hand,reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({on_hand:48,reserved:12});
 const {listSurplusNotices}=await import('../server/utils/surplusNotices');
 expect((await listSurplusNotices(f.db,sender)).some(n=>n.kind==='transfer-stock')).toBe(false);
 expect((await listSurplusNotices(f.db,f.admin)).filter(n=>n.kind==='transfer-confirmed')).toMatchObject([{participant_name:'Private participant'}]);
});
it('records the number of shipping labels requested by the sending agency',async()=>{
 const f=await fixture();const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 const sender={...getDemoUser('agency'),agencyId:11};
 const result=await confirmRequestTransferStock(f.db,id,sender,4);
 expect(result.transfer.requested_label_count).toBe(4);
 expect(result.request.shipments![0]!.transferLabelCount).toBe(4);
});
it('gives shipping readiness a new unread notice after the stock notice is read',async()=>{
 const {listSurplusNotices}=await import('../server/utils/surplusNotices');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 const sender={...getDemoUser('agency'),agencyId:11};
 await f.db.prepare('INSERT INTO surplus_notice_reads(notice_id,user_id) VALUES(?,?)').bind(`transfer-stock:${id}`,sender.id).run();
 const confirmed=await prepareTransfer(f.db,id,sender);
 expect((await listSurplusNotices(f.db,sender)).filter(n=>n.kind==='transfer-ready')).toHaveLength(0);
 await expect(shipRequestTransfer(f.db,id,sender)).rejects.toThrow();
 await saveRequestTransferEta(f.db,id,f.admin,{eta:'2026-11-10',carrier:'gso',trackingNumbers:['READY']},confirmed.revision!);
 expect((await listSurplusNotices(f.db,sender)).find(n=>n.id===`transfer-ready:${id}`)).toMatchObject({is_read:0});
 expect((await listSurplusNotices(f.db,f.admin)).filter(n=>n.kind==='transfer-confirmed')).toHaveLength(0);
 await f.db.prepare('DELETE FROM transfer_shipping_labels WHERE transfer_id=?').bind(id).run();
 await expect(shipRequestTransfer(f.db,id,sender)).rejects.toThrow('label');
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:12,on_hand:48});
});
it('requires confirmed stock and labels before CDPH/WIC publishes transfer shipping',async()=>{
 const {confirmRequestTransferStock}=await import('../server/utils/requestTransfers');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 const input={eta:'2026-11-10',carrier:'gso' as const,trackingNumbers:['READY']};
 await expect(saveRequestTransferEta(f.db,id,f.admin,input,reserved.revision!)).rejects.toThrow('confirm');
 const result=await confirmRequestTransferStock(f.db,id,{...getDemoUser('agency'),agencyId:11},1);
 await expect(saveRequestTransferEta(f.db,id,f.admin,input,result.request.revision!)).rejects.toThrow('label');
});
it('rejects stock confirmation for expired or cancelled transfers',async()=>{
 const {confirmRequestTransferStock}=await import('../server/utils/requestTransfers');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 f.sqlite.prepare("UPDATE surplus_lots SET expiration_date='2000-01-01' WHERE id=?").run(f.lot.id);
 await expect(confirmRequestTransferStock(f.db,id,{...getDemoUser('agency'),agencyId:11},1)).rejects.toMatchObject({statusCode:409});
 f.sqlite.prepare("UPDATE surplus_lots SET expiration_date='2027-06-01' WHERE id=?").run(f.lot.id);
 const {deleteSubmittedShipment}=await import('../server/utils/submittedRequests');await deleteSubmittedShipment(f.db,reserved,0,f.admin.id);
 await expect(confirmRequestTransferStock(f.db,id,{...getDemoUser('agency'),agencyId:11},1)).rejects.toMatchObject({statusCode:409});
});
async function fixture(){
 const {db,sqlite}=surplusDb();const admin=getDemoUser('admin');
 const lot=await ensureSurplusLot(db,11,{formulaName:'Nutramigen LGG',form:'powder',flavor:'',expirationDate:'2027-06-01'});
 await executeSurplusCommand(db,admin,{kind:'reconcile',operationId:crypto.randomUUID(),lotId:lot.id,quantity:48,expectedVersion:0,reason:'Verified count',confirmerName:'Example'});
 const request=await ensureSubmittedRequest(db,{id:9988,submissionId:'transfer-test',agencyId:10,agencyMemberId:100,participantName:'Private participant',productName:'Nutramigen LGG',productForm:'powder',status:'in_progress'});
 const row={shipmentSource:'agency' as const,sourceAgencyId:11,sourceLotId:lot.id,unitsPerCase:6,casesShipped:2,eta:'',carrier:'ups' as const,trackingNumbers:[]};
 return {db,sqlite,admin,lot,request,row};
}
async function prepareTransfer(db:D1Database,id:string,sender:ReturnType<typeof getDemoUser>){
 const confirmed=await confirmRequestTransferStock(db,id,sender,1);
 const {storeTransferLabel}=await import('../server/utils/transferShippingLabels');
 const bucket={put:async()=>({}),delete:async()=>{}} as unknown as R2Bucket;
 if(!await db.prepare('SELECT id FROM transfer_shipping_labels WHERE transfer_id=?').bind(id).first())await storeTransferLabel(db,bucket,'test',getDemoUser('admin'),id,{filename:'label.pdf',type:'application/pdf',data:new TextEncoder().encode('%PDF-1.7 synthetic')});
 return confirmed.request;
}
async function dispatchTransfer(db:D1Database,id:string,sender:ReturnType<typeof getDemoUser>,input:{eta:string;carrier:any;trackingNumbers:string[]}){
 await prepareTransfer(db,id,sender);
 const stored=await db.prepare("SELECT request_json FROM surplus_submissions WHERE json_extract(request_json,'$.id')=9988").first<string>('request_json');
 await saveRequestTransferEta(db,id,getDemoUser('admin'),input,JSON.parse(stored!).revision??0);
 return shipRequestTransfer(db,id,sender);
}
it('reserves, ships and confirms against one request without creating destination surplus',async()=>{
 const f=await fixture();const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:12,on_hand:48});
 const id=reserved.shipments![0]!.transferId!;
 const sender={...getDemoUser('agency'),agencyId:11};
 const shipped=await dispatchTransfer(f.db,id,sender,{eta:'2026-11-10',carrier:'ups',trackingNumbers:['TRANSFER-A']});
 expect(shipped.request.shipments![0]!.etaSentAt).toBeTruthy();
 expect(shipped.request.authorizationVersions).toHaveLength(1);
 const requestNotices=await (await import('../server/utils/requestNotices')).requestNotices(f.db,{...getDemoUser('agency'),agencyId:10});
 expect(requestNotices.find(notice=>notice.kind==='request-eta')).toMatchObject({participant_name:'Private participant'});
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0,on_hand:36});
 const row=shipped.request.shipments![0]!;
 const received=await updateSubmittedShipmentReceipt(f.db,shipped.request,[{index:0,key:shipmentReceiptKey(row),expectedReceipt:receiptQuantityKey(row),receivedCases:1,expectedIssue:'null',issueNotes:'One case missing'}],100);
 expect(f.sqlite.prepare('SELECT received_units,status FROM surplus_transfers WHERE id=?').get(id)).toMatchObject({received_units:6,status:'shipped'});
 expect(f.sqlite.prepare('SELECT count(*) AS n FROM surplus_lots WHERE agency_id=10').get()).toMatchObject({n:0});
 const corrected=received.shipments![0]!;
 await updateSubmittedShipmentReceipt(f.db,received,[{index:0,key:shipmentReceiptKey(corrected),expectedReceipt:receiptQuantityKey(corrected),receivedCases:2}],100);
 expect(f.sqlite.prepare('SELECT received_units,status FROM surplus_transfers WHERE id=?').get(id)).toMatchObject({received_units:12,status:'received'});
 await expect(dispatchTransfer(f.db,id,sender,{eta:'2026-11-10',carrier:'ups',trackingNumbers:['TRANSFER-A']})).rejects.toThrow();
});
it('rejects source, variant, expiry and permission mismatches without reserving stock',async()=>{
 const f=await fixture();
 await expect(authorizeRequestTransfer(f.db,f.request,[f.row],0,getDemoUser('agency'))).rejects.toMatchObject({statusCode:403});
 await expect(authorizeRequestTransfer(f.db,f.request,[{...f.row,sourceAgencyId:10}],0,f.admin)).rejects.toThrow();
 await expect(authorizeRequestTransfer(f.db,{...f.request,productName:'Different formula'},[f.row],0,f.admin)).rejects.toThrow();
 expect(f.sqlite.prepare('SELECT reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0});
});
it('rolls inventory back when the request revision changed',async()=>{
 const f=await fixture();
 f.sqlite.prepare("UPDATE surplus_submissions SET request_json=json_set(request_json,'$.revision',99) WHERE id=?").run(f.request.submissionId!);
 await expect(authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin)).rejects.toThrow();
 expect(f.sqlite.prepare('SELECT reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0});
 expect(f.sqlite.prepare('SELECT count(*) AS n FROM surplus_transfers').get()).toMatchObject({n:0});
});
it('releases only an unshipped reservation when the linked shipment is deleted',async()=>{
 const {deleteSubmittedShipment}=await import('../server/utils/submittedRequests');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 await deleteSubmittedShipment(f.db,reserved,0,f.admin.id);
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0,on_hand:48});
 expect(f.sqlite.prepare('SELECT status FROM surplus_transfers WHERE id=?').get(id)).toMatchObject({status:'cancelled'});
});
it('protects authorized quantities, source permissions, and legacy command paths',async()=>{
 const {updateSubmittedRequest,deleteSubmittedShipment}=await import('../server/utils/submittedRequests');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 await expect(updateSubmittedRequest(f.db,reserved,{shipmentDrafts:[{...reserved.shipments![0]!,casesShipped:1}]})).rejects.toThrow();
 await expect(shipRequestTransfer(f.db,id,{...getDemoUser('agency'),agencyId:12})).rejects.toMatchObject({statusCode:404});
 await expect(executeSurplusCommand(f.db,f.admin,{kind:'ship',operationId:crypto.randomUUID(),lotId:f.lot.id,transferId:id})).rejects.toThrow();
 const shipped=await dispatchTransfer(f.db,id,{...getDemoUser('agency'),agencyId:11},{eta:'2026-11-10',carrier:'agency',trackingNumbers:['Local delivery']});
 await expect(deleteSubmittedShipment(f.db,shipped.request,0,f.admin.id)).rejects.toThrow();
});
it('rejects expired or over-allocated lots and handles competing reservations atomically',async()=>{
 const f=await fixture();
 await expect(authorizeRequestTransfer(f.db,f.request,[{...f.row,casesShipped:9}],0,f.admin)).rejects.toThrow();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[{...f.row,casesShipped:6}],0,f.admin);
 const other=await ensureSubmittedRequest(f.db,{...f.request,id:9989,submissionId:'other-transfer'});
 await expect(authorizeRequestTransfer(f.db,other,[{...f.row,casesShipped:3}],0,f.admin)).rejects.toThrow();
 expect(f.sqlite.prepare('SELECT reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:36});
 f.sqlite.prepare("UPDATE surplus_lots SET expiration_date='2000-01-01' WHERE id=?").run(f.lot.id);
 await expect(dispatchTransfer(f.db,reserved.shipments![0]!.transferId!,{...getDemoUser('agency'),agencyId:11},{eta:'2026-11-10',carrier:'ups',trackingNumbers:['X']})).rejects.toThrow();
 expect(f.sqlite.prepare('SELECT on_hand,reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({on_hand:48,reserved:36});
});
it('preserves legacy dispatched logistics when explicit sent flags are absent',async()=>{
 const f=await fixture();
 const legacy={...f.request,status:'shipped' as const,shipments:[{eta:'2026-11-02',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['LEGACY-SENT']}]};
 await f.db.prepare('UPDATE surplus_submissions SET request_json=? WHERE id=?').bind(JSON.stringify(legacy),legacy.submissionId).run();
 await expect(authorizeRequestTransfer(f.db,legacy,[f.row],0,f.admin)).rejects.toThrow('unsent');
 expect(f.sqlite.prepare('SELECT reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0});
 expect(legacy.shipments[0]!.trackingNumbers).toEqual(['LEGACY-SENT']);
});
it('does not replace zero-count receipt or disposition history with a reservation',async()=>{
 const f=await fixture();
 for(const history of [{receivedUnits:0},{receiptCountHistory:[{cases:0,notes:'Counted',recordedAt:'2026-10-30',recordedBy:100}]},{dispositions:[{kind:'destroyed' as const,cases:0,notes:'Documented',recordedAt:'2026-10-30',recordedBy:100}]}]){
 const historical={...f.request,shipments:[{...f.row,shipmentSource:'distributor' as const,...history}]};
 await f.db.prepare('UPDATE surplus_submissions SET request_json=? WHERE id=?').bind(JSON.stringify(historical),historical.submissionId).run();
 await expect(authorizeRequestTransfer(f.db,historical,[f.row],0,f.admin)).rejects.toThrow();
 }
 expect(f.sqlite.prepare('SELECT reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0});
});
it('keeps legacy receipts confirmed while a newly reserved transfer remains unreceived',async()=>{
 const {shipmentReceived}=await import('../shared/shipmentReceipts');const f=await fixture();
 const old={eta:'2026-10-20',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['OLD-RECEIVED']};
 const previous={...f.request,status:'complete' as const,receivedStatus:'received' as const,shipments:[old]};
 await f.db.prepare('UPDATE surplus_submissions SET request_json=? WHERE id=?').bind(JSON.stringify(previous),previous.submissionId).run();
 const reserved=await authorizeRequestTransfer(f.db,previous,[old,f.row],1,f.admin);
 expect(shipmentReceived(reserved,reserved.shipments![0]!)).toBe(true);
 expect(shipmentReceived(reserved,reserved.shipments![1]!)).toBe(false);
 expect(reserved.status).toBe('in_progress');
});
it('authorizes only the selected transfer without publishing other shipment drafts',async()=>{
 const f=await fixture();
 const old={eta:'2026-11-01',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['PUBLISHED'],etaSentAt:'2026-10-30'};
 const previous={...f.request,status:'shipped' as const,shipments:[old]};
 await f.db.prepare('UPDATE surplus_submissions SET request_json=? WHERE id=?').bind(JSON.stringify(previous),previous.submissionId).run();
 const reserved=await authorizeRequestTransfer(f.db,previous,[{...old,eta:'2026-11-09',trackingNumbers:['PRIVATE-DRAFT']},f.row],1,f.admin);
 expect(reserved.shipments![0]).toMatchObject({eta:'2026-11-01',trackingNumbers:['PUBLISHED']});
 expect(reserved.shipmentDrafts![0]).toMatchObject({eta:'2026-11-09',trackingNumbers:['PRIVATE-DRAFT']});
});
it('confirms a transfer without inferred quantities and preserves its first receipt date on edits',async()=>{
 const {updateSubmittedSimpleShipmentReceipt}=await import('../server/utils/submittedRequests');
 const f=await fixture();const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 const shipped=await dispatchTransfer(f.db,id,{...getDemoUser('agency'),agencyId:11},{eta:'2026-11-10',carrier:'agency',trackingNumbers:['Local delivery']});
 const command=(request:typeof f.request)=>({index:0,key:shipmentReceiptKey(request.shipments![0]!),expectedReceipt:receiptQuantityKey(request.shipments![0]!),expectedIssue:JSON.stringify(request.shipments![0]!.issue??null),damaged:false,issueNotes:''});
 const received=await updateSubmittedSimpleShipmentReceipt(f.db,shipped.request,command(shipped.request),100);
 expect(f.sqlite.prepare('SELECT received_units,damaged_units,status FROM surplus_transfers WHERE id=?').get(id)).toMatchObject({received_units:null,damaged_units:null,status:'received'});
 f.sqlite.prepare('UPDATE surplus_transfers SET received_date=? WHERE id=?').run('2026-10-01',id);
 await updateSubmittedSimpleShipmentReceipt(f.db,received,command(received),100);
 expect(f.sqlite.prepare('SELECT received_date FROM surplus_transfers WHERE id=?').get(id)).toMatchObject({received_date:'2026-10-01'});
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0,on_hand:36});
});
it('keeps reserved transfer destinations in sync with Shipping edits and preserves dispatched destinations',async()=>{
 const {updateSubmittedRequest}=await import('../server/utils/submittedRequests');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 const shipping={clinicName:'Agency',addressLine1:'123 Example Lane',addressLine2:'',city:'Example',state:'CA',postalCode:'90000'};
 await updateSubmittedRequest(f.db,reserved,{shipping});
 expect(JSON.parse((f.sqlite.prepare('SELECT destination_shipping FROM surplus_transfers WHERE id=?').get(id) as {destination_shipping:string}).destination_shipping)).toEqual(shipping);
 const shipped=await dispatchTransfer(f.db,id,{...getDemoUser('agency'),agencyId:11},{eta:'2026-11-10',carrier:'agency',trackingNumbers:['Local delivery']});
 await updateSubmittedRequest(f.db,shipped.request,{shipping:{...shipping,addressLine1:'456 New Lane'}});
 expect(JSON.parse((f.sqlite.prepare('SELECT destination_shipping FROM surplus_transfers WHERE id=?').get(id) as {destination_shipping:string}).destination_shipping)).toEqual(shipping);
});
it('notifies only the sending agency of a pending linked transfer and stops after shipment',async()=>{
 const {listSurplusNotices}=await import('../server/utils/surplusNotices');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 const sender={...getDemoUser('agency'),id:111,agencyId:11};
 expect((await listSurplusNotices(f.db,sender)).some(n=>n.kind==='transfer-stock')).toBe(true);
 const confirmed=await prepareTransfer(f.db,id,sender);
 await saveRequestTransferEta(f.db,id,f.admin,{eta:'2026-11-10',carrier:'agency',trackingNumbers:['DELIVERY']},confirmed.revision!);
 const pending=(await listSurplusNotices(f.db,sender)).filter(n=>n.kind==='transfer-ready');
 expect(pending).toHaveLength(1);expect(pending[0]).toMatchObject({id:`transfer-ready:${id}`,title:'Shipping Labels Ready — Arrange Pickup',transfer_id:id,quantity:12,is_read:0});
 expect((await listSurplusNotices(f.db,getDemoUser('agency'))).some(n=>n.id===`transfer-ready:${id}`)).toBe(false);
 await f.db.prepare('INSERT INTO surplus_notice_reads(notice_id,user_id) VALUES(?,?)').bind(`transfer-ready:${id}`,sender.id).run();
 expect((await listSurplusNotices(f.db,sender)).find(n=>n.id===`transfer-ready:${id}`)?.is_read).toBe(1);
 await dispatchTransfer(f.db,id,sender,{eta:'2026-11-10',carrier:'agency',trackingNumbers:['DELIVERY']});
 expect((await listSurplusNotices(f.db,sender)).some(n=>n.id===`transfer-ready:${id}`)).toBe(false);
});
it('reserves an exact unit quantity including loose units',async()=>{
 const f=await fixture();const reserved=await authorizeRequestTransfer(f.db,f.request,[{...f.row,unitsToTransfer:13,casesShipped:0}],0,f.admin);
 expect(reserved.shipments![0]).toMatchObject({transferQuantity:13,casesShipped:2,looseUnitsShipped:1});
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:13,on_hand:48});
});
it('requires CDPH/WIC logistics before sender confirmation without deducting stock at ETA entry',async()=>{
 const {saveRequestTransferEta}=await import('../server/utils/requestTransfers');const f=await fixture();const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;const sender={...getDemoUser('agency'),agencyId:11};
 await expect(shipRequestTransfer(f.db,id,sender)).rejects.toThrow();
 await expect(saveRequestTransferEta(f.db,id,sender,{eta:'2026-11-10',carrier:'ups',trackingNumbers:['STAFF-TRACKING']},reserved.revision!)).rejects.toMatchObject({statusCode:403});
 const confirmed=await prepareTransfer(f.db,id,sender);
 const planned=await saveRequestTransferEta(f.db,id,f.admin,{eta:'2026-11-10',carrier:'ups',trackingNumbers:[' STAFF-TRACKING ','']},confirmed.revision!);
 expect(planned.shipments![0]!.etaSentAt).toBeUndefined();expect(planned.shipments![0]!.transferEtaSentAt).toBeTruthy();
 const {shipmentDispatched,canConfirmShipment}=await import('../shared/shipmentReceipts');expect(shipmentDispatched(planned,planned.shipments![0]!)).toBe(false);expect(canConfirmShipment(planned,planned.shipments![0]!)).toBe(false);
 await expect(saveRequestTransferEta(f.db,id,f.admin,{eta:'2026-11-11',carrier:'ups',trackingNumbers:['STALE']},reserved.revision!)).rejects.toMatchObject({statusCode:409});
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:12,on_hand:48});
 await expect(shipRequestTransfer(f.db,id,f.admin)).rejects.toMatchObject({statusCode:403});
 const shipped=await shipRequestTransfer(f.db,id,sender);expect(shipped.request.shipments![0]).toMatchObject({trackingNumbers:['STAFF-TRACKING'],dispatched:true});
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:0,on_hand:36});
});
it('fixes local agency transfer carrier to GSO at reservation and ETA publication',async()=>{
 const f=await fixture();const reserved=await authorizeRequestTransfer(f.db,f.request,[{...f.row,carrier:'ups'}],0,f.admin);
 expect(reserved.shipments![0]!.carrier).toBe('gso');
 const confirmed=await prepareTransfer(f.db,reserved.shipments![0]!.transferId!,{...getDemoUser('agency'),agencyId:11});
 const planned=await saveRequestTransferEta(f.db,reserved.shipments![0]!.transferId!,f.admin,{eta:'2026-11-10',carrier:'ups',trackingNumbers:['GSO-TRACKING']},confirmed.revision!);
 expect(planned.shipments![0]!.carrier).toBe('gso');
 expect(f.sqlite.prepare('SELECT carrier FROM surplus_transfers WHERE id=?').get(reserved.shipments![0]!.transferId!)).toMatchObject({carrier:'gso'});
});
it('retains transfer ETA drafts without publishing them or changing the reserved quantity',async()=>{
 const {updateSubmittedRequest}=await import('../server/utils/submittedRequests');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[{...f.row,eta:'2026-11-10',trackingNumbers:['PREPARED']}],0,f.admin);
 expect(reserved.shipments![0]).toMatchObject({eta:'',trackingNumbers:[],carrier:'gso'});
 expect(reserved.shipmentDrafts![0]).toMatchObject({eta:'2026-11-10',trackingNumbers:['PREPARED']});
 const saved=await updateSubmittedRequest(f.db,reserved,{shipmentDrafts:[{...reserved.shipmentDrafts![0]!,eta:'2026-11-11',trackingNumbers:['DRAFT']}]});
 expect(saved.shipments![0]!.eta).toBe('');expect(saved.shipmentDrafts![0]!.eta).toBe('2026-11-11');
 expect(f.sqlite.prepare('SELECT reserved,on_hand FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({reserved:12,on_hand:48});
});
it('keeps earlier reserved transfer logistics private while authorizing another transfer',async()=>{
 const f=await fixture();const first=await authorizeRequestTransfer(f.db,f.request,[{...f.row,eta:'2026-11-10',trackingNumbers:['FIRST-DRAFT']}],0,f.admin);
 const second=await authorizeRequestTransfer(f.db,first,[first.shipmentDrafts![0]!,{...f.row,casesShipped:1}],1,f.admin);
 expect(second.shipments![0]!.eta).toBe('');expect(second.shipmentDrafts![0]!.eta).toBe('2026-11-10');expect(second.shipments).toHaveLength(2);
});
it('counts pending transfers for the sending agency before ETA and clears when shipped or cancelled',async()=>{
 const {pendingTransferCount}=await import('../server/utils/pendingTransfers');
 const f=await fixture();const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);
 const sender={...getDemoUser('agency'),agencyId:11};
 expect(await pendingTransferCount(f.db,sender)).toBe(1);
 expect(await pendingTransferCount(f.db,getDemoUser('agency'))).toBe(0);
 expect(await pendingTransferCount(f.db,f.admin)).toBe(0);
 const id=reserved.shipments![0]!.transferId!;
 await dispatchTransfer(f.db,id,sender,{eta:'2026-11-10',carrier:'gso',trackingNumbers:['PENDING']});
 expect(await pendingTransferCount(f.db,sender)).toBe(0);
 const second=await fixture();const other=await authorizeRequestTransfer(second.db,second.request,[second.row],0,second.admin);
 const {deleteSubmittedShipment}=await import('../server/utils/submittedRequests');
 await deleteSubmittedShipment(second.db,other,0,second.admin.id);
 expect(await pendingTransferCount(second.db,sender)).toBe(0);
});
it('notifies reviewers once when the sending agency confirms pickup',async()=>{
 const {requestNotices}=await import('../server/utils/requestNotices');const f=await fixture();
 const reserved=await authorizeRequestTransfer(f.db,f.request,[f.row],0,f.admin);const id=reserved.shipments![0]!.transferId!;
 expect((await requestNotices(f.db,getDemoUser('internal'))).filter(n=>n.kind==='transfer-pickup')).toHaveLength(0);
 const sender={...getDemoUser('agency'),agencyId:11};await dispatchTransfer(f.db,id,sender,{eta:'2026-11-10',carrier:'gso',trackingNumbers:['PICKUP-NOTICE']});
 const notices=await requestNotices(f.db,getDemoUser('internal'));const pickup=notices.find(n=>n.kind==='transfer-pickup');expect(pickup?.transfer_id).toBe(id);expect(pickup?.notes).toContain('GSO pickup');
 await expect(shipRequestTransfer(f.db,id,sender)).rejects.toMatchObject({statusCode:409});expect((await requestNotices(f.db,f.admin)).filter(n=>n.kind==='transfer-pickup')).toHaveLength(1);
 expect(f.sqlite.prepare('SELECT on_hand,reserved FROM surplus_lots WHERE id=?').get(f.lot.id)).toMatchObject({on_hand:36,reserved:0});
 expect((await requestNotices(f.db,getDemoUser('agency'))).some(n=>n.kind==='transfer-pickup')).toBe(false);
});
