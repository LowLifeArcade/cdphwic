<script setup lang="ts">
import type {RequestRecord} from '~/../shared/domain';
import {completeRequestPdfFilename} from '#shared/completeRequestPdf';
import {canGenerateAuthorizationForm} from '~/../shared/requestOperations';
const props=defineProps<{request:RequestRecord}>();
const identity=useState<'admin'|'agency'|'internal'>('demo-identity',()=> 'admin');
const open=ref(false),busy=ref(false),error=ref('');
const menuRoot=ref<HTMLElement>();
const attachments=computed(()=>props.request.moreInfoRequests?.filter(note=>!note.deletedAt).flatMap(note=>(note.responses??[]).flatMap(response=>(response.attachments??[]).map(file=>({file,sender:response.respondedAs==='reviewer'?'CDPH/WIC':'Local Agency'}))))??[]);
const authorizationAvailable=computed(()=>canGenerateAuthorizationForm(props.request));
const authorizationIncluded=authorizationAvailable;
const visible=computed(()=>!!props.request.prescriptionAttachment||attachments.value.length>0||authorizationIncluded.value);
function closeOnOutsideClick(event:MouseEvent){if(open.value&&!menuRoot.value?.contains(event.target as Node))open.value=false;}
function closeOnEscape(event:KeyboardEvent){if(event.key==='Escape')open.value=false;}
onMounted(()=>{document.addEventListener('click',closeOnOutsideClick,true);document.addEventListener('keydown',closeOnEscape);});
onBeforeUnmount(()=>{document.removeEventListener('click',closeOnOutsideClick,true);document.removeEventListener('keydown',closeOnEscape);});
async function download(url:string,fileName:string){
 busy.value=true;error.value='';
 try{
  const blob=await $fetch<Blob>(url,{headers:{'x-demo-user':identity.value},responseType:'blob'});
  const objectUrl=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=objectUrl;anchor.download=fileName;anchor.click();setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
 }catch(e){error.value=(e as {data?:{statusMessage?:string}}).data?.statusMessage??'The request document could not be downloaded.';}
 finally{busy.value=false;}
}
function downloadFile(file:{id:string;fileName:string}){return download(`/api/requests/${props.request.id}/more-info-attachments/${file.id}`,file.fileName);}
function downloadComplete(){return download(`/api/requests/${props.request.id}/complete-file.pdf`,completeRequestPdfFilename(props.request));}
</script>
<template>
  <div v-if="visible" ref="menuRoot" class="request-more-info-documents">
  <button type="button" class="attachment-toggle" title="View documentation" :aria-expanded="open" :aria-controls="`request-documents-${request.id}`" @click="open=!open"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg><span>Docs</span></button>
  <div v-if="open" :id="`request-documents-${request.id}`" class="request-document-menu">
   <strong>Documentation</strong>
   <button type="button" :disabled="busy" @click="downloadComplete">{{busy?'Preparing…':'Download Complete File (PDF)'}}</button>
   <button v-if="request.prescriptionAttachment" type="button" :disabled="busy" @click="download(`/api/requests/${request.id}/prescription`,request.prescriptionAttachment.fileName)">Rx · {{request.prescriptionAttachment.fileName}}</button>
   <button v-for="({file,sender},index) in attachments" :key="file.id" type="button" :disabled="busy" @click="downloadFile(file)">{{sender}} · {{file.fileName}}</button>
   <small v-if="authorizationIncluded">Authorization form is included in the complete PDF.</small>
   <p v-if="error" role="alert">{{error}}</p>
  </div>
 </div>
</template>
<style scoped>
.request-more-info-documents {position:relative;display:inline-flex;}
.request-document-menu {position:absolute;z-index:20;top:calc(100% + 6px);left:0;min-width:230px;max-width:min(340px,80vw);padding:10px;display:grid;gap:7px;background:var(--surface);border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 22px #0003;}
.request-document-menu button {text-align:left;overflow-wrap:anywhere;border:0;background:transparent;color:var(--text);padding:7px;border-radius:5px;cursor:pointer;font:inherit;}
.request-document-menu button:hover {background:var(--surface-raised);}
.request-document-menu small {color:var(--muted);}
.request-document-menu p {margin:0;color:var(--danger,#a42121);}
</style>
