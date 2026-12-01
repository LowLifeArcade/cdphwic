import {canSeeAgency} from '../../../../../shared/surplus';
import {submittedRequest} from '../../../../utils/submittedRequests';
import {getSessionFromHeaders} from '../../../../utils/session';

export default defineEventHandler(async event=>{
 const env=event.context.cloudflare?.env as Partial<Env>|undefined;
 if(!env?.CDPHWIC||!env.PRESCRIPTIONS)throw createError({statusCode:503,statusMessage:'Request document storage is unavailable.'});
 const user=getSessionFromHeaders({'x-demo-user':getHeader(event,'x-demo-user')});
 const request=await submittedRequest(env.CDPHWIC,Number(getRouterParam(event,'id')),user);
 if(!request||!canSeeAgency(user,request.agencyId))throw createError({statusCode:404,statusMessage:'Request not found.'});
 const attachment=request.moreInfoRequests?.filter(note=>!note.deletedAt).flatMap(note=>note.responses??[]).flatMap(response=>response.attachments??[]).find(file=>file.id===getRouterParam(event,'attachmentId'));
 if(!attachment)throw createError({statusCode:404,statusMessage:'Request document not found.'});
 const object=await env.PRESCRIPTIONS.get(attachment.storageKey);
 if(!object?.body)throw createError({statusCode:404,statusMessage:'Request document not found.'});
 setResponseHeader(event,'content-type',attachment.contentType);
 setResponseHeader(event,'content-disposition',`inline; filename="${attachment.fileName.replace(/[^a-zA-Z0-9._-]/g,'-')}"`);
 setResponseHeader(event,'cache-control','private, no-store');
 return object.body;
});
