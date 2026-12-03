import {it,expect} from 'vitest';
import {formulaAuthorizations,formatIssuanceMonth,updateFormulaLocalSurplusAllocation,validateFormulaAuthorizations} from '../shared/formulaAuthorizations';
import type {RequestRecord} from '../shared/domain';
const request={productName:'First',productForm:'powder',approvedCases:4,benefitIssuances:[{month:'2026-09',quantity:12}],requestedFormulas:[{productName:'First',productForm:'powder'},{productName:'Second',productForm:'ready-to-feed'}]} as RequestRecord;
it('keeps legacy issuance with the first formula and starts the second separately',()=>{
 const rows=formulaAuthorizations(request);expect(rows).toHaveLength(2);expect(rows[0]).toMatchObject({approvedCases:4,benefitIssuances:[{month:'2026-09',quantity:12}]});expect(rows[1]!.approvedCases).toBeUndefined();
});
it('matches saved issuance to formula variants and clones month rows',()=>{
 const rows=formulaAuthorizations(request);rows[1]!.approvedCases=8;
 const saved={...request,formulaAuthorizations:rows,requestedFormulas:[request.requestedFormulas![1]!,request.requestedFormulas![0]!]};
 const next=formulaAuthorizations(saved);expect(next[0]!.approvedCases).toBe(8);next[1]!.benefitIssuances![0]!.quantity=99;expect(rows[0]!.benefitIssuances![0]!.quantity).toBe(12);
});
it('restores the selected catalog flavor when the submitted formula omitted it',()=>{
 const selected={...formulaAuthorizations(request)[0]!,flavor:'Vanilla',formulaName:'Fortini Vanilla'};
 const saved={...request,requestedFormulas:[{productName:'First',productForm:'powder' as const}],formulaAuthorizations:[{...selected,productName:'First'}]};
 expect(formulaAuthorizations(saved)[0]).toMatchObject({flavor:'Vanilla',formulaName:'Fortini Vanilla'});
});
it('formats abbreviated months and validates each formula separately',()=>{
 expect(formatIssuanceMonth('2026-09')).toBe('SEP 2026');const rows=formulaAuthorizations(request);rows[1]!.benefitIssuances=[{month:'2026-09',quantity:2}];expect(validateFormulaAuthorizations(rows)).toEqual([]);rows[1]!.approvedCases=-1;expect(validateFormulaAuthorizations(rows)[0]).toContain('Formula 2');
});

it('starts unsaved formula issuance with an unselected month while preserving saved months',()=>{
 const rows=formulaAuthorizations({...request,benefitIssuances:undefined});
 expect(rows.map(row=>row.benefitIssuances)).toEqual([[{month:'',quantity:0}],[{month:'',quantity:0}]]);
 expect(formulaAuthorizations(request)[0]!.benefitIssuances[0]!.month).toBe('2026-09');
});

it('allows saving Formula 1 while Formula 2 still has its untouched empty issuance row',()=>{
 const rows=formulaAuthorizations(request);
 expect(rows[1]!.benefitIssuances).toEqual([{month:'',quantity:0}]);
 expect(validateFormulaAuthorizations(rows)).toEqual([]);
 rows[1]!.totalUnitsIssued=1;
 expect(validateFormulaAuthorizations(rows).join(' ')).toContain('Formula 2: Each benefit row needs a month.');
});

it('restores legacy first-formula issuance when an older saved authorization is empty',()=>{
 const legacy={...request,productName:'EleCare Jr',productForm:'powder' as const,approvedCases:3,approvedMonths:3,benefitIssuances:[{month:'2026-11',quantity:6},{month:'2026-12',quantity:6},{month:'2027-01',quantity:6}],requestedFormulas:[{productName:'EleCare Jr',productForm:'powder' as const,flavor:'Vanilla'}],formulaAuthorizations:[{productName:'EleCare Jr',productForm:'powder' as const,flavor:'Vanilla',totalUnitsIssued:0,unitsToOrder:0,approvedCases:0,standardCases:0,specialOrderCases:0,approvedMonths:0,benefitIssuances:[]}]} as RequestRecord;
 const rows=formulaAuthorizations(legacy);
 expect(rows[0]).toMatchObject({totalUnitsIssued:18,unitsToOrder:18,approvedCases:3,approvedMonths:3,standardCases:3,specialOrderCases:0,benefitIssuances:legacy.benefitIssuances});
 rows[0]!.localSurplusAllocations=[{lotId:'local-lot',units:6}];
 rows[0]!.unitsToOrder=12;
 expect(validateFormulaAuthorizations(rows)).toEqual([]);
});

it('defaults legacy formula order to a complete standard or special-order allocation',()=>{
 expect(formulaAuthorizations(request)[0]).toMatchObject({standardCases:4,specialOrderCases:0});
 expect(formulaAuthorizations({...request,specialOrder:true})[0]).toMatchObject({standardCases:0,specialOrderCases:4});
});

it('requires standard and special-order cases to equal approved cases',()=>{
 const rows=formulaAuthorizations(request);rows[0]!.standardCases=2;rows[0]!.specialOrderCases=2;
 rows[1]!.benefitIssuances=[{month:'2026-09',quantity:1}];
 expect(validateFormulaAuthorizations(rows)).toEqual([]);
 rows[0]!.specialOrderCases=1;
 expect(validateFormulaAuthorizations(rows).join(' ')).toContain('Standard and Special Order cases must equal Approved Cases');
});

it('updates one saved On Hand allocation without including unsaved edits from another formula',()=>{
 const saved=formulaAuthorizations({...request,formulaAuthorizations:[
  {...formulaAuthorizations(request)[0]!,approvedCases:4,localSurplusAllocations:[{lotId:'local-a',units:12}]},
  {...formulaAuthorizations(request)[1]!,approvedCases:2,localSurplusAllocations:[{lotId:'local-b',units:6}]},
 ]});
 const updated=updateFormulaLocalSurplusAllocation(saved,0,'local-a',0);
 expect(updated[0]!.localSurplusAllocations).toBeUndefined();
 expect(updated[0]!.benefitIssuances).toEqual(saved[0]!.benefitIssuances);
 expect(updated[1]).toEqual(saved[1]);
 expect(saved[0]!.localSurplusAllocations).toEqual([{lotId:'local-a',units:12}]);
});

it('keeps a uniquely indexed authorization when its selected catalog flavor differs from the request flavor',()=>{
 const requested={productName:'First',productForm:'powder' as const,flavor:'Chocolate'};
 const saved={...request,requestedFormulas:[requested],formulaAuthorizations:[{productName:'First',productForm:'powder' as const,flavor:'Vanilla',productCode:'first-vanilla',approvedCases:2,localSurplusAllocations:[{lotId:'vanilla-lot',units:6}],benefitIssuances:[{month:'2026-09',quantity:6}]}]};
 expect(formulaAuthorizations(saved)[0]).toMatchObject({flavor:'Vanilla',productCode:'first-vanilla',approvedCases:2,localSurplusAllocations:[{lotId:'vanilla-lot',units:6}]});
});
it('still matches repeated same-name formulas by their exact flavor when rows move',()=>{
 const saved={...request,requestedFormulas:[{productName:'First',productForm:'powder' as const,flavor:'Vanilla'},{productName:'First',productForm:'powder' as const,flavor:'Chocolate'}],formulaAuthorizations:[
  {productName:'First',productForm:'powder' as const,flavor:'Vanilla',productCode:'first-vanilla',benefitIssuances:[{month:'2026-09',quantity:10}]},
  {productName:'First',productForm:'powder' as const,flavor:'Chocolate',productCode:'first-chocolate',benefitIssuances:[{month:'2026-10',quantity:20}]},
 ]};
 expect(formulaAuthorizations(saved).map(row=>row.productCode)).toEqual(['first-vanilla','first-chocolate']);
});
