<script setup lang="ts">
import {useDocumentationExtension} from '~/features/requests/composables/useDocumentationExtension';

const route=useRoute();
const router=useRouter();
const config=useRuntimeConfig();
const sourceId=computed(()=>Number(route.params.id));
const {identity,details,loading,submitting,error,load,submit}=useDocumentationExtension(sourceId);
const enabled=computed(()=>config.public.medicalDocumentationExtensions===true||config.public.medicalDocumentationExtensions==='true');
const startDate=ref('');
const months=ref<string[]>([]);
const note=ref('');
const medicalStatus=ref<''|'yes'|'no'>('');
const mediCalStatus=ref<''|'Denied'|'Pending PA'|'Product Not Covered'>('');
const success=ref('');
watch(details,value=>{if(!value)return;startDate.value=value.suggestedBenefitsStartDate;months.value=[...value.suggestedMonths];},{immediate:true});
onMounted(()=>{if(enabled.value)void load();});
function addMonth(){if(months.value.length<3&&months.value.length<=(details.value?.remainingMonths??0))months.value=[...months.value,''];}
function removeMonth(index:number){months.value=months.value.filter((_,i)=>i!==index);}
async function submitExtension(){
 if(!details.value||!startDate.value||!months.value.length||months.value.some(value=>!value)||!note.value.trim()||!medicalStatus.value||(medicalStatus.value==='yes'&&!mediCalStatus.value))return;
 const result=await submit({operationId:crypto.randomUUID(),sourceRevision:details.value.source.revision??0,benefitsStartDate:startDate.value,benefitMonthsRequested:months.value,note:note.value.trim(),medicalStatus:medicalStatus.value,mediCalStatus:medicalStatus.value==='yes'?mediCalStatus.value:undefined});
 if(result){success.value='Extension request submitted for CDPH/WIC review.';await router.push({path:'/requests',query:{request:String(result.request.id)}});}
}
useHead({title:'Request Medical Documentation Extension'});
</script>

<template>
 <main class="page-shell documentation-extension-page">
  <section class="detail-section">
   <h1>Request Medical Documentation Extension</h1>
   <p v-if="!enabled" role="status">This feature is currently unavailable.</p>
   <p v-else-if="loading" role="status">Loading the extension form…</p>
   <p v-else-if="error" class="form-error" role="alert">{{error}} <button class="text-button" type="button" @click="load">Try again</button></p>
   <template v-else-if="details">
    <p>Review the participant and medical documentation details. Update the Benefits Start Date, requested benefit months, Health Insurance, Medi-Cal Status when applicable, and note before submitting.</p>
    <p v-if="details.offerState==='upcoming'" role="status">This offer opens {{details.source.documentationExtensionOffer?.eligibleFrom}}. You can review the form now, but cannot submit before then.</p>
    <p v-else-if="details.offerState==='late'" class="form-error" role="status">This request is after the eligibility end date. It will be marked for CDPH/WIC or Admin to decide whether to honor.</p>
    <p v-else-if="details.offerState==='expired'" role="status">This offer and its five-day grace period have ended. Contact CDPH/WIC to ask whether the window can be reopened.</p>
    <dl class="extension-source-details">
     <div><dt>Participant</dt><dd>{{details.source.participantName}}</dd></div>
     <div><dt>Date of Birth</dt><dd>{{details.source.participantDob}}</dd></div>
     <div><dt>Health Care Provider</dt><dd>{{details.source.doctorPrintedName}} · {{details.source.doctorOfficeName}}</dd></div>
     <div><dt>Medical documentation</dt><dd>{{details.source.prescriptionAttachment?.fileName}} · {{details.source.durationMonths}} month duration</dd></div>
     <div><dt>Documentation time remaining</dt><dd>{{details.remainingMonths}} month{{details.remainingMonths===1?'':'s'}}</dd></div>
    </dl>
    <RequestDocumentPreview v-if="details.source.prescriptionAttachment" :request-id="details.source.id" :attachment="details.source.prescriptionAttachment" />
    <form class="extension-review-form" @submit.prevent="submitExtension">
     <label class="field-label">Benefits Start Date<input v-model="startDate" class="form-input" type="date" required /></label>
     <div class="extension-insurance-fields"><label class="field-label">Health Insurance<select v-model="medicalStatus" class="form-input" required><option disabled value="">Select health insurance</option><option value="yes">Medi-Cal</option><option value="no">Private Insurance</option></select></label><label v-if="medicalStatus==='yes'" class="field-label">Medi-Cal Status<select v-model="mediCalStatus" class="form-input" required><option disabled value="">Select Medi-Cal status</option><option value="Denied">Denied</option><option value="Pending PA">Pending PA</option><option value="Product Not Covered">Product Not Covered</option></select></label></div>
     <fieldset class="extension-month-fields"><legend>Benefit Months Requested</legend>
      <div v-for="(month,index) in months" :key="index" class="extension-month-row"><label class="field-label">Month {{index+1}}<input v-model="months[index]" class="form-input" type="month" required /></label><button v-if="months.length>1" class="text-button" type="button" @click="removeMonth(index)">Remove</button></div>
      <button v-if="months.length<3&&months.length<details.remainingMonths" class="button button-ghost" type="button" @click="addMonth">Add month</button>
     </fieldset>
     <label class="field-label">Note for CDPH/WIC<textarea v-model="note" class="form-textarea" maxlength="2000" rows="4" required placeholder="Add a note for the reviewer." /></label>
     <p v-if="error" class="form-error" role="alert">{{error}}</p><p v-if="success" role="status">{{success}}</p>
     <button class="button button-primary" type="submit" :disabled="submitting||details.offerState==='upcoming'||details.offerState==='expired'||details.offerState==='inactive'||!startDate||!months.length||months.some(value=>!value)||!note.trim()||!medicalStatus||(medicalStatus==='yes'&&!mediCalStatus)">{{submitting?'Submitting…':'Submit Extension Request'}}</button>
     <p class="muted-copy">The existing medical documentation will be attached to the new request. The extension is subject to CDPH/WIC review.</p>
    </form>
   </template>
  </section>
 </main>
</template>

<style scoped>
.documentation-extension-page{max-width:850px;margin:0 auto;padding:24px 16px;}
.extension-source-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:22px 0;padding:16px;background:var(--surface-raised);border-radius:8px;}
.extension-source-details div{min-width:0;}.extension-source-details dt{font-size:12px;color:var(--muted);}.extension-source-details dd{margin:4px 0 0;font-weight:600;overflow-wrap:anywhere;}
.extension-review-form{display:grid;gap:18px;}.extension-month-fields{display:grid;gap:12px;border:0;padding:0;margin:0;}.extension-month-fields legend{font-weight:700;margin-bottom:10px;}.extension-month-row{display:flex;align-items:end;gap:12px;max-width:420px;}.extension-month-row .field-label{flex:1;}
.extension-insurance-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;}
@media(max-width:600px){.extension-source-details,.extension-insurance-fields{grid-template-columns:1fr;}}
</style>
