import {expect,it,vi} from 'vitest';
import {surplusDb} from './helpers/surplusDb';
import {ensureSubmittedRequest} from '../server/utils/submittedRequests';
import {getDemoUser} from '../server/utils/session';

vi.mock('h3',async importOriginal=>{
 const actual=await importOriginal<typeof import('h3')>();
 return {...actual,defineEventHandler:(handler:unknown)=>handler,readBody:async(event:any)=>event.body,createError:(details:any)=>Object.assign(new Error(details.statusMessage),details)};
});
vi.mock('../server/utils/surplusContext',()=>({surplusContext:(event:any)=>({db:event.db,user:event.user})}));
vi.stubGlobal('useRuntimeConfig',()=>({public:{medicalDocumentationExtensions:false}}));
const {default:markNoticeRead}=await import('../server/api/surplus/notices.post');
const {default:notificationHistory}=await import('../server/api/surplus/notices/history.get');

it('archives a shipment issue notice on read and returns it in history with its request',async()=>{
 const {db}=surplusDb();
 const user=getDemoUser('internal');
 const request=await ensureSubmittedRequest(db,{id:9988,submissionId:'shipment-issue-notice-history',agencyId:10,agencyMemberId:100,participantName:'History Test',productName:'Fortini',status:'shipped',shipments:[{shipmentId:'shipment-1',eta:'2026-12-03',casesShipped:1,carrier:'ups',trackingNumbers:['TRACK-1'],issue:{type:'damaged',notes:'Crushed case',reportedAt:'2026-12-01T10:00:00Z',reportedBy:100,events:[{id:'event-1',action:'report',actorSide:'agency',issueType:'damaged',createdAt:'2026-12-01T10:00:00Z'}]}}]});
 const noticeId=`shipment-issue:${request.id}:event-1`;
 const event={db,user,body:{noticeId},context:{cloudflare:{env:{CDPHWIC:db}}}};
 await markNoticeRead(event as never);
 const history=await notificationHistory(event as never);
 expect(history.notifications).toHaveLength(1);
 expect(history.notifications[0]).toMatchObject({id:noticeId,kind:'shipment-issue',requestId:request.id});
 expect(history.notifications[0]!.title).toContain('Shipment Issue Update');
 expect(history.notifications[0]!.message).toContain('Details: Crushed case');
 expect((await db.prepare('SELECT notice_id FROM surplus_notice_reads WHERE user_id=?').bind(user.id).all()).results).toEqual([{notice_id:noticeId}]);
});
