import type {RequestRecord} from '../../shared/domain';
import {SEED_USERS} from '../data/seed';

const reviewerByUserId=new Map(SEED_USERS.map(user=>[user.id,user.role==='admin'||user.memberType==='internal']));

/** Resolve the sender side for current and legacy conversation responses. */
export function moreInfoResponseIsReviewer(response:{respondedAs?:'agency'|'reviewer';respondedBy:string}):boolean {
 if(response.respondedAs)return response.respondedAs==='reviewer';
 return reviewerByUserId.get(response.respondedBy)===true;
}

/** Fill in sender roles omitted by earlier versions of the conversation schema for response rendering. */
export function normalizeMoreInfoSenders<T extends Partial<RequestRecord>>(request:T):T {
 if(!request.moreInfoRequests)return request;
 return {...request,moreInfoRequests:request.moreInfoRequests.map(note=>({...note,responses:note.responses?.map(response=>{
  if(response.respondedAs)return response;
  const reviewer=reviewerByUserId.get(response.respondedBy);
  return reviewer===undefined?response:{...response,respondedAs:reviewer?'reviewer':'agency'};
 })}))} as T;
}
