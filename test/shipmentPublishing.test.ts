import {it,expect} from 'vitest';
import {surplusDb} from './helpers/surplusDb';
import {ensureSubmittedRequest,updateSubmittedRequest} from '../server/utils/submittedRequests';
import {shipmentPlan,removeShipmentDraftRow} from '../shared/shipmentPublishing';
import {shipmentReceiptKey} from '../shared/shipmentReceipts';
import {receiptQuantityKey} from '../shared/shipmentQuantities';
it('includes the fulfillment portion in the persisted shipment plan',()=>{
 expect(shipmentPlan({eta:'',casesShipped:2,carrier:'ups',trackingNumbers:[],fulfillmentType:'special'})).toMatchObject({fulfillmentType:'special'});
});
it('removes only the requested shipment draft row',()=>{
 const rows=[
  {shipmentId:'first',eta:'',casesShipped:1,carrier:'ups' as const,trackingNumbers:['A']},
  {shipmentId:'clear',eta:'',casesShipped:2,carrier:'fedex' as const,trackingNumbers:['B']},
  {shipmentId:'last',eta:'',casesShipped:3,carrier:'dhl' as const,trackingNumbers:['C']},
 ];
 expect(removeShipmentDraftRow(rows,1,'clear').map(row=>row.shipmentId)).toEqual(['first','last']);
 expect(rows.map(row=>row.shipmentId)).toEqual(['first','clear','last']);
 expect(removeShipmentDraftRow(rows,1,'missing')).toEqual(rows);
});
it('keeps a request open after receiving Standard cases while Special Order cases remain',async()=>{
 const {updateSubmittedShipmentReceipt}=await import('../server/utils/submittedRequests');
 const {db}=surplusDb();
 let request=await ensureSubmittedRequest(db,{id:9975,submissionId:'split-order-completion',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Nutramigen',productForm:'ready-to-feed',requestedFormulas:[{productName:'Nutramigen',productForm:'ready-to-feed'}],formulaAuthorizations:[{productName:'Nutramigen',productForm:'ready-to-feed',approvedCases:5,standardCases:2,specialOrderCases:3,benefitIssuances:[{month:'2026-11',quantity:30}]}],approved:true,status:'in_progress'});
 request=await updateSubmittedRequest(db,request,{shipmentDrafts:[{eta:'2026-11-10',carrier:'ups',casesShipped:2,unitsPerCase:6,fulfillmentType:'standard',trackingNumbers:['ONE']}]},false,0,3);
 const standard=request.shipments![0]!;
 request=await updateSubmittedShipmentReceipt(db,request,[{index:0,key:shipmentReceiptKey(standard),expectedReceipt:receiptQuantityKey(standard),receivedCases:2,receivedLooseUnits:0,damagedCases:0,damagedLooseUnits:0}],100);
 expect(request.status).toBe('shipped');expect(request.receivedStatus).toBe('shipped');
 request=await updateSubmittedRequest(db,request,{shipmentDrafts:[request.shipments![0]!,{eta:'2026-11-25',carrier:'ups',casesShipped:3,unitsPerCase:6,fulfillmentType:'special',trackingNumbers:['TWO']}]},false,1,3);
 const special=request.shipments![1]!;
 request=await updateSubmittedShipmentReceipt(db,request,[{index:1,key:shipmentReceiptKey(special),expectedReceipt:receiptQuantityKey(special),receivedCases:3,receivedLooseUnits:0,damagedCases:0,damagedLooseUnits:0}],100);
 expect(request.status).toBe('complete');expect(request.receivedStatus).toBe('received');
});
it('keeps shipment drafts private and publishes only the selected update',async()=>{
 const {db}=surplusDb();
 const row={eta:'2026-11-01',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['A']};
 const base=await ensureSubmittedRequest(db,{id:9970,submissionId:'publish-drafts',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Example',status:'in_progress'});
 const sent=await updateSubmittedRequest(db,base,{shipments:[row]},false,0);
 const drafts=[{...sent.shipments![0]!,eta:'2026-11-06'},{...row,eta:'',trackingNumbers:[]}];
 const saved=await updateSubmittedRequest(db,sent,{shipmentDrafts:drafts});
 expect(saved.shipments).toHaveLength(1);
 expect(saved.shipments![0]).toMatchObject({...sent.shipments![0],shipmentId:saved.shipmentDrafts![0]!.shipmentId});
 expect(saved.eta).toBe('2026-11-01');
 expect(saved.status).toBe(sent.status);
 expect(saved.shipmentDrafts).toHaveLength(2);
 expect(saved.shipmentDrafts?.[0]).toMatchObject({...drafts[0],shipmentId:saved.shipments![0]!.shipmentId});
 expect(saved.shipmentDrafts?.[1]).toMatchObject({...drafts[1],shipmentId:expect.any(String)});
 const published=await updateSubmittedRequest(db,saved,{shipmentDrafts:drafts},false,0);
 expect(published.shipments![0]!.eta).toBe('2026-11-06');
 expect(published.shipments).toHaveLength(1);
 expect(published.shipmentDrafts![1]!.eta).toBe('');
 expect(published.eta).toBe('2026-11-06');
});
it('saves an incomplete new draft without creating a published shipment or changing status',async()=>{
 const {db}=surplusDb();
 const base=await ensureSubmittedRequest(db,{id:9971,submissionId:'new-private-draft',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Example',status:'in_progress'});
 const saved=await updateSubmittedRequest(db,base,{shipmentDrafts:[{eta:'',casesShipped:0,carrier:'ups',trackingNumbers:[]}]});
 expect(saved.shipments).toBeUndefined();expect(saved.status).toBe('in_progress');expect(saved.eta).toBeUndefined();
 await expect(updateSubmittedRequest(db,saved,{shipmentDrafts:saved.shipmentDrafts},false,0)).rejects.toMatchObject({statusCode:400});
});
it('does not persist the response-only anticipated shipment count',async()=>{
 const {db}=surplusDb();
 const base=await ensureSubmittedRequest(db,{id:9978,submissionId:'response-only-shipment-count',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Example',status:'in_progress'});
 const saved=await updateSubmittedRequest(db,base,{anticipatedShipmentCount:42});
 expect(saved).not.toHaveProperty('anticipatedShipmentCount');
 expect((await ensureSubmittedRequest(db,saved)).anticipatedShipmentCount).toBeUndefined();
});
it('saves a formula-specific distributor order plan without publishing an ETA or changing an existing shipment', async () => {
 const {db}=surplusDb();
 const first={productName:'Nutramigen',productForm:'powder' as const};
 const second={productName:'Fortini',productForm:'ready-to-feed' as const};
 const published={shipmentFormula:first,eta:'2026-11-01',etaSentAt:'2026-10-30',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['A']};
 const request=await ensureSubmittedRequest(db,{id:9976,submissionId:'distributor-order-plan',agencyId:10,agencyMemberId:100,participantName:'Example',...first,requestedFormulas:[{...first,ouncesPrescribed:24},{...second,ouncesPrescribed:24}],status:'in_progress',shipments:[published]});
 const planned={shipmentSource:'distributor' as const,shipmentFormula:second,distributorId:'test-distributor',supplier:'Test Distributor',eta:'',casesShipped:2,unitsPerCase:6,carrier:'fedex' as const,trackingNumbers:[]};
 const updated=await updateSubmittedRequest(db,request,{shipmentDrafts:[published,planned]});
 expect(updated.shipments).toHaveLength(1);
 expect(updated.shipments![0]).toMatchObject({...request.shipments![0],shipmentId:updated.shipmentDrafts![0]!.shipmentId});
 expect(updated.status).toBe(request.status);
 expect(updated.shipmentDrafts?.[1]).toMatchObject(planned);
 expect(updated.shipmentDrafts?.[1]?.etaSentAt).toBeUndefined();
});
it('does not complete a request when an unsent shipment plan remains',async()=>{
 const {db}=surplusDb();
 const published=[0,1].map(index=>({shipmentId:`published-${index}`,eta:'2026-11-01',etaSentAt:`2026-10-3${index}`,casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:[`TRACK-${index}`],receivedAt:`2026-11-02T00:00:0${index}Z`,receiptConfirmed:true,receivedCases:1}));
 const pending={shipmentId:'pending-third',eta:'',casesShipped:2,unitsPerCase:6,carrier:'fedex' as const,trackingNumbers:[]};
 const request=await ensureSubmittedRequest(db,{id:9977,submissionId:'complete-with-unpublished-plan',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Example',status:'in_progress',shipments:published,shipmentDrafts:[...published,pending]});
 const saved=await updateSubmittedRequest(db,request,{status:'complete',receivedStatus:'received'});
 expect(saved.status).toBe('in_progress');
 expect(saved.receivedStatus).toBe('shipped');
});
it('does not let a draft change receipt history or remove published shipments',async()=>{
 const {db}=surplusDb();
 const row={eta:'2026-11-01',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['A'],etaSentAt:'2026-10-30',receiptConfirmed:true,receivedCases:1};
 const base=await ensureSubmittedRequest(db,{id:9972,submissionId:'protected-draft',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Example',status:'complete',shipments:[row]});
 await expect(updateSubmittedRequest(db,base,{shipmentDrafts:[{...row,eta:'2026-11-02'}]})).rejects.toMatchObject({statusCode:409});
 await expect(updateSubmittedRequest(db,base,{shipmentDrafts:[]})).rejects.toMatchObject({statusCode:400});
});
it('strips private drafts from agency response objects without changing the saved record',async()=>{
 const {withoutShipmentDrafts,staffShipmentRows,shipmentHasUnsentChanges}=await import('../shared/shipmentPublishing');
 const row={eta:'2026-11-01',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['A'],etaSentAt:'2026-10-30',shipmentSource:'distributor' as const,supplier:'Second Distributor',shipmentFormula:{productName:'Example Formula',productForm:'powder' as const}};
 const privateSpecial={...row,eta:'',etaSentAt:undefined,casesShipped:2,trackingNumbers:[],supplier:'Second Distributor',unitsPerCase:6};
 const privateMcKesson={...privateSpecial,casesShipped:3,supplier:'McKesson'};
 const placeholder={eta:'',casesShipped:0,carrier:'fedex' as const,trackingNumbers:[]};
 const record={id:1,productName:'Example Formula',requestedFormulas:[{productName:'Example Formula',productForm:'powder' as const,ouncesPrescribed:1}],formulaAuthorizations:[{productName:'Example Formula',formulaName:'Example Formula',productForm:'powder' as const,unitsPerCase:6,benefitIssuances:[]}],shipments:[row],shipmentDrafts:[{...row,eta:'2026-11-06'},privateSpecial,privateMcKesson,placeholder]};
 const publicRecord=withoutShipmentDrafts(record);
 expect(publicRecord).not.toHaveProperty('shipmentDrafts');expect(record.shipmentDrafts).toHaveLength(4);
 expect(publicRecord.anticipatedShipmentCount).toBe(3);
 expect(publicRecord.pendingSpecialOrders).toEqual([{formulaKey:'["example formula","powder",""]',units:12,cases:2,looseUnits:0,unitsPerCase:6}]);
 expect(JSON.stringify(publicRecord.pendingSpecialOrders)).not.toContain('Second Distributor');
 expect(staffShipmentRows(record as any)[0]!.eta).toBe('2026-11-06');expect(shipmentHasUnsentChanges(record.shipmentDrafts[0]!,row)).toBe(true);
});
it('inserts a replacement before unrelated private drafts and keeps it editable',async()=>{
 const {updateSubmittedShipmentCases}=await import('../server/utils/submittedRequests');
 const {shipmentReceiptKey}=await import('../shared/shipmentReceipts');
 const {shipmentCaseKey}=await import('../shared/shipmentCaseTracking');
 const {staffShipmentRows}=await import('../shared/shipmentPublishing');
 for(const extra of [false,true]){
 const {db}=surplusDb();
 const row={eta:'2026-11-01',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['A'],etaSentAt:'2026-10-30',issue:{type:'missing' as const,notes:'Missing',reportedAt:'2026-10-30',reportedBy:100}};
 const base=await ensureSubmittedRequest(db,{id:9973,submissionId:'replacement-drafts',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Example',status:'missing',shipments:[row]});
 const privateRow={eta:'2026-11-20',casesShipped:10,carrier:'fedex' as const,trackingNumbers:['PRIVATE']};
 const draft=await updateSubmittedRequest(db,base,{shipmentDrafts:[row,...(extra?[privateRow]:[])]});
 const next=await updateSubmittedShipmentCases(db,draft,{action:'replacement',index:0,key:shipmentReceiptKey(row),expectedCases:shipmentCaseKey(row),expectedReplacements:0},200);
 const staff=staffShipmentRows(next);
 expect(staff[1]!.replacementFor).toBe(0);expect(staff[1]!.eta).toBe('');
 if(extra)expect(staff[2]!.trackingNumbers).toEqual(['PRIVATE']);
 const saved=await updateSubmittedRequest(db,next,{shipmentDrafts:staff});
 expect(saved.shipmentDrafts).toHaveLength(extra?3:2);
 }
});
it('preserves issue and replacement history when shipment drafts are reordered around a new placeholder',async()=>{
 const {db}=surplusDb();
 const formula={productName:'Example Formula',productForm:'powder' as const};
 const issue={type:'damaged' as const,notes:'One damaged case',reportedAt:'2026-12-01T10:00:00Z',reportedBy:200};
 const original={shipmentId:'original',shipmentFormula:formula,eta:'2026-12-09',etaSentAt:'2026-12-03T01:00:00Z',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['ORIGINAL'],issue};
 const second={shipmentId:'second',shipmentFormula:formula,eta:'2026-12-15',etaSentAt:'2026-12-03T01:01:00Z',casesShipped:1,unitsPerCase:6,carrier:'fedex' as const,trackingNumbers:['SECOND']};
 const replacement={shipmentId:'replacement',shipmentFormula:formula,eta:'',casesShipped:0,unitsPerCase:6,carrier:'fedex' as const,trackingNumbers:[],replacementFor:0};
 const placeholder={shipmentId:'placeholder',eta:'',casesShipped:0,unitsPerCase:6,carrier:'fedex' as const,trackingNumbers:[]};
 const request=await ensureSubmittedRequest(db,{id:9979,submissionId:'reordered-replacement-drafts',agencyId:10,agencyMemberId:100,participantName:'Example',...formula,requestedFormulas:[{...formula,ouncesPrescribed:24}],formulaAuthorizations:[{...formula,approvedCases:2,unitsPerCase:6,benefitIssuances:[{month:'2026-12',quantity:12}]}],status:'damaged',shipments:[original,second,replacement],shipmentDrafts:[placeholder,original,replacement,second]});
 const saved=await updateSubmittedRequest(db,request,{shipmentDrafts:request.shipmentDrafts});
 expect(saved.shipments).toEqual([original,second,replacement]);
 expect(saved.shipmentDrafts).toEqual([placeholder,original,replacement,second]);
});
it('moves sent ETAs to Shipped and completes only after every shipment is fully received',async()=>{
 const {updateSubmittedShipmentReceipt}=await import('../server/utils/submittedRequests');
 const {shipmentReceiptKey}=await import('../shared/shipmentReceipts');
 const {receiptQuantityKey}=await import('../shared/shipmentQuantities');
 for(const count of [1,2]){
  const {db}=surplusDb();
  let request=await ensureSubmittedRequest(db,{id:9980+count,submissionId:`verify-status-${count}`,agencyId:10,agencyMemberId:100,participantName:'Synthetic status verification',productName:'Example',approved:true,status:'in_progress'});
  const plans=Array.from({length:count},(_,index)=>({eta:`2026-11-${10+index}`,casesShipped:2,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:[`SYNTHETIC-${index}`]}));
  for(let index=0;index<count;index++){
   request=await updateSubmittedRequest(db,request,{shipmentDrafts:plans.map((plan,i)=>({...request.shipmentDrafts?.[i],...plan}))},false,index,3,undefined,false);
   expect(request.status).toBe(index===count-1?'shipped':'in_progress');
  }
  for(let index=0;index<count;index++){
   const row=request.shipments![index]!;
   request=await updateSubmittedShipmentReceipt(db,request,[{index,key:shipmentReceiptKey(row),receivedCases:2,receivedLooseUnits:0,damagedCases:0,damagedLooseUnits:0,expectedReceipt:receiptQuantityKey(row)}],100);
   expect(request.status).toBe(index===count-1?'complete':'shipped');
  }
  expect(request.receivedStatus).toBe('received');
 }
});

it('joins planned and published shipment rows by stable ID when publication order differs', async () => {
 const {staffShipmentRows}=await import('../shared/shipmentPublishing');
 const publishedSecond={shipmentId:'second',eta:'2026-11-03',etaSentAt:'2026-10-31',casesShipped:2,carrier:'fedex' as const,trackingNumbers:['SECOND']};
 const publishedFirst={shipmentId:'first',eta:'2026-11-02',etaSentAt:'2026-10-30',casesShipped:1,carrier:'ups' as const,trackingNumbers:['FIRST']};
 const request={
  productName:'Example',
  shipmentDrafts:[
   {...publishedFirst,eta:'2026-11-04',trackingNumbers:['FIRST-UPDATED']},
   publishedSecond,
  ],
  shipments:[publishedSecond,publishedFirst],
 } as any;
 const rows=staffShipmentRows(request);
 expect(rows.map(row=>row.shipmentId)).toEqual(['first','second']);
 expect(rows.map(row=>row.trackingNumbers)).toEqual([['FIRST-UPDATED'],['SECOND']]);
 expect(rows.map(row=>row.etaSentAt)).toEqual(['2026-10-30','2026-10-31']);
});

it('falls back to positional matching for legacy shipment rows without IDs', async () => {
 const {staffShipmentRows}=await import('../shared/shipmentPublishing');
 const published={eta:'2026-11-02',etaSentAt:'2026-10-30',casesShipped:1,carrier:'ups' as const,trackingNumbers:['A']};
 const request={shipmentDrafts:[{...published,eta:'2026-11-04'}],shipments:[published]} as any;
 expect(staffShipmentRows(request)[0]).toMatchObject({eta:'2026-11-04',etaSentAt:'2026-10-30'});
});

it('sends the second planned shipment before the first without changing their identities', async () => {
 const {db}=surplusDb();
 const base=await ensureSubmittedRequest(db,{id:9988,submissionId:'independent-out-of-order-etas',agencyId:10,agencyMemberId:100,participantName:'Example',productName:'Example',status:'in_progress'});
 const plans=[
  {eta:'2026-11-02',casesShipped:1,unitsPerCase:6,carrier:'ups' as const,trackingNumbers:['FIRST']},
  {eta:'2026-11-03',casesShipped:2,unitsPerCase:6,carrier:'fedex' as const,trackingNumbers:['SECOND']},
 ];
 let request=await updateSubmittedRequest(db,base,{shipmentDrafts:plans});
 const [firstId,secondId]=request.shipmentDrafts!.map(row=>row.shipmentId!);
 request=await updateSubmittedRequest(db,request,{shipmentDrafts:request.shipmentDrafts},false,undefined,3,undefined,false,secondId);
 expect(request.shipments).toHaveLength(1);
 expect(request.shipments![0]).toMatchObject({shipmentId:secondId,eta:'2026-11-03',trackingNumbers:['SECOND'],etaSentAt:expect.any(String)});
 expect(request.shipmentDrafts?.map(row=>row.shipmentId)).toEqual([firstId,secondId]);
 expect(request.status).toBe('in_progress');
 request=await updateSubmittedRequest(db,request,{shipmentDrafts:request.shipmentDrafts},false,undefined,3,undefined,false,firstId);
 expect(request.shipments?.map(row=>row.shipmentId)).toEqual([secondId,firstId]);
 expect(request.shipments?.map(row=>row.trackingNumbers)).toEqual([['SECOND'],['FIRST']]);
 expect(request.shipments?.every(row=>row.etaSentAt)).toBe(true);
 expect(request.status).toBe('shipped');
});
