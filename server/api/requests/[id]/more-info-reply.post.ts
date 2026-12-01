import {canSeeAgency,isReviewer} from '../../../../shared/surplus';
import {submittedRequest,replyToMoreInfo} from '../../../utils/submittedRequests';
import {getSessionFromHeaders} from '../../../utils/session';
import {storePrescriptionAttachment} from '../../../utils/prescriptionStorage';
import {updateRequestRecord} from '../../../utils/requestStore';

export default defineEventHandler(async event=>{
 const env=event.context.cloudflare?.env as Partial<Env>|undefined;
 if(!env?.CDPHWIC||!env.PRESCRIPTIONS||!env.ENV)throw createError({statusCode:503,statusMessage:'Request document storage is unavailable.'});
 const user=getSessionFromHeaders({'x-demo-user':getHeader(event,'x-demo-user')});
 if(user.memberType!=='agency'||isReviewer(user))throw createError({statusCode:403,statusMessage:'Only a Local Agency can upload documents to a Request More Info reply.'});
 const id=Number(getRouterParam(event,'id'));
 const previous=await submittedRequest(env.CDPHWIC,id,user);
 if(!previous||!canSeeAgency(user,previous.agencyId))throw createError({statusCode:404,statusMessage:'Request not found.'});
 const parts=await readMultipartFormData(event);
 const value=(name:string)=>parts?.find(part=>part.name===name)?.data;
 const noteIdBytes=value('noteId'),notesBytes=value('notes'),revisionBytes=value('revision');
 const noteId=noteIdBytes?new TextDecoder().decode(noteIdBytes):'';
 const notes=notesBytes?new TextDecoder().decode(notesBytes):'';
 const revisionText=revisionBytes?new TextDecoder().decode(revisionBytes):'';
 const revision=Number(revisionText);
 const files=(parts??[]).filter(part=>part.name==='file'&&part.data?.byteLength);
 if(!noteId||!Number.isSafeInteger(revision)||!files.length||files.length>5)throw createError({statusCode:400,statusMessage:'Attach 1 to 5 PDF or image files and select a Request More Info message.'});
 const uploaded:Array<{id:string;storageKey:string;fileName:string;contentType:string;size:number;uploadedAt:string;uploadedBy:number}>=[];
 try{
  for(const file of files){
   const saved=await storePrescriptionAttachment(env.PRESCRIPTIONS,env.ENV,id,{data:file.data,filename:file.filename,type:file.type});
   uploaded.push({id:crypto.randomUUID(),storageKey:saved.key,fileName:saved.fileName,contentType:saved.contentType,size:saved.size,uploadedAt:new Date().toISOString(),uploadedBy:user.id});
  }
  const request=await replyToMoreInfo(env.CDPHWIC,previous,user,{noteId,notes},revision,uploaded);
  updateRequestRecord(id,request);
  return {request};
 }catch(error){
  await Promise.all(uploaded.map(file=>env.PRESCRIPTIONS!.delete(file.storageKey).catch(()=>undefined)));
  const failure=error as {statusCode?:number;statusMessage?:string;message?:string};
  throw createError({statusCode:failure.statusCode??400,statusMessage:failure.statusMessage??failure.message??'Files could not be uploaded.'});
 }
});
