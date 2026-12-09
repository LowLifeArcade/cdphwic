import type {RequestRecord} from './domain';
import {participantNames,requestFormulas,submissionDateOnly} from './requestPresentation';

type CompleteRequestPdfNameInput=Partial<RequestRecord>;

export function completeRequestPdfFilename(request:CompleteRequestPdfNameInput):string{
 const participant=participantNames(request);
 const formulas=requestFormulas(request).map(formula=>formula.otherFormulaName?.trim()||formula.productName?.trim()||'').filter(Boolean);
 const raw=[participant.first,participant.last,formulas.join(' + ')||'Formula',submissionDateOnly(request.submissionDate)||'Unknown Date'].filter(Boolean).join(' ');
 const safe=raw.replace(/[<>:"/\\|?*\u0000-\u001F]/g,'-').replace(/\s+/g,' ').replace(/[. ]+$/g,'').trim();
 return `${safe||'Request'}.pdf`;
}
