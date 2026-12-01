import type {RequestRecord,ProductForm} from './domain';
import {requestFormulas,formulaFormLabel} from './requestPresentation';
import {normalizeVariantText} from './surplus';
export interface ShipmentFormula {productName:string;productForm?:ProductForm;flavor?:string}
type Selection={shipmentFormula?:ShipmentFormula;transferFormulaName?:string;transferForm?:string;transferFlavor?:string};
function normalizedForm(value:string|undefined){return normalizeVariantText(value??'').replace(/[^a-z]/g,'').replace('liquidconcentrate','concentrate');}
function normalizedFlavor(value:string|undefined){const key=normalizeVariantText(value??'');return key==='unflavored'?'':key;}
function sameFormula(left:ShipmentFormula,right:ShipmentFormula){return normalizeVariantText(left.productName)===normalizeVariantText(right.productName)&&normalizedForm(left.productForm)===normalizedForm(right.productForm)&&normalizedFlavor(left.flavor)===normalizedFlavor(right.flavor);}
export function shipmentFormulaKey(formula?:ShipmentFormula):string {return formula?JSON.stringify([(formula.productName??'').trim().toLowerCase(),formula.productForm,formula.flavor?.trim().toLowerCase()??'']):'';}
export function shipmentFormulaOptions(request:Partial<RequestRecord>):ShipmentFormula[]{return requestFormulas(request).map((f,index)=>{
 const requestedProductName=(f.productName??'').trim();
 const requestedName=(f.otherFormulaName||requestedProductName).trim();
 const matchesRequestedFormula=(row:NonNullable<RequestRecord['formulaAuthorizations']>[number])=>(row.productName??'').trim().toLowerCase()===requestedProductName.toLowerCase()&&row.productForm===f.productForm;
 const indexed=request.formulaAuthorizations?.[index];
 const authorization=requestedProductName?(f.flavor
  ? request.formulaAuthorizations?.find(row=>matchesRequestedFormula(row)&&(row.flavor??'').trim().toLowerCase()===f.flavor!.trim().toLowerCase())??(indexed&&matchesRequestedFormula(indexed)?indexed:undefined)
  : indexed&&matchesRequestedFormula(indexed)?indexed:request.formulaAuthorizations?.find(matchesRequestedFormula)):undefined;
 const selected=authorization&&(authorization.productName??'').trim().toLowerCase()===requestedProductName.toLowerCase()&&authorization.productForm===f.productForm?authorization:undefined;
 const productName=selected?.formulaName||requestedName;
 const flavor=f.flavor||selected?.flavor;
 return {productName,productForm:f.productForm,...(flavor?{flavor}:{})};
});}
export function resolveShipmentFormula(request:Partial<RequestRecord>,row:Selection):ShipmentFormula|undefined {
 const options=shipmentFormulaOptions(request);
 if(row.shipmentFormula)return options.find(f=>sameFormula(f,row.shipmentFormula!));
 if(row.transferFormulaName){const key={productName:row.transferFormulaName,productForm:row.transferForm as ProductForm,flavor:row.transferFlavor};return options.find(f=>sameFormula(f,key));}
 return options.length===1?options[0]:undefined;
}
export function requireShipmentFormula(request:Partial<RequestRecord>,row:Selection):ShipmentFormula {
 const selected=resolveShipmentFormula(request,row);if(!selected){const message='Select the formula for this shipment.';throw Object.assign(new Error(message),{statusCode:400,statusMessage:message});}return {...selected};
}
export function shipmentFormulaLabel(formula?:ShipmentFormula):string {return formula?[formula.productName,formulaFormLabel(formula.productForm),formula.flavor].filter(Boolean).join(' '):'Formula not recorded';}
