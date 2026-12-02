import {createDocumentationExtension} from '../../../features/requests/documentationExtensions';
import {documentationExtensionFeatureFlags} from '../../../../shared/featureFlags';
import {getSessionFromHeaders} from '../../../utils/session';

export default defineEventHandler(async(event)=>{
 const id=Number(getRouterParam(event,'id'));
 if(!Number.isSafeInteger(id)||id<=0)throw createError({statusCode:404,statusMessage:'Request not found.'});
 const user=getSessionFromHeaders({'x-demo-user':getHeader(event,'x-demo-user')});
 const db=(event.context.cloudflare?.env as Partial<Env>|undefined)?.CDPHWIC;
 if(!db)throw createError({statusCode:503,statusMessage:'Request database unavailable.'});
 return createDocumentationExtension(db,id,user,documentationExtensionFeatureFlags(useRuntimeConfig(event).public).medicalDocumentationExtensions,await readBody(event));
});
