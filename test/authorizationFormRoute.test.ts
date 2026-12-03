import {afterEach,expect,it,vi} from 'vitest';

const {createAuthorizationFormPdf,submittedRequest}=vi.hoisted(()=>({
 createAuthorizationFormPdf:vi.fn(async(request:any)=>new TextEncoder().encode(String(request.receiptMarker??''))),
 submittedRequest:vi.fn(),
}));

vi.mock('../server/utils/authorizationForm',()=>({createAuthorizationFormPdf}));
vi.mock('../server/utils/submittedRequests',()=>({submittedRequest}));
vi.mock('../server/utils/productRepository',()=>({listProducts:vi.fn(async()=>[])}));
vi.mock('../server/data/seed',()=>({SEED_PRODUCTS:[],SEED_AGENCIES:[],SEED_MEMBERS:[]}));
vi.mock('../server/utils/session',()=>({getSessionFromHeaders:vi.fn(()=>({role:'admin'}))}));
vi.mock('../shared/surplus',()=>({canSeeAgency:vi.fn(()=>true)}));
vi.mock('../shared/requestOperations',()=>({canGenerateAuthorizationForm:vi.fn(()=>true)}));
vi.mock('../server/utils/requestStore',()=>({getRequestById:vi.fn()}));

vi.stubGlobal('defineEventHandler',(handler:any)=>handler);
vi.stubGlobal('getHeader',()=>undefined);
vi.stubGlobal('getQuery',(event:any)=>event.query??{});
vi.stubGlobal('setResponseHeader',()=>undefined);
vi.stubGlobal('createError',(error:any)=>Object.assign(new Error(error.statusMessage),error));
const {default:authorizationForm}=await import('../server/api/requests/[id]/authorization-form.pdf.get');
afterEach(()=>vi.clearAllMocks());

function fixture(){
 const request={id:1000012,agencyId:10,agencyMemberId:100,receiptMarker:'latest receipt',authorizationVersions:[{id:'v1',record:{id:1000012,receiptMarker:'older snapshot'}}]};
 submittedRequest.mockResolvedValue(request);
 return {request,event:{context:{params:{id:'1000012'},cloudflare:{env:{CDPHWIC:{}}}},query:{},responseHeaders:{}} as any};
}

it('uses the current request and its latest receipt for the default form',async()=>{
 const {request,event}=fixture();
 await authorizationForm(event);
 expect(createAuthorizationFormPdf).toHaveBeenCalledWith(request,undefined,undefined,'authorization',[]);
});

it('keeps explicitly selected authorization versions historical',async()=>{
 const {request,event}=fixture();event.query.version='v1';
 await authorizationForm(event);
 expect(createAuthorizationFormPdf).toHaveBeenCalledWith(request.authorizationVersions[0].record,undefined,undefined,'authorization',[]);
});
