import type { RequestRecord } from './domain';

export interface DocumentationExtensionEvaluation {
    durationMonths: number;
    usedMonths: number;
    remainingMonths: number;
    ageOutMonth?: string;
    ageOutDate?: string;
    error: string;
}

export type DocumentationExtensionOfferState = 'upcoming' | 'open' | 'late' | 'expired' | 'inactive';
type DocumentationExtensionOffer = NonNullable<RequestRecord['documentationExtensionOffer']>;

export function isValidDocumentationExtensionDate(value: string | undefined): value is string {
    if (!value || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidDocumentationExtensionOfferWindow(eligibleFrom: string | undefined, eligibleThrough: string | undefined): boolean {
    return isValidDocumentationExtensionDate(eligibleFrom) && isValidDocumentationExtensionDate(eligibleThrough) && eligibleFrom <= eligibleThrough;
}

export function documentationExtensionOfferState(offer: DocumentationExtensionOffer | undefined, today: string): DocumentationExtensionOfferState {
    if (!offer?.enabled || !isValidDocumentationExtensionOfferWindow(offer.eligibleFrom, offer.eligibleThrough)
        || !isValidDocumentationExtensionDate(today)) return 'inactive';
    if (today < offer.eligibleFrom) return 'upcoming';
    if (today <= offer.eligibleThrough) return 'open';
    const graceEnd = new Date(`${offer.eligibleThrough}T00:00:00Z`);
    graceEnd.setUTCDate(graceEnd.getUTCDate() + 5);
    return today <= graceEnd.toISOString().slice(0, 10) ? 'late' : 'expired';
}

export function documentationExtensionSubmissionAllowed(offer: DocumentationExtensionOffer | undefined, today: string): boolean {
    const state = documentationExtensionOfferState(offer, today);
    return state === 'open' || state === 'late';
}

function monthOf(value: string | undefined): string | undefined {
    return value && /^\d{4}-(0[1-9]|1[0-2])/.test(value) ? value.slice(0, 7) : undefined;
}

function fifthBirthday(dob: string | undefined): string | undefined {
    if (!dob || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(dob)) return undefined;
    const [year, month, day] = dob.split('-').map(Number);
    const date = new Date(Date.UTC(year!, month! - 1, day!));
    if (date.toISOString().slice(0, 10) !== dob) return undefined;
    const fifthYear = year! + 5;
    const fifthDay = Math.min(day!, new Date(Date.UTC(fifthYear, month!, 0)).getUTCDate());
    return `${fifthYear}-${String(month).padStart(2, '0')}-${String(fifthDay).padStart(2, '0')}`;
}

export function documentationExtensionAuthorizedMonths(request:RequestRecord):string[] {
    const issuanceRows=[...(request.benefitIssuances??[]),...(request.formulaAuthorizations??[]).flatMap(formula=>formula.benefitIssuances??[])];
    return issuanceRows
        .filter(row => Number.isFinite(row.quantity) && row.quantity > 0 && !!monthOf(row.month))
        .map(row => row.month.slice(0, 7));
}

export function documentationExtensionSuggestedStartDate(source:RequestRecord,linkedExtensions:RequestRecord[],fallbackDate:string):string {
    const reserved=linkedExtensions.filter(request=>request.requestKind==='extension'&&request.status!=='denied').flatMap(request=>request.benefitMonthsRequested??[]).filter(month=>/^\d{4}-(0[1-9]|1[0-2])$/.test(month));
    const months=[...documentationExtensionAuthorizedMonths(source),...linkedExtensions.flatMap(documentationExtensionAuthorizedMonths),...reserved].sort();
    if(months.length){const [year,month]=months.at(-1)!.split('-').map(Number);return new Date(Date.UTC(year!,month!,1)).toISOString().slice(0,10);}
    const start=source.benefitsStartDate;
    return start&&/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(start)?start:fallbackDate;
}

export function evaluateDocumentationExtension(
    source: RequestRecord,
    linkedExtensions: RequestRecord[],
    benefitsStartDate: string,
    requestedMonths: string[],
): DocumentationExtensionEvaluation {
    const durationMonths = Number(source.durationMonths);
    const reservedExtensionMonths=linkedExtensions
        .filter(request=>request.requestKind==='extension'&&request.status!=='denied')
        .flatMap(request=>request.benefitMonthsRequested??[])
        .filter(month=>/^\d{4}-(0[1-9]|1[0-2])$/.test(month));
    const used = new Set([...documentationExtensionAuthorizedMonths(source),...linkedExtensions.flatMap(documentationExtensionAuthorizedMonths),...reservedExtensionMonths]);
    const remainingMonths = Math.max(0, Math.min(6, durationMonths) - used.size);
    const ageOutDate=fifthBirthday(source.participantDob);
    const result: DocumentationExtensionEvaluation = {
        durationMonths, usedMonths: used.size, remainingMonths,
        ageOutDate,ageOutMonth:ageOutDate?.slice(0,7), error: '',
    };
    if (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 6) {
        result.error = 'Medical documentation duration must be between 1 and 6 months.';
        return result;
    }
    if(!result.ageOutDate){
        result.error='Enter a valid participant Date of Birth before requesting an extension.';
        return result;
    }
    const startMonth = monthOf(benefitsStartDate);
    if (!startMonth || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(benefitsStartDate)) {
        result.error = 'Enter a valid Benefits Start Date.';
        return result;
    }
    const startDate = new Date(`${benefitsStartDate}T00:00:00Z`);
    if (startDate.toISOString().slice(0, 10) !== benefitsStartDate) {
        result.error = 'Enter a valid Benefits Start Date.';
        return result;
    }
    if (result.ageOutDate && benefitsStartDate > result.ageOutDate) {
        result.error = 'The participant has aged out before the Benefits Start Date.';
        return result;
    }
    if (!Array.isArray(requestedMonths) || requestedMonths.length === 0 || requestedMonths.length > 3
        || new Set(requestedMonths).size !== requestedMonths.length
        || requestedMonths.some(month => !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))) {
        result.error = 'Select 1 to 3 distinct Benefit Months Requested.';
        return result;
    }
    const months = [...requestedMonths].sort();
    if (months[0]! < startMonth) {
        result.error = 'Benefit months cannot begin before the Benefits Start Date month.';
        return result;
    }
    if(months.some(month=>used.has(month))){
        result.error='One or more requested benefit months have already been used or reserved.';
        return result;
    }
    if (result.ageOutMonth && months.some(month => month > result.ageOutMonth!)) {
        result.error = 'Benefit months cannot extend beyond the participant’s fifth birthday month.';
        return result;
    }
    if (remainingMonths <= 0 || months.length > remainingMonths) {
        result.error = `Only ${remainingMonths} documentation month${remainingMonths === 1 ? '' : 's'} remain.`;
    }
    return result;
}

export function documentationExtensionOfferAvailable(source:RequestRecord,linkedExtensions:RequestRecord[],fallbackDate:string):boolean {
    const durationMonths=Number(source.durationMonths);
    if(!source.documentationExtensionOffer?.enabled
        ||!isValidDocumentationExtensionOfferWindow(source.documentationExtensionOffer.eligibleFrom,source.documentationExtensionOffer.eligibleThrough)
        ||!source.prescriptionAttachment
        ||source.requestKind==='extension'
        ||source.documentationExtensionSourceRequestId
        ||!Number.isInteger(durationMonths)
        ||durationMonths<1
        ||durationMonths>6
        ||!source.participantDob)return false;
    const suggestedStartDate=documentationExtensionSuggestedStartDate(source,linkedExtensions,fallbackDate);
    const policy=evaluateDocumentationExtension(source,linkedExtensions,suggestedStartDate,[]);
    const startDate=new Date(`${suggestedStartDate}T00:00:00Z`);
    const validStartDate=/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(suggestedStartDate)
        &&Number.isFinite(startDate.getTime())
        &&startDate.toISOString().slice(0,10)===suggestedStartDate;
    return policy.remainingMonths>0&&!!policy.ageOutDate&&validStartDate&&suggestedStartDate<=policy.ageOutDate;
}
