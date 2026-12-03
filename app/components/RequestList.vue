<script setup lang="ts">
import {documentationExtensionFeatureFlags,shipmentFeatureFlags} from '~/../shared/featureFlags';
import {caseBalance,shipmentListSummary} from '~/../shared/shipmentCaseTracking';
import {localDate} from '~/../shared/surplus';
import {deliveryCategory,filterAndSortRequests,requestsInSection,type RequestListSection,type DeliveryFilter,type RequestTagFilter,type RequestListSort} from '~/../shared/requestListFilters';
import {formulaOrders,allFormulasSpecialOrder,hasFormulaAwaitingEta} from '~/../shared/formulaOrders';
import {fulfillmentProgress,hasSplitOrderAllocation} from '~/../shared/fulfillmentAllocations';
import {formatEtaDate,formatDisplayDate,formulaFormLabel} from '~/../shared/requestPresentation';
import {formatShippingAddress} from '~/../shared/shipping';
import {canEditSubmission,hasPendingMoreInfo} from '~/../shared/requestEditing';
import {documentationExtensionOfferAvailable,documentationExtensionOfferState} from '~/../shared/documentationExtensions';
import type { ProductRecord, RequestRecord } from '~/../shared/domain';
const props = defineProps<{ requests: RequestRecord[]; products: ProductRecord[] }>();
const identity = useState<'admin' | 'agency' | 'internal'>('demo-identity', () => 'admin');
const selected = ref<RequestRecord | null>(null);
const route=useRoute();

const openError=ref('');
const listToday=ref(localDate());
function shippingSummary(request:RequestRecord) {return shipmentListSummary(request,listToday.value);}
function agencyIssuancePending(request:RequestRecord){return identity.value==='agency'&&(request.approved===true||request.status==='approved')&&!request.formulaAuthorizations?.length;}
function specialOrderLabel(formula:ReturnType<typeof formulaOrders>[number]){return formula.specialOrderCases!==undefined&&formula.standardCases!==undefined&&formula.standardCases>0?`${formula.specialOrderCases} Special Order ${formula.specialOrderCases===1?'case':'cases'}`:'Special Order';}
function etaLabel(request:RequestRecord){
    const summary=shippingSummary(request);
    if(summary.nextEta)return formatEtaDate(summary.nextEta);
    const specialPending=(shipmentFeatures.splitOrderTypes||hasSplitOrderAllocation(request))&&fulfillmentProgress(request).some(row=>row.special.pending>0);
    if(specialPending&&!hasFormulaAwaitingEta(request,true))return 'Special order pending';
    if(request.status==='complete' && summary.total && !summary.awaiting)return 'All deliveries closed';
    if((request.approved===true||request.status==='approved') && hasFormulaAwaitingEta(request,true))return 'ETA pending';
    if(hasFormulaAwaitingEta(request))return '';
    return summary.total&&!summary.awaiting?'All deliveries closed':'';
}
const shipmentFeatures=shipmentFeatureFlags(useRuntimeConfig().public);
const documentationExtensionFeatures=documentationExtensionFeatureFlags(useRuntimeConfig().public);
function showSplitOrderProgress(request:RequestRecord){return shipmentFeatures.splitOrderTypes||hasSplitOrderAllocation(request);}
function needsCaseReview(request:RequestRecord) {if(!shipmentFeatures.caseReconciliation&&!shipmentFeatures.potentialOverDelivery)return false;const balance=caseBalance(request);return (shipmentFeatures.caseReconciliation&&(balance.excess>0||balance.needsApproval))||(shipmentFeatures.potentialOverDelivery&&balance.projectedExcess>0);}
const section = ref<RequestListSection>('active');
const showExtensionOffers=ref(false);
const activeRequests = computed(() => requestsInSection(props.requests, 'active'));
const completedRequests = computed(() => requestsInSection(props.requests, 'completed'));
const sectionRequests = computed(() => requestsInSection(props.requests, section.value));
const sectionTabs = computed(() => [
    {value: 'active' as const, label: 'Active', count: activeRequests.value.length},
    {value: 'completed' as const, label: 'Completed', count: completedRequests.value.length},
    {value: 'all' as const, label: 'All', count: props.requests.length},
]);
const extensionOffersTabVisible=computed(()=>identity.value==='agency'&&documentationExtensionFeatures.medicalDocumentationExtensions);
function onTabKeydown(event: KeyboardEvent, index: number) {
    let next: number;
    const tabCount=sectionTabs.value.length+(extensionOffersTabVisible.value?1:0);
    if (event.key === 'ArrowRight') next = (index + 1) % tabCount;
    else if (event.key === 'ArrowLeft') next = (index + tabCount - 1) % tabCount;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = sectionTabs.value.length - 1;
    else return;
    event.preventDefault();
    if(extensionOffersTabVisible.value&&next===sectionTabs.value.length)changeExtensionOffers();
    else changeSection(sectionTabs.value[next % sectionTabs.value.length]!.value);
    const tabs = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role=tab]');
    tabs?.[next]?.focus();
}
function changeSection(value: RequestListSection) { section.value = value; showExtensionOffers.value=false; selected.value = null; }
function changeExtensionOffers(){showExtensionOffers.value=true;selected.value=null;}
const deliveryFilter = ref<DeliveryFilter>('all');
const tagFilter = ref<RequestTagFilter>('all');
const sortBy = ref<RequestListSort>('submitted');
const participantSearchDraft = ref('');
const participantQuery = ref('');
function submitParticipantSearch() { participantQuery.value=participantSearchDraft.value; }
const visibleRequests = computed(()=>filterAndSortRequests(sectionRequests.value,deliveryFilter.value,tagFilter.value,sortBy.value,participantQuery.value));
const availableDocumentationExtensionOffers=computed(()=>{
    if(identity.value!=='agency'||!documentationExtensionFeatures.medicalDocumentationExtensions)return [];
    return props.requests.filter(request=>{
        const linkedExtensions=props.requests.filter(candidate=>candidate.documentationExtensionSourceRequestId===request.id);
        return documentationExtensionOfferAvailable(request,linkedExtensions,listToday.value);
    });
});
function extensionOfferProductSummary(request:RequestRecord){return formulaOrders(request).map(formula=>formula.productName).filter(Boolean).join(' · ')||request.productName;}
watch(identity,()=>{selected.value=null;});
const selectedIndex = computed(() => visibleRequests.value.findIndex((request) => request.id === selected.value?.id));
const previousRequest = computed(() => visibleRequests.value[selectedIndex.value - 1]);
const nextRequest = computed(() => selectedIndex.value < 0 ? undefined : visibleRequests.value[selectedIndex.value + 1]);
const { data: agencyData } = await useFetch('/api/agencies');
const agencies = computed(() => agencyData.value?.agencies ?? []);
const members = computed(() => agencyData.value?.members ?? []);

const selectedAgency = computed(() => agencies.value.find((agency) => agency.id === selected.value?.agencyId));
const selectedRep = computed(() => members.value.find((member) => member.id === selected.value?.agencyMemberId));

async function openRequest(request: RequestRecord) {
    if (request.status === 'incomplete') {
        await navigateTo(`/requests/new?draft=${request.id}`);
        return;
    }
    openError.value='';
    try {
        const result=await $fetch<{request:RequestRecord}>(`/api/requests/${request.id}`,{headers:{'x-demo-user':identity.value}});
        Object.assign(request,result.request);
        if(import.meta.client)window.dispatchEvent(new Event('request-messages-changed'));
    } catch {openError.value='The request could not be opened. Please refresh and try again.';return;}
    if (section.value !== 'all' && (request.status === 'complete') !== (section.value === 'completed')) {
        section.value=request.status === 'complete' ? 'completed' : 'active';
    }
    selected.value=request;
    if(import.meta.client&&['more-info','shipments'].some(section=>route.hash===`#${section}-${request.id}`)){await nextTick();document.getElementById(route.hash.slice(1))?.scrollIntoView({block:'start'});}
}
async function openMessageRequest(event:Event){const id=(event as CustomEvent<number>).detail;if(String(route.query.request)!==String(id))return;const request=props.requests.find(row=>row.id===id);if(request){await openRequest(request);await nextTick();document.getElementById(`more-info-${id}`)?.scrollIntoView({block:'start'});}}
async function openShipmentIssue(event:Event){const id=(event as CustomEvent<number>).detail;if(String(route.query.request)!==String(id))return;const request=props.requests.find(row=>row.id===id);if(request){await openRequest(request);await nextTick();document.getElementById(`shipments-${id}`)?.scrollIntoView({block:'start'});}}
onMounted(()=>window.addEventListener('open-request-message',openMessageRequest));
onBeforeUnmount(()=>window.removeEventListener('open-request-message',openMessageRequest));
onMounted(()=>window.addEventListener('open-shipment-issue',openShipmentIssue));
onBeforeUnmount(()=>window.removeEventListener('open-shipment-issue',openShipmentIssue));
watch([()=>route.query.request,()=>props.requests],async([id],[previousId])=>{const request=props.requests.find(r=>String(r.id)===String(id));if(!request)return;if(selected.value?.id===request.id && id===previousId){if(selected.value!==request)Object.assign(selected.value,request);}else await openRequest(request);},{immediate:true});
</script>

<template>
    <p v-if="openError" role="alert">{{openError}}</p>
    <div class="request-section-tabs" role="tablist" aria-label="Request views">
        <button v-for="(tab, index) in sectionTabs" :id="`request-tab-${tab.value}`" :key="tab.value"
            type="button" role="tab" :aria-selected="!showExtensionOffers && section === tab.value" aria-controls="request-list-panel"
            :tabindex="!showExtensionOffers && section === tab.value ? 0 : -1" @click="changeSection(tab.value)" @keydown="onTabKeydown($event, index)">
            {{ tab.label }} <span class="request-tab-count">{{ tab.count }}</span>
        </button>
        <button v-if="extensionOffersTabVisible" id="request-tab-extension-offers" type="button" role="tab" :aria-selected="showExtensionOffers" aria-controls="request-list-panel" :tabindex="showExtensionOffers?0:-1" @click="changeExtensionOffers" @keydown="onTabKeydown($event,sectionTabs.length)">Extension Offers <span class="request-tab-count">{{availableDocumentationExtensionOffers.length}}</span></button>
    </div>
    <section v-if="showExtensionOffers" id="request-list-panel" role="tabpanel" aria-labelledby="request-tab-extension-offers" class="documentation-extension-offers">
        <div class="documentation-extension-offers-heading">
            <h2 id="documentation-extension-offers-heading">Extension Offers</h2>
        </div>
        <p class="muted-copy">Review an offer using the existing medical documentation. Submissions are accepted during the eligibility window and for five days afterward for reviewer consideration.</p>
        <div v-for="request in availableDocumentationExtensionOffers" :key="request.id" class="documentation-extension-offer-row">
            <div><strong>{{request.participantName}}</strong><span>{{extensionOfferProductSummary(request)}}</span><small>Eligibility: {{request.documentationExtensionOffer?.eligibleFrom}} to {{request.documentationExtensionOffer?.eligibleThrough}} · {{documentationExtensionOfferState(request.documentationExtensionOffer,listToday)}}</small></div>
            <NuxtLink v-if="documentationExtensionOfferState(request.documentationExtensionOffer,listToday)==='open'||documentationExtensionOfferState(request.documentationExtensionOffer,listToday)==='late'||documentationExtensionOfferState(request.documentationExtensionOffer,listToday)==='upcoming'" class="button button-secondary" :to="`/requests/extensions/${request.id}`">Review extension</NuxtLink>
            <span v-else class="muted-copy">Offer expired. Contact CDPH/WIC.</span>
        </div>
        <p v-if="!availableDocumentationExtensionOffers.length" class="empty-state">No extension offers are currently available.</p>
    </section>
    <div v-if="!showExtensionOffers" id="request-list-panel" role="tabpanel" :aria-labelledby="`request-tab-${section}`">
    <div class="filter-bar request-list-controls">
        <form class="participant-search-form" @submit.prevent="submitParticipantSearch">
            <label for="participant-name-search">Participant</label>
            <input id="participant-name-search" v-model="participantSearchDraft" class="filter-select participant-name-search" type="search" aria-label="Search participant name" placeholder="Search participant name" />
            <button class="button button-secondary" type="submit">Search</button>
        </form>
        <label>Delivery<select v-model="deliveryFilter" class="filter-select"><option value="all">All deliveries</option><option value="awaiting">Awaiting Receipt</option><option value="partial">Partially Received</option><option value="received">Fully Received</option><option value="issue">Shipment Issue</option></select></label>
        <label>Tags<select v-model="tagFilter" class="filter-select"><option value="all">All tags</option><option value="new">New</option><option value="extension">Extension</option><option v-if="documentationExtensionFeatures.medicalDocumentationExtensions" value="extension-offer">Extension offered</option><option value="approved">Approved</option><option value="special">Special Order</option></select></label>
        <label>Sort by<select v-model="sortBy" class="filter-select"><option value="submitted">Submitted Date (newest first)</option><option value="eta">ETA (earliest first)</option><option value="participant">Participant Name (A–Z)</option></select></label>
        <span class="muted-copy">{{visibleRequests.length}} shown</span>
    </div>
    <div class="request-table-wrap">
        <div class="request-table-head">
            <span>Participant</span><span>Clinic</span><span>Product</span><span>Status</span><span>ETA</span><span />
        </div>
        <div v-for="request in visibleRequests" :key="request.id" class="request-row-shell">
        <button
            class="request-row"
            @click="openRequest(request)"
        >
            <span>
                <strong>{{ request.participantName }}</strong>
                <span class="participant-request-meta">
                    <span class="request-tag request-kind-tag">{{ request.requestKind === 'extension' ? 'Extension' : 'New' }}</span>
                <span v-if="request.documentationExtensionSubmittedLate" class="request-tag late-extension-tag" title="Submitted after the eligibility end date; review whether to honor">Late extension</span>
                    <small>{{ request.participantFamilyId ?? '—' }}</small>
                </span>
            </span>
            <span :title="formatShippingAddress(request.shipping)"
                ><strong>{{ agencies.find(agency => agency.id === request.agencyId)?.name || '—' }}</strong
                ><small>{{ formatShippingAddress(request.shipping) }}</small></span
            >
            <span class="request-formula-list">
                <span v-for="(formula,index) in formulaOrders(request)" :key="index" class="request-formula-item">
                    <strong>{{formula.productName}}</strong>
                    <small>{{formulaFormLabel(formula.productForm)}}<template v-if="formula.flavor"> · {{formula.flavor}}</template><span v-if="formula.specialOrder" class="status-badge status-special-order formula-order-tag">{{specialOrderLabel(formula)}}</span></small>
                </span>
            </span>
            <span
                ><span class="request-status-tags">
                    <StatusBadge v-if="!hasPendingMoreInfo(request) && !(allFormulasSpecialOrder(request) && request.status==='in_progress')" :status="agencyIssuancePending(request)?'pending':request.status" />
                    <span v-if="documentationExtensionFeatures.medicalDocumentationExtensions && request.documentationExtensionOffer?.enabled" class="request-tag documentation-extension-offer-tag">Extension offered</span>
                <span v-if="hasPendingMoreInfo(request)" class="request-tag more-info-status" title="Returned to Local Agency for more information" role="status">Pending More Info</span>
                    <span v-if="identity!=='agency' && needsCaseReview(request)" class="request-tag shipping-issue-tag">Case Count Review</span>
                    <span v-if="deliveryCategory(request) === 'issue'" class="request-tag shipping-issue-tag">Shipping Issue</span>
                    <span
                        v-if="allFormulasSpecialOrder(request) && request.status!=='complete'"
                        class="status-badge status-special-order"
                    >Special Order</span>
                    <span
                        v-if="request.approved && request.status!=='complete' && !agencyIssuancePending(request)"
                        class="request-tag"
                    >Approved</span>
                </span><small v-if="shippingSummary(request).total">{{shippingSummary(request).received}} of {{shippingSummary(request).total}} fully received<template v-if="shippingSummary(request).replaced"> · {{shippingSummary(request).replaced}} replaced</template></small><small>Submitted {{ formatDisplayDate(request.submissionDate) }}</small></span
            >
            <span class="shipment-eta-cell" :title="shippingSummary(request).nextEta ? `Next ETA: ${formatEtaDate(shippingSummary(request).nextEta)}` : undefined">
                <strong :class="{'eta-overdue':shippingSummary(request).overdue}">{{etaLabel(request)}}</strong>
                <small v-if="shippingSummary(request).awaiting">{{shippingSummary(request).awaiting}} awaiting receipt<template v-if="shippingSummary(request).overdue"> · Overdue</template></small>
                <template v-for="progress in fulfillmentProgress(request).filter(row=>row.standard.pending>0||row.special.pending>0)" :key="progress.formula">
                    <small v-if="showSplitOrderProgress(request) && progress.standard.pending">{{progress.formula}} · {{progress.standard.pending}} Standard case(s) awaiting shipment</small>
                    <small v-if="showSplitOrderProgress(request) && progress.special.pending">{{progress.formula}} · {{progress.special.pending}} Special Order case(s) pending</small>
                </template>
            </span>
            <span class="row-arrow">›</span>
        </button>
        <NuxtLink v-if="identity === 'agency' && canEditSubmission(request)" class="request-edit-link" :to="{path:'/requests/new',query:{request:request.id}}" :aria-label="`Edit submission for ${request.participantName}`">Edit submission</NuxtLink>
        </div>
        <div
            v-if="!visibleRequests.length"
            class="empty-state"
        >
            <template v-if="section === 'active' && !activeRequests.length">
                <p>You’re all caught up. No active requests.</p>
                <button v-if="completedRequests.length" type="button" class="button button-secondary" @click="changeSection('completed')">View completed requests</button>
            </template>
            <template v-else-if="section === 'completed' && !completedRequests.length">No completed requests yet.</template>
            <template v-else>No requests match these filters.</template>
        </div>
        <RequestDetailDrawer
            v-if="selected"
            :key="selected.id"
            :request="selected"
            :products="props.products"
            :agency="selectedAgency"
            :rep="selectedRep"
            :has-previous="!!previousRequest"
            :has-next="!!nextRequest"
            @previous="previousRequest && openRequest(previousRequest)"
            @next="nextRequest && openRequest(nextRequest)"
            @close="selected = null"
        />
    </div>
    </div>
</template>

<style scoped>
.request-row > .request-formula-list {gap:12px;}
.request-formula-item {display:block;min-width:0;max-width:100%;}
.request-formula-item strong {display:block;white-space:normal;overflow-wrap:anywhere;line-height:1.4;}
.request-formula-item small {display:flex;align-items:center;flex-wrap:wrap;gap:4px 6px;min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;line-height:1.4;}
.request-formula-item .formula-order-tag {flex-shrink:0;}
.request-section-tabs {display:flex;gap:4px;margin-bottom:20px;border-bottom:1px solid var(--border);overflow-x:auto;}
.request-section-tabs button {padding:12px 16px;border:0;border-bottom:3px solid transparent;border-radius:8px 8px 0 0;background:transparent;white-space:nowrap;color:var(--text);font:inherit;cursor:pointer;}
.request-section-tabs button[aria-selected="true"] {background:var(--button-secondary-bg);color:var(--button-secondary-text);font-weight:700;border-bottom-color:currentColor;}
.request-tab-count {display:inline-block;margin-left:6px;padding:1px 7px;border-radius:12px;background:var(--surface-raised);font-size:0.85em;}
.request-section-tabs button:focus-visible {outline:2px solid currentColor;outline-offset:3px;}
.request-list-controls {margin-bottom:16px;gap:12px;}
.request-list-controls label {display:flex;align-items:center;gap:8px;}
.participant-search-form {display:flex;align-items:center;gap:8px;}
.participant-name-search {min-width:200px;margin-bottom:0;}
.shipment-eta-cell small {white-space:normal;overflow:visible;text-overflow:clip;}
.eta-overdue {color:var(--danger-text);}
.shipping-issue-tag {color:#FFFFFF;background:#AE5018;border-color:#AE5018;}
.request-row-shell {position:relative;margin:6px 8px;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--surface-raised);}
.request-row {border-bottom:0;}
.request-edit-link {position:absolute;right:12px;bottom:5px;padding:3px 6px;color:var(--purple-light);font-size:0.72rem;border-radius:4px;background:var(--surface);}
.request-edit-link:hover {text-decoration:underline;}
.documentation-extension-offers {margin:0 0 20px;padding:16px;border:1px solid var(--border);border-radius:10px;background:var(--surface-raised);}
.documentation-extension-offers-heading {display:flex;align-items:center;gap:8px;}
.documentation-extension-offers-heading h2 {margin:0;font-size:1.15rem;}
.documentation-extension-offers > .muted-copy {margin:6px 0 12px;}
.documentation-extension-offer-row {display:flex;justify-content:space-between;align-items:center;gap:16px;padding:12px 0;border-top:1px solid var(--border);}
.documentation-extension-offer-row > div {display:grid;gap:4px;min-width:0;}
.documentation-extension-offer-row > div span {color:var(--muted);}
@media(max-width:600px){.documentation-extension-offer-row{align-items:flex-start;flex-direction:column;}}
</style>

<style scoped>
.participant-request-meta {display:flex;align-items:center;gap:8px;min-width:0;}
.participant-request-meta .request-kind-tag {flex-shrink:0;}
</style>
