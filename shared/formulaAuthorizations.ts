import type {RequestRecord,ProductForm} from './domain';
import {requestFormulas} from './requestPresentation';
import {validateBenefitIssuances} from './requestOperations';
import {validateRequestDetailNumbers} from './requestDetailFields';
export interface FormulaAuthorization {
 productName:string;productForm?:ProductForm;flavor?:string;
 formulaName?:string;productCode?:string;unitsPerCase?:number;yield?:number;
 specialOrderSavedAt?:string;
 totalUnitsIssued?:number;unitsToOrder?:number;
 localSurplusAllocations?:Array<{lotId:string;units:number}>;localSurplusIssued?:Array<{month:string;units:number}>;
 approvedCases?:number;standardCases?:number;specialOrderCases?:number;approvedMonths?:number;agencyUnitsOnHand?:number;agencyUnitsOnHandUnit?:'units'|'cases';expectedSurplus?:number;expectedSurplusUnit?:'units'|'cases';benefitIssuances:Array<{month:string;quantity:number}>;
}
const key=(row:{productName:string;productForm?:ProductForm;flavor?:string})=>JSON.stringify([row.productName.trim().toLowerCase(),row.productForm,row.flavor?.trim().toLowerCase()??'']);
const formulaKey=(row:{productName:string;productForm?:ProductForm})=>JSON.stringify([row.productName.trim().toLowerCase(),row.productForm]);
export function formulaAuthorizations(request:Partial<RequestRecord>):FormulaAuthorization[]{
 return requestFormulas(request).map((formula,index)=>{
  const matches=request.formulaAuthorizations?.filter(row=>formulaKey(row)===formulaKey(formula))??[];
  const requestIdentityIsUnique=requestFormulas(request).filter(row=>formulaKey(row)===formulaKey(formula)).length===1;
  const indexed=request.formulaAuthorizations?.[index];
  const indexedFlavorMatches=!formula.flavor||indexed?.flavor?.trim().toLowerCase()===formula.flavor.trim().toLowerCase();
  const saved=request.formulaAuthorizations?.find(row=>key(row)===key(formula))??(requestIdentityIsUnique&&matches.length===1?matches[0]:indexed&&formulaKey(indexed)===formulaKey(formula)&&indexedFlavorMatches?indexed:undefined);
  const source:Partial<FormulaAuthorization>=saved??(!request.formulaAuthorizations?.length&&index===0?request:{});
  const specialOrder=request.formulaOrders?.find(order=>key(order)===key(formula))?.specialOrder??(request.specialOrder===true);
  const restoreLegacyIssuance=index===0&&!source.benefitIssuances?.length&&!!request.benefitIssuances?.length;
  const benefitIssuances=(restoreLegacyIssuance?request.benefitIssuances:source.benefitIssuances)?.map(row=>({...row}))??[{month:'',quantity:0}];
  const localSurplusAllocations=source.localSurplusAllocations?.map(row=>({...row}));
  const issuedFromMonths=benefitIssuances.reduce((sum,row)=>sum+(Number.isSafeInteger(row.quantity)?Math.max(0,row.quantity):0),0);
  const totalUnitsIssued=restoreLegacyIssuance?issuedFromMonths:source.totalUnitsIssued??issuedFromMonths;
  const assignedUnits=(localSurplusAllocations??[]).reduce((sum,row)=>sum+(Number.isSafeInteger(row.units)?Math.max(0,row.units):0),0);
  const approvedCases=restoreLegacyIssuance?request.approvedCases??(source.unitsPerCase?Math.ceil(issuedFromMonths/source.unitsPerCase):undefined):source.approvedCases;
  const approvedMonths=restoreLegacyIssuance?request.approvedMonths??benefitIssuances.filter(row=>row.month&&row.quantity>0).length:source.approvedMonths;
  return {productName:formula.productName,productForm:formula.productForm,flavor:source.productCode?source.flavor??formula.flavor:formula.flavor??source.flavor,formulaName:source.formulaName,productCode:source.productCode,unitsPerCase:source.unitsPerCase,yield:source.yield,totalUnitsIssued,unitsToOrder:restoreLegacyIssuance?Math.max(0,totalUnitsIssued-assignedUnits):source.unitsToOrder??Math.max(0,totalUnitsIssued-assignedUnits),localSurplusAllocations,localSurplusIssued:source.localSurplusIssued?.map(row=>({...row})),approvedCases,standardCases:restoreLegacyIssuance&&approvedCases!==undefined?(specialOrder?0:approvedCases):source.standardCases??(approvedCases===undefined?undefined:specialOrder?0:approvedCases),specialOrderCases:restoreLegacyIssuance&&approvedCases!==undefined?(specialOrder?approvedCases:0):source.specialOrderCases??(approvedCases===undefined?undefined:specialOrder?approvedCases:0),approvedMonths,agencyUnitsOnHand:source.agencyUnitsOnHand,agencyUnitsOnHandUnit:source.agencyUnitsOnHandUnit??'units',expectedSurplus:source.expectedSurplus,expectedSurplusUnit:source.expectedSurplusUnit??'units',benefitIssuances};
 });
}
export function updateFormulaLocalSurplusAllocation(rows:FormulaAuthorization[],formulaIndex:number,lotId:string,units:number):FormulaAuthorization[]{
 return rows.map((authorization,index)=>{
  if(index!==formulaIndex)return authorization;
  const allocations=(authorization.localSurplusAllocations??[]).filter(row=>row.lotId!==lotId);
  if(units>0)allocations.push({lotId,units});
  return {...authorization,localSurplusAllocations:allocations.length?allocations:undefined};
 });
}
export function formatIssuanceMonth(value:string){const [year,month]=value.split('-').map(Number);return year&&month>=1&&month<=12?`${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][month-1]} ${year}`:value;}
export function validateFormulaAuthorizations(rows:FormulaAuthorization[]):string[]{
 if(!Array.isArray(rows)||rows.length<1||rows.length>2)return ['Provide issuance for one or two formulas.'];
 return rows.flatMap((row,index)=>{
  if(!row||typeof row.productName!=='string'||!Array.isArray(row.benefitIssuances))return [`Formula ${index+1}: Invalid issuance details.`];
  if(row.benefitIssuances.some(item=>!item||typeof item.month!=='string'||typeof item.quantity!=='number'))return [`Formula ${index+1}: Invalid month or quantity.`];
  if(row.totalUnitsIssued!==undefined&&(!Number.isSafeInteger(row.totalUnitsIssued)||row.totalUnitsIssued<0))return [`Formula ${index+1}: Enter a whole, nonnegative Total Units Approved value.`];
  if(row.unitsToOrder!==undefined&&(!Number.isSafeInteger(row.unitsToOrder)||row.unitsToOrder<0))return [`Formula ${index+1}: Enter a whole, nonnegative Units to Order/Transfer value.`];
  const allocationErrors:string[]=[];
  if(row.standardCases!==undefined||row.specialOrderCases!==undefined){
   if(!Number.isSafeInteger(row.approvedCases)||row.approvedCases!<0)allocationErrors.push('Enter Approved Cases before splitting the order.');
   if(!Number.isSafeInteger(row.standardCases)||row.standardCases!<0||!Number.isSafeInteger(row.specialOrderCases)||row.specialOrderCases!<0)allocationErrors.push('Enter a whole, nonnegative Standard and Special Order case quantity.');
   else if((row.standardCases!+row.specialOrderCases!)!==row.approvedCases)allocationErrors.push('Standard and Special Order cases must equal Approved Cases.');
  }
  const hasIssuanceActivity=row.benefitIssuances.some(item=>item.month!==''||item.quantity!==0)
   ||[row.totalUnitsIssued,row.unitsToOrder,row.approvedCases,row.standardCases,row.specialOrderCases].some(value=>value!==undefined&&value!==0)
   ||(row.localSurplusAllocations??[]).some(allocation=>allocation.units!==0);
  const issuanceErrors=hasIssuanceActivity?validateBenefitIssuances(row.benefitIssuances):[];
  return [...validateRequestDetailNumbers(row),...issuanceErrors,...allocationErrors].map(error=>`Formula ${index+1}: ${error}`);
 });
}
