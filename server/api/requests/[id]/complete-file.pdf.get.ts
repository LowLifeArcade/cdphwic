import {canSeeAgency} from '../../../../shared/surplus';
import {completeRequestPdfFilename} from '../../../../shared/completeRequestPdf';
import {canGenerateAuthorizationForm} from '../../../../shared/requestOperations';
import {submittedRequest} from '../../../utils/submittedRequests';
import {getSessionFromHeaders} from '../../../utils/session';
import {mergeRequestDocumentsPdf,orderCompleteRequestPdfSources,type RequestPdfSource} from '../../../utils/completeRequestPdf';
import {createAuthorizationFormPdf} from '../../../utils/authorizationForm';
import {listProducts} from '../../../utils/productRepository';
import {SEED_AGENCIES,SEED_MEMBERS,SEED_PRODUCTS} from '../../../data/seed';

type RequestPdfReference=Pick<RequestPdfSource,'fileName'|'contentType'>&{storageKey:string};

export default defineEventHandler(async event=>{
 const env=event.context.cloudflare?.env as Partial<Env>|undefined;
 if(!env?.CDPHWIC||!env.PRESCRIPTIONS)throw createError({statusCode:503,statusMessage:'Request document storage is unavailable.'});
 const user=getSessionFromHeaders({'x-demo-user':getHeader(event,'x-demo-user')});
 const request=await submittedRequest(env.CDPHWIC,Number(getRouterParam(event,'id')),user);
 if(!request||!canSeeAgency(user,request.agencyId))throw createError({statusCode:404,statusMessage:'Request not found.'});
 const references:RequestPdfReference[]=[];
 if(request.prescriptionAttachment)references.push({fileName:request.prescriptionAttachment.fileName,contentType:request.prescriptionAttachment.contentType,storageKey:request.prescriptionAttachment.storageKey});
 for(const note of request.moreInfoRequests??[])if(!note.deletedAt)for(const response of note.responses??[])for(const attachment of response.attachments??[])references.push({fileName:attachment.fileName,contentType:attachment.contentType,storageKey:attachment.storageKey});
 const documentSources:RequestPdfSource[]=[];
 for(const reference of references){
  const object=await env.PRESCRIPTIONS.get(reference.storageKey);
  if(!object)throw createError({statusCode:404,statusMessage:`Request document ${reference.fileName} is unavailable.`});
  const data=new Uint8Array(await object.arrayBuffer());
  documentSources.push({fileName:reference.fileName,contentType:reference.contentType,data});
 }
 let authorizationSource:RequestPdfSource|undefined;
if(canGenerateAuthorizationForm(request)){
  const agency=SEED_AGENCIES.find(item=>item.id===request.agencyId),rep=SEED_MEMBERS.find(item=>item.id===request.agencyMemberId);
  const products=env.CDPHWIC?await listProducts(env.CDPHWIC,{includeInactive:true}):SEED_PRODUCTS;
  authorizationSource={fileName:`authorization-form-${request.id}.pdf`,contentType:'application/pdf',data:await createAuthorizationFormPdf(request,agency,rep,'authorization',products)};
 }
 const sources=orderCompleteRequestPdfSources(authorizationSource,documentSources);
 if(!sources.length)throw createError({statusCode:404,statusMessage:'There are no request documents to combine.'});
 let pdf:Uint8Array;
 try{pdf=await mergeRequestDocumentsPdf(sources);}catch(error){throw createError({statusCode:422,statusMessage:(error as Error).message||'The request documents could not be combined.'});}
 setResponseHeader(event,'content-type','application/pdf');
 setResponseHeader(event,'content-disposition',`attachment; filename="${completeRequestPdfFilename(request)}"`);
 setResponseHeader(event,'cache-control','private, no-store');
 return pdf;
});
