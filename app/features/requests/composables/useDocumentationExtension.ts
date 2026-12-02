import type {RequestRecord} from '#shared/domain';

interface DocumentationExtensionDetails {
 source:RequestRecord;
 remainingMonths:number;
 ageOutMonth?:string;
 suggestedBenefitsStartDate:string;
 suggestedMonths:string[];
 offerState:'upcoming'|'open'|'late'|'expired'|'inactive';
}

export function useDocumentationExtension(sourceId:MaybeRefOrGetter<number>){
 const identity=useState<'admin'|'agency'|'internal'>('demo-identity',()=> 'agency');
 const details=ref<DocumentationExtensionDetails>();
 const loading=ref(false);
 const submitting=ref(false);
 const error=ref('');
 async function load(){
  loading.value=true;error.value='';
  try{details.value=await $fetch<DocumentationExtensionDetails>(`/api/requests/${toValue(sourceId)}/extensions`,{headers:{'x-demo-user':identity.value}});}
  catch(e){error.value=(e as {data?:{statusMessage?:string}}).data?.statusMessage??'The extension offer could not be loaded.';}
  finally{loading.value=false;}
 }
 async function submit(body:{operationId:string;sourceRevision:number;benefitsStartDate:string;benefitMonthsRequested:string[];note:string;medicalStatus:'yes'|'no';mediCalStatus?:'Denied'|'Pending PA'|'Product Not Covered'}){
  submitting.value=true;error.value='';
  try{return await $fetch<{request:RequestRecord}>(`/api/requests/${toValue(sourceId)}/extensions`,{method:'POST',headers:{'x-demo-user':identity.value},body});}
  catch(e){error.value=(e as {data?:{statusMessage?:string}}).data?.statusMessage??'The extension request could not be submitted.';return undefined;}
  finally{submitting.value=false;}
 }
 return {identity,details,loading,submitting,error,load,submit};
}
