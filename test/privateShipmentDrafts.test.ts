import {expect,it,vi} from 'vitest';
import type {RequestRecord} from '../shared/domain';
vi.stubGlobal('defineNitroPlugin',(plugin:any)=>plugin);
vi.stubGlobal('getHeader',(event:any)=>event.identity);
const {default:plugin}=await import('../server/plugins/privateShipmentDrafts');
it('normalizes legacy conversation senders while stripping private shipment drafts for agencies',async()=>{
 let beforeResponse:(event:any,response:any)=>void=()=>{};
 plugin({hooks:{hook:(_name:string,handler:any)=>{beforeResponse=handler;}}} as any);
 const request={id:1,agencyId:10,agencyMemberId:100,participantName:'Synthetic',productName:'Formula',status:'needs_info',moreInfoRequests:[{id:'note',notes:'Question',requestedAt:'2026-10-01',requestedBy:3,responses:[{id:'response',notes:'Staff reply',respondedAt:'2026-10-02',respondedBy:3}]}],shipmentDrafts:[{eta:'',casesShipped:0,carrier:'ups',trackingNumbers:[]}]} as unknown as RequestRecord;
 const response={body:{request}};const event={path:'/api/requests/1',node:{req:{headers:{'x-demo-user':'agency'}}}};beforeResponse(event,response);
 expect(response.body.request.moreInfoRequests?.[0]?.responses?.[0]?.respondedAs).toBe('reviewer');
 expect(response.body.request).not.toHaveProperty('shipmentDrafts');
});
