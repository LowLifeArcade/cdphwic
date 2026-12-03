import type {DistributorSnapshot} from './distributors';
import type {DamageImage} from './shipmentEvidence';
import type {BreastfeedingStatus} from './breastfeeding';
import type {RequestShipping} from './shipping';
export type UserRole = 'admin' | 'member';
export type MemberType = 'internal' | 'agency';
export type RequestStatus =
    | 'incomplete'
    | 'unopened'
    | 'opened'
    | 'pending'
    | 'in_progress'
    | 'needs_info'
    | 'approved'
    | 'shipped'
    | 'complete'
    | 'damaged'
    | 'missing'
    | 'denied';
export type RequestScope = 'all' | 'mine';
export type ProductCoverage = 'wic' | 'medical';
export type ProductForm = 'powder' | 'concentrate' | 'ready-to-feed';
export type ShipmentIssueEventAction = 'report'|'update'|'respond'|'resolve'|'resolve-received'|'reopen';
export interface ShipmentIssueEvent {id:string;action:ShipmentIssueEventAction;actorSide:'agency'|'reviewer';issueType:'damaged'|'missing'|'incomplete';createdAt:string;details?:string}

export interface SessionUser {
    id: number;
    name: string;
    email?: string;
    phone?: string;
    additionalInfo?: string;
    role: UserRole;
    memberType: MemberType;
    agencyId?: number;
    agencyMemberId?: number;
    internalMemberId?: number;
    handledAgencyIds?: number[];
    handledRepIds?: number[];
    preferredInternalMemberId?: number;
}

export interface RequestedFormula {
    productName: string;
    productForm: ProductForm;
    ouncesPrescribed: number;
    readyToFeedJustification?: string;
    flavor?: string;
    otherFormulaName?: string;
}

export interface RequestRecord {
    shipping?: RequestShipping;
    openedAt?: string;
    revision?: number;
    submissionId?: string;
    requestedFormulas?: RequestedFormula[];
    id: number;
    agencyId: number;
    agencyMemberId: number;
    assignedInternalMemberId?: number;
    participantFamilyId?: number;
    participantName: string;
    participantFirstName?: string;
    participantLastName?: string;
    participantDob?: string;
    productId?: number;
    productName: string;
    productForm?: ProductForm;
    category?: 'standard' | 'exempt' | 'nutritional';
    status: RequestStatus;
    submissionDate?: string;
    approvalDate?: string;
    approvedByName?: string;
    denialDate?: string;
    eta?: string;
    shippedAt?: string;
    unitsRequested?: number;
    ouncesPrescribed?: number;
    durationMonths?: number;
    wicIndividualId?: string;
    benefitsStartDate?: string;
    doctorPrintedName?: string;
    doctorHasSignedOff?: boolean;
    doctorSignature?: string;
    doctorOfficeName?: string;
    doctorOfficeAddress?: string;
    doctorOfficePhone?: string;
    prescriptionAttachment?: {
        storageKey: string;
        fileName: string;
        contentType: string;
        size: number;
    };
    prescriptionSignedDate?: string;
    medicalStatus?: 'yes' | 'no' | 'pending';
    mediCalStatus?: 'Denied' | 'Pending PA' | 'Product Not Covered';
    diagnosis?: string;
    wicFoodRestrictions?: 'under-6-months' | 'none' | 'restricted' | 'not-indicated';
    wicFoodRestrictionDetails?: string;
    wicStaffFoodRestrictions?: 'none' | 'restricted';
    wicNutritionStaffNotes?: string;
    wicNutritionStaffName?: string;
    formulaFlavor?: string;
    comments?: string;
    internalComments?: string;
    trackingNumber?: string;
    shipmentDrafts?: RequestRecord['shipments'];
    anticipatedShipmentCount?: number;
    pendingSpecialOrders?: Array<{formulaKey:string;units:number;cases:number;looseUnits:number;unitsPerCase:number}>;
    deletedShipments?: Array<{shipment:NonNullable<RequestRecord['shipments']>[number];draft?:NonNullable<RequestRecord['shipments']>[number];deletedAt:string;deletedBy:number}>;
    shipments?: Array<{
        shipmentId?: string;
        shipmentFormula?:import('./shipmentFormulas').ShipmentFormula;
        fulfillmentType?:'standard'|'special';
        fulfillmentType?:'standard'|'special';
        shipmentSource?:'distributor'|'agency';
        sourceAgencyId?:number;
        sourceAgencyName?:string;
        sourceClinicId?:string;
        sourceClinicName?:string;
        sourceClinicAddress?:import('./shipping').ClinicAddress;
        sourceLotId?:string;
        transferId?:string;
        transferStatus?:'reserved'|'shipped'|'received';
        unitsToTransfer?:number;
        transferEtaSentAt?:string;
        transferStockConfirmedAt?:string;
        transferLabelCount?:number;
        transferQuantity?:number;
        transferFormulaName?:string;
        transferForm?:string;
        transferFlavor?:string;
        transferExpiration?:string;
        eta: string;
        casesShipped: number;
        supplier?: string;
        distributorId?:string;
        distributorPolicy?:DistributorSnapshot;
        policyHistory?:Array<{policy?:DistributorSnapshot;changedAt:string;changedBy:number;reason:string}>;
        looseUnitsShipped?:number;
        replacementBasis?:'units'|'cases';
        replacementIssueId?:string;
        unitsPerCase?: number;
        receivedUnits?: number;
        damagedUnits?: number;
        etaSentAt?: string;
        dispatched?: boolean;
        receivedAt?: string;
        receiptConfirmed?: boolean;
        receiptMode?: 'simple'|'quantity';
        receivedBy?: number;
        replacementFor?: number;
        replacedAt?: string;
        replacedBy?: number;
        replacementClosureNote?: string;
        receivedCases?: number;
        dispositions?: Array<{kind:'returned'|'destroyed';cases:number;looseUnits?:number;units?:number;damagedUnits?:number;notes:string;recordedAt:string;recordedBy:number}>;
        receiptCountHistory?: Array<{cases:number;looseUnits?:number;units?:number;damagedUnits?:number;unitsPerCase?:number;notes:string;recordedAt:string;recordedBy:number}>;
        deletedIssues?: Array<{issue:NonNullable<NonNullable<RequestRecord['shipments']>[number]['issue']>;deletedAt:string;deletedBy:number}>;
        issue?: {id?:string;labelsSent?:{date:string;reference:string;recordedAt:string;recordedBy:number};images?:DamageImage[];source?:'receipt-quantity'|'receipt-confirmation';type:'damaged'|'missing'|'incomplete';notes:string;reportedAt:string;reportedBy:number;resubmissionOpen?:boolean;resubmissionOpenedAt?:string;resubmissionOpenedBy?:number;resubmissionReadAt?:string;resubmissionReadBy?:number;resolvedAt?:string;resolvedBy?:number;updatedAt?:string;updatedBy?:number;reopenedAt?:string;reopenedBy?:number;responses?:Array<{notes:string;createdAt:string;createdBy:number;senderType?:'agency'|'reviewer'}>;events?:ShipmentIssueEvent[]};
        carrier: 'fedex' | 'dhl' | 'ups' | 'agency' | 'gso';
        trackingNumbers: string[];
    }>;
    trackingNumbers?: Array<{ number: string; carrier: 'fedex' | 'dhl' | 'ups' | 'agency' | 'gso' }>;
    deliveryStatus?: string;
    specialOrder?: boolean;
    formulaOrders?: import('./formulaOrders').FormulaOrder[];
    approved?: boolean;
    unitsIssued?: number;
    benefitIssuanceStartMonth?: string;
    benefitIssuanceEndMonth?: string;
    formulaAuthorizations?: import('./formulaAuthorizations').FormulaAuthorization[];
    benefitIssuances?: Array<{ month: string; quantity: number }>;
    benefitMonthsRequested?: string[];
    approvedCases?: number;
    originalApprovedCases?: number;
    approvedMonths?: number;
    casesOrdered?: number;
    expectedSurplus?: number;
    expectedSurplusUnit?: 'units' | 'cases';
    agencyUnitsOnHand?: number;
    agencyUnitsOnHandUnit?: 'units' | 'cases';
    surplusItems?: Array<{ productName: string; productForm?: ProductForm; flavor?: string; packaging?:string; units: number; expirationDate: string; clinicId?:string }>;
    staffNotes?: string;
    denialReason?: string;
    moreInfoRequests?: Array<{id:string;notes:string;requestedAt:string;requestedBy:number;statusBeforeRequest?:RequestStatus;deletionLocked?:boolean;readAt?:string;readBy?:number;responses?:Array<{id:string;notes:string;respondedAt:string;respondedBy:number;respondedAs?:'agency'|'reviewer';attachments?:Array<{id:string;storageKey:string;fileName:string;contentType:string;size:number;uploadedAt:string;uploadedBy:number}>;editedAt?:string;editedBy?:number;noteHistory?:Array<{notes:string;changedAt:string;changedBy:number}>;readAt?:string;readBy?:number}>;editedAt?:string;editedBy?:number;deletedAt?:string;deletedBy?:number;noteHistory?:Array<{notes:string;changedAt:string;changedBy:number}>;originalSurplusItems?:RequestRecord['surplusItems'];resubmissionOpen?:boolean;resubmissionOpenedAt?:string;resubmissionOpenedBy?:number;resubmissionReadAt?:string;resubmissionReadBy?:number;resolvedAt?:string;resolvedBy?:number;resubmittedAt?:string;resubmittedBy?:number}>;
    authorizationVersions?: Array<{id:string;sentAt:string;shipmentIndex:number;record:RequestRecord}>;
    nextSteps?: string;
    repNotes?: string;
    agencyConfirmationAlertedAt?: string;
    receivedStatus?: 'shipped' | 'received' | 'damaged' | 'missing' | 'incomplete';
    receivedPhotos?: string[];
    replacementRequested?: boolean;
    requestKind?: 'new' | 'extension';
    documentationExtensionSourceRequestId?: number;
    documentationExtensionOperationId?: string;
    documentationExtensionNote?: string;
    documentationExtensionOfferWindow?: { eligibleFrom: string; eligibleThrough: string };
    documentationExtensionSubmittedLate?: boolean;
    documentationExtensionOffer?: { enabled: boolean; updatedAt: string; updatedBy: number; eligibleFrom?: string; eligibleThrough?: string };
    breastfeedingStatus?: BreastfeedingStatus | '';
    breastfeedingDiscontinuedDate?: string;
    dateGivenToReview?: string;
    dateOrdered?: string;
    company?: string;
    genericFields?: Record<string, string>;
}

export interface AgencyRecord {
    id: number;
    name: string;
    shippingAddress: string;
    city: string;
    state: string;
    postalCode: string;
    preferredInternalMemberId?: number;
}

export interface AgencyMemberRecord {
    id: number;
    agencyId: number;
    name: string;
    email: string;
    phone?: string;
    preferredInternalMemberId?: number;
}

export interface InternalMemberRecord {
    id: number;
    name: string;
    email: string;
    handledAgencyIds: number[];
    handledRepIds: number[];
}

export interface ProductRecord {
    active?: boolean;
    flavor?: string;
    formulaDescription?: string;
    manufacturer?: string;
    mcKessonPo?: string;
    mcKessonPrice?: number;
    coveredByMediCal?: boolean;
    fdaClass?: string;
    wicClass?: string;
    st?: string;
    infantToddler?: string;
    packaging?: string;
    id: number;
    productId: string;
    productCode: string;
    name: string;
    form: ProductForm | 'other' | '';
    category: 'standard' | 'exempt' | 'nutritional';
    unitsPerCase?: number;
    yield?: number;
    coverage: ProductCoverage[];
    poPrice?: number;
    casesApproved?: number;
    casesUsed?: number;
    casesRemaining?: number;
    dollarsApproved?: number;
    dollarsUsed?: number;
    dollarsRemaining?: number;
    unitPrice?: number;
    supplierReference?: string;
    genericFields?: Record<string, string>;
}

export interface ParticipantRecord {
    familyId: number;
    name: string;
    dob: string;
    benefitsCycleDate: string;
    medicalStatus: 'yes' | 'no' | 'pending';
}

export interface SummaryRecord {
    unitsByProduct: Array<{ label: string; value: number }>;
    topFormulas: Array<{ label: string; value: number }>;
    requestsByAgency: Array<{ label: string; value: number }>;
    monthlyCases: number;
    monthlyCapacity: number;
    averageUnitsPerMonth: number;
    masterLogByMonth?: Array<{ label: string; value: number }>;
}

export interface MasterLogRow {
    dateSentToState: string;
    processedBy: string;
    localAgency: string;
    contact: string;
    phoneNumber: string;
    requestKind: string;
    participant: string;
    familyId: string;
    dob: string;
    participantAgeOnDateSent: string;
    formulaRequested: string;
    diagnosis: string;
    mediCalStatus: string;
    company: string;
    dateGivenToReview: string;
    dateOrdered: string;
    status: string;
    monthlyUnits: Record<string, number>;
}

export interface McKessonLogRecord {
    orderDate: string;
    line: string;
    formula: string;
    poPrice: number;
    cases: number;
    amount: number;
    creditNotes: string;
    orderNumber: string;
    invoiceDate: string;
    invoiceNumber: string;
    participant: string;
    localAgency: string;
    address: string;
    analyst: string;
}
