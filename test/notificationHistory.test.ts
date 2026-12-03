import {expect,it} from 'vitest';
import {archiveNotification} from '../shared/notificationHistory';

it('archives shipment issue notices with a useful title and request link target',()=>{
 expect(archiveNotification({id:'shipment-issue:42:event-1',kind:'shipment-issue',formula_label:'Fortini',request_id:42})).toEqual({
  id:'shipment-issue:42:event-1',
  kind:'shipment-issue',
  title:'Shipment Issue Update · Fortini',
  message:'A shipment issue was reported, updated, or resolved.',
  requestId:42,
  transferId:undefined,
 });
});
