import {it,expect} from 'vitest';
import {shipmentFormulaOptions,resolveShipmentFormula,shipmentFormulaKey,requireShipmentFormula} from '../shared/shipmentFormulas';
import {formulaOrders,validateFormulaOrders} from '../shared/formulaOrders';
import type {RequestRecord} from '../shared/domain';
const request={productName:'First',productForm:'powder',requestedFormulas:[{productName:'First',productForm:'powder'},{productName:'Second',productForm:'ready-to-feed',flavor:'Vanilla'}]} as RequestRecord;
it('requires a formula choice for two formulas and preserves its form and flavor',()=>{
 const choices=shipmentFormulaOptions(request);expect(resolveShipmentFormula(request,{})).toBeUndefined();
 expect(()=>requireShipmentFormula(request,{})).toThrow('Select the formula');
 expect(resolveShipmentFormula(request,{shipmentFormula:choices[1]})).toMatchObject({productName:'Second',productForm:'ready-to-feed',flavor:'Vanilla'});
 expect(()=>requireShipmentFormula(request,{shipmentFormula:{productName:'Outside',productForm:'powder'}})).toThrow();
});
it('automatically chooses a single formula and infers a transfer from its stock variant',()=>{
 expect(resolveShipmentFormula({productName:'First',productForm:'powder'},{})).toMatchObject({productName:'First'});
 expect(resolveShipmentFormula(request,{transferFormulaName:'Second',transferForm:'ready-to-feed',transferFlavor:'Vanilla'})).toMatchObject({productName:'Second',flavor:'Vanilla'});
 expect(shipmentFormulaKey(shipmentFormulaOptions(request)[0])).not.toBe(shipmentFormulaKey(shipmentFormulaOptions(request)[1]));
});
it('resolves transfer stock labels that normalize to the requested formula',()=>{
 const request={requestedFormulas:[{productName:'Example Formula',productForm:'ready-to-feed' as const,ouncesPrescribed:0}]} as RequestRecord;
 expect(resolveShipmentFormula(request,{transferFormulaName:'Example Formula',transferForm:'ready-to-feed',transferFlavor:'Unflavored'})).toMatchObject({productName:'Example Formula',productForm:'ready-to-feed'});
});
it('keeps same-name formula authorizations paired by request row when requested flavors are blank',()=>{
 const sameName={
  requestedFormulas:[{productName:'Formula',productForm:'powder' as const,ouncesPrescribed:8},{productName:'Formula',productForm:'powder' as const,ouncesPrescribed:8}],
  formulaAuthorizations:[
   {productName:'Formula',productForm:'powder' as const,flavor:'Vanilla',formulaName:'Formula',benefitIssuances:[]},
   {productName:'Formula',productForm:'powder' as const,flavor:'Chocolate',formulaName:'Formula',benefitIssuances:[]},
  ],
 } as RequestRecord;
 expect(shipmentFormulaOptions(sameName).map(row=>row.flavor)).toEqual(['Vanilla','Chocolate']);
 expect(validateFormulaOrders(sameName,formulaOrders(sameName))).toBe('');
});
it('uses the selected catalog flavor for the authorized shipment formula when it differs from the request flavor',()=>{
 const selected={requestedFormulas:[{productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed' as const,ouncesPrescribed:8,flavor:'Chocolate'}],formulaAuthorizations:[{productName:'Boost Kid Essentials 1.0',productForm:'ready-to-feed' as const,flavor:'Vanilla',productCode:'boost-vanilla',benefitIssuances:[]}] } as RequestRecord;
 expect(shipmentFormulaOptions(selected)[0]).toMatchObject({productName:'Boost Kid Essentials 1.0',flavor:'Vanilla'});
});
it('keeps shipment identity on the requested formula while resolving its selected catalog alias',()=>{
 const aliasRequest={
  requestedFormulas:[{productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed' as const,ouncesPrescribed:8,flavor:'Chocolate'}],
  formulaAuthorizations:[{productName:'Kate Farms Pediatric Std 1.2 Cal',formulaName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed' as const,flavor:'Chocolate',benefitIssuances:[]}],
 } as RequestRecord;
 const selected=shipmentFormulaOptions(aliasRequest)[0]!;
 expect(selected).toMatchObject({productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed',flavor:'Chocolate'});
 expect(resolveShipmentFormula(aliasRequest,{shipmentFormula:{productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed',flavor:'Chocolate'}})).toEqual(selected);
 expect(resolveShipmentFormula(aliasRequest,{transferFormulaName:'Kate Farms Pediatric Std 1.2',transferForm:'ready-to-feed',transferFlavor:'Chocolate'})).toEqual(selected);
 expect(resolveShipmentFormula({...aliasRequest,formulaAuthorizations:[{...aliasRequest.formulaAuthorizations![0]!,formulaName:undefined}]},{shipmentFormula:{productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed',flavor:'Chocolate'}})).toEqual(selected);
 const oldOrder={productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed' as const,flavor:'Chocolate',specialOrder:true};
 expect(formulaOrders({...aliasRequest,formulaOrders:[oldOrder]})).toMatchObject([{specialOrder:true}]);
 expect(validateFormulaOrders(aliasRequest,[{...oldOrder,specialOrder:false}])).toBe('');
});
it('does not guess when one catalog alias could refer to multiple requested formulas',()=>{
 const ambiguous={requestedFormulas:[
  {productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed' as const,ouncesPrescribed:8,flavor:'Chocolate'},
  {productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed' as const,ouncesPrescribed:8,flavor:'Chocolate'},
 ]} as RequestRecord;
 expect(resolveShipmentFormula(ambiguous,{shipmentFormula:{productName:'Kate Farms Pediatric Standard 1.2 Calories',productForm:'ready-to-feed',flavor:'Chocolate'}})).toBeUndefined();
});
it('normalizes existing catalog-alias plans when another distributor order is saved',async()=>{
 const {surplusDb}=await import('./helpers/surplusDb');
 const {ensureSubmittedRequest,updateSubmittedRequest}=await import('../server/utils/submittedRequests');
 const {db}=surplusDb();
 const aliasRequest={
  id:9967,submissionId:'shipment-formula-catalog-alias',agencyId:10,agencyMemberId:100,participantName:'Example',status:'in_progress' as const,
  productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed' as const,
  requestedFormulas:[{productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed' as const,ouncesPrescribed:8,flavor:'Chocolate'}],
  formulaAuthorizations:[{productName:'Kate Farms Pediatric Std 1.2 Cal',productForm:'ready-to-feed' as const,flavor:'Chocolate',benefitIssuances:[]}],
 } as RequestRecord;
 const previous=await ensureSubmittedRequest(db,aliasRequest);
 const canonical=shipmentFormulaOptions(previous)[0]!;
 const existing={eta:'',casesShipped:5,unitsPerCase:12,carrier:'fedex' as const,trackingNumbers:[],shipmentSource:'distributor' as const,supplier:'McKesson',shipmentFormula:{productName:'Kate Farms Pediatric Std 1.2',productForm:'ready-to-feed' as const,flavor:'Chocolate'}};
 const added={...existing,supplier:'Star Medical',shipmentFormula:canonical};
 const saved=await updateSubmittedRequest(db,previous,{shipmentDrafts:[existing,added]});
 expect(saved.shipmentDrafts?.map(row=>row.shipmentFormula)).toEqual([canonical,canonical]);
});
it('persists the chosen formula when sending ETA and prevents retargeting sent shipments',async()=>{
 const {surplusDb}=await import('./helpers/surplusDb');
 const {ensureSubmittedRequest,updateSubmittedRequest}=await import('../server/utils/submittedRequests');
 const {db}=surplusDb();
 const previous=await ensureSubmittedRequest(db,{...request,id:9966,submissionId:'shipment-formula',agencyId:10,agencyMemberId:100,participantName:'Example',status:'in_progress'});
 const row={eta:'2026-11-01',carrier:'ups' as const,casesShipped:1,trackingNumbers:['FORMULA-2']};
 await expect(updateSubmittedRequest(db,previous,{shipments:[row]},false,0,200,undefined,false)).rejects.toThrow('Select the formula');
 const selected=shipmentFormulaOptions(previous)[1]!;
 const saved=await updateSubmittedRequest(db,previous,{shipments:[{...row,shipmentFormula:selected}]},false,0,200,undefined,false);
 expect(saved.shipments![0]!.shipmentFormula).toEqual(selected);
 const changed=await updateSubmittedRequest(db,saved,{requestedFormulas:[{productName:'Changed',productForm:'powder',ouncesPrescribed:10}]});
 const resent=await updateSubmittedRequest(db,changed,{shipments:changed.shipments},false,0,200,undefined,false);
 expect(resent.shipments![0]!.shipmentFormula).toEqual(selected);
 await expect(updateSubmittedRequest(db,saved,{shipments:[{...saved.shipments![0]!,shipmentFormula:shipmentFormulaOptions(previous)[0]}]},false,undefined,200)).rejects.toMatchObject({statusCode:409});
});
