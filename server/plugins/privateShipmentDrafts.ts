import {getHeader} from 'h3';
import {getSessionFromHeaders} from '../utils/session';
import {isReviewer} from '../../shared/surplus';
import {withoutShipmentDrafts} from '../../shared/shipmentPublishing';
import {normalizeMoreInfoSenders} from '../utils/moreInfoPresentation';
// Apply to all request responses, including receipts, issue reports and evidence uploads.
export default defineNitroPlugin(nitro=>{
 nitro.hooks.hook('beforeResponse',(event,response)=>{
  if(!event.path.startsWith('/api/requests'))return;
  const user=getSessionFromHeaders({'x-demo-user':getHeader(event,'x-demo-user')});
  if(isReviewer(user)||!response.body||typeof response.body!=='object')return;
  const body=response.body as {request?:import('../../shared/domain').RequestRecord;requests?:import('../../shared/domain').RequestRecord[]};
  const present=(request:import('../../shared/domain').RequestRecord)=>normalizeMoreInfoSenders(isReviewer(user)?request:withoutShipmentDrafts(request));
  response.body={...body,...(body.request?{request:present(body.request)}:{}),...(body.requests?{requests:body.requests.map(present)}:{})};
 });
});
