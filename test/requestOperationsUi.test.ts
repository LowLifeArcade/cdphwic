import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const list = readFileSync(new URL('../app/components/RequestList.vue', import.meta.url), 'utf8');
const medical = readFileSync(new URL('../app/features/requests/components/RequestMedicalDetails.vue', import.meta.url), 'utf8');
const authorization = readFileSync(new URL('../app/features/requests/components/RequestAuthorizationFields.vue', import.meta.url), 'utf8');
const distributorOrder = readFileSync(new URL('../app/features/requests/components/RequestDistributorOrder.vue', import.meta.url), 'utf8');
const supplyPlan = readFileSync(new URL('../app/components/RequestSupplyPlan.vue', import.meta.url), 'utf8');
const issuanceSummary = readFileSync(new URL('../app/components/RequestIssuanceSummary.vue', import.meta.url), 'utf8');
const drawer = readFileSync(new URL('../app/components/RequestDetailDrawer.vue', import.meta.url), 'utf8');
const transferAllocation = readFileSync(new URL('../app/components/RequestTransferAllocation.vue', import.meta.url), 'utf8');
const moreInfoDocuments = readFileSync(new URL('../app/components/RequestMoreInfoDocuments.vue', import.meta.url), 'utf8');

describe('request operations UI', () => {
    it('submits the participant-name search on Enter or button activation', () => {
        expect(list).toContain('@submit.prevent="submitParticipantSearch"');
        expect(list).toContain('v-model="participantSearchDraft"');
        expect(list).toContain('placeholder="Search participant name"');
        expect(list).toContain('aria-label="Search participant name"');
        expect(list).toContain('type="submit"');
        expect(list).toContain('participantQuery.value=participantSearchDraft.value');
    });
    it('lets agencies attach files to replies and access the complete request PDF from the header',()=>{
        expect(drawer).toContain('<RequestMoreInfoDocuments :request="request" />');
        expect(drawer).toContain('aria-label="Upload documents for this response"');
        expect(moreInfoDocuments).toContain('/complete-file.pdf');
        expect(moreInfoDocuments).toContain('/more-info-attachments/${file.id}');
    });
    it('keeps document download URLs alive long enough for the browser to save them',()=>{
        expect(moreInfoDocuments).toContain('setTimeout(()=>URL.revokeObjectURL(objectUrl),60000)');
    });
    it('labels the request document menu Documentation and closes it on outside click',()=>{
        expect(moreInfoDocuments).toContain('<strong>Documentation</strong>');
        expect(moreInfoDocuments).toContain('document.addEventListener(\'click\',closeOnOutsideClick,true)');
        expect(moreInfoDocuments).toContain('removeEventListener(\'click\',closeOnOutsideClick,true)');
    });
    it('renders only shipment rows that contain shipment details',()=>{
        expect(drawer).toContain('v-for="{shipment,index,displayIndex,publishedIndex,publishedShipment} in displayedShipmentRows"');
        expect(drawer).toContain('displayedShipmentRows.length>1">Shipment {{displayIndex+1}}');
        expect(drawer).toContain('`Shipment ${displayIndex + 1}`');
        expect(drawer).not.toContain('!!props.request.shipmentDrafts?.length');
    });
    it('shows On Hand reserved units only from the saved request',()=>{
        expect(drawer).toContain('savedLocalSurplusTotal(formulaIndex)');
        expect(drawer).not.toContain('v-if="assignedUnits(authorization)>0" class="muted-copy local-surplus-reserved-summary"');
    });
    it('opens resolved Request More Info history when following its notification link',()=>{
        expect(drawer).toContain('hash===`#more-info-${id}`');
        expect(drawer).toContain('moreInfoExpanded.value=true');
    });
    it('saves the current issuance before reserving other agency stock', () => {
        const saveStaffFields=drawer.slice(drawer.indexOf('async function saveStaffFields('),drawer.indexOf('async function changeFormulaOrder('));
        expect(saveStaffFields).not.toContain('formulaOrders:');
        expect(saveStaffFields).toContain("if (requireNextSteps && !draft.nextSteps?.trim())");
        expect(saveStaffFields).toContain("error.value = 'Next Steps is required.'");
        expect(drawer).toContain('async function saveStaffFields(requireNextSteps=true)');
        const reserveTransfer=drawer.slice(drawer.indexOf('async function reserveIssuanceTransfer('),drawer.indexOf('const canRepEdit'));
        expect(reserveTransfer).toMatch(/await saveStaffFields\(false\);[\s\S]*?if\(error\.value\)[\s\S]*?draft\.shipments=rows;[\s\S]*?await reserveShipmentTransfer\(index\);/);
        expect(saveStaffFields).toContain('...(requireNextSteps?{nextSteps:draft.nextSteps}:{})');
    });
    it('saves current formula issuance before publishing a shipment ETA',()=>{
        const saveShipments=drawer.slice(drawer.indexOf('async function saveShipments('),drawer.indexOf('\nfunction applyShipmentIssueResult'));
        expect(saveShipments).toMatch(/await saveStaffFields\(false\)[\s\S]*?draft\.shipments=shipmentRows[\s\S]*?sendEtaShipmentId/);
    });
    it('shows request type and submitted date while keeping identifiers in the drawer', () => {
        expect(list).toContain('request.requestKind');
        expect(list).toContain('Submitted {{ formatDisplayDate(request.submissionDate) }}');
        expect(list).not.toContain('Rep #{{ request.agencyMemberId }}');
        expect(list).not.toContain('<strong>#{{ request.id }}</strong>');
        expect(drawer).toContain('Request #{{ request.id }}');
        expect(drawer).toContain('request.requestKind');
    });

    it('keeps the Special Order product tag but hides the status tag after completion', () => {
        expect(list).toContain('v-if="formula.specialOrder" class="status-badge status-special-order formula-order-tag"');
        expect(list).toContain('v-if="allFormulasSpecialOrder(request) && request.status!==\'complete\'"');
    });

    it('shows Local Agencies the special-order delivery notice when any formula is special order', () => {
        expect(drawer).toContain("identity==='agency' && hasSpecialOrder(request)");
        expect(drawer).toContain('Product will take up to 3+ weeks for delivery.');
    });

    it('labels reserved local agency inventory as On Hand in the read-only view', () => {
        expect(issuanceSummary).toContain('On Hand: {{assigned(authorization)}}');
        expect(issuanceSummary).toContain('Issue what is on hand in the earliest benefit months first; distributor or transfer stock covers later months.');
        expect(issuanceSummary).not.toContain('Local Agency surplus:');
        expect(issuanceSummary).toContain('Pending: {{supplies[index]!.pending}} {{unitLabel(supplies[index]!.pending)}}');
        expect(issuanceSummary).toContain('.supply-breakdown .pending-supply {color:var(--blue-accent);font-weight:600;}');
        expect(issuanceSummary).toContain('props.request.pendingSpecialOrders');
        expect(issuanceSummary).toContain("label:'Pending Special Order'");
        expect(issuanceSummary).toContain('Special Orders can take 3+ weeks to arrive. ETA will appear when sent.');
        expect(issuanceSummary).not.toContain('Still to supply:');
    });

    it('lets Local Agencies reply while keeping issue resolution with CDPH/WIC', () => {
        const issuePanel=readFileSync(new URL('../app/components/ShipmentIssuePanel.vue', import.meta.url), 'utf8');
        expect(issuePanel).toContain("identity.value==='admin' || identity.value==='internal'");
        expect(issuePanel).toContain('Mark Issue Resolved');
        expect(issuePanel).toContain("identity.value==='admin' || identity.value==='internal' || identity.value==='agency'");
        expect(issuePanel).toContain('v-if="canRespond && activeShipmentIssue(shipment) && !editing"');
        expect(issuePanel).toContain("response.senderType==='agency'?'Local Agency':'CDPH/WIC'");
        expect(issuePanel).not.toContain('canReport || canResolve');
    });

    it('visually separates request rows with outlined cards and spacing', () => {
        expect(list).toContain('.request-row-shell {position:relative;margin:6px 8px;border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--surface-raised);}');
    });

    it('supports staff editing, monthly allocations, and denial-only reasons', () => {
        expect(medical).toContain('v-model="editableFormulas[index]!"');
        expect(medical).toContain('AdditionalFormulaFields');
        expect(authorization).toContain('v-model="issuance.month"');
        expect(authorization).toContain('Add issuance month');
        expect(drawer).toContain('v-if="request.status===\'denied\'"');
        expect(drawer).toContain('authorization-form.pdf');
        expect(drawer).toContain('shipment-confirmation.pdf');
        expect(drawer).toContain('allShipmentsConfirmed(request)');
        expect(drawer).toContain('request.shipping.addressLine1');
        expect(drawer).toContain('rep?.email');
    });
    it('saves unsaved Issuance when planning a distributor order', () => {
        const saveOrder = drawer.slice(drawer.indexOf('async function saveDistributorOrder('), drawer.indexOf('async function save('));
        expect(saveOrder).toMatch(/await saveStaffFields\(false\)[\s\S]*?shipmentRows/);
        expect(drawer).not.toContain('Save Issuance</button>');
        expect(distributorOrder).toContain('Save Planned Order also saves Issuance.');
        expect(distributorOrder).not.toContain('props.issuanceSaved && !props.busy');
        expect(distributorOrder).not.toContain('Save Issuance before saving a distributor order plan.');
    });


    it('lets staff offer a documentation extension and shows agencies the inbox action', () => {
        const inbox = readFileSync(new URL('../app/components/NotificationInbox.vue', import.meta.url), 'utf8');
        expect(drawer).toContain('documentationExtensionOffer');
        expect(drawer).toContain('Eligibility starts');
        expect(drawer).toContain('Eligibility ends');
        expect(drawer).toContain('Update Eligibility Window');
        expect(drawer).toContain('Offer Extension');
        expect(inbox).toContain("n.kind==='documentation-extension-offer'");
        expect(inbox).toContain('Request Extension');
        expect(readFileSync(new URL('../app/pages/requests/extensions/[id].vue', import.meta.url), 'utf8')).toContain('Benefits Start Date');
    });

    it('shows flagged extension offers in the request list and provides an offer filter',()=>{
        const requestList=readFileSync(new URL('../app/components/RequestList.vue',import.meta.url),'utf8');
        expect(requestList).toContain('documentationExtensionFeatureFlags');
        expect(requestList).toContain('v-if="documentationExtensionFeatures.medicalDocumentationExtensions && request.documentationExtensionOffer?.enabled"');
        expect(requestList).toContain('v-if="documentationExtensionFeatures.medicalDocumentationExtensions" value="extension-offer"');
        expect(requestList).toContain('Extension offered');
    });

    it('does not render requests from a response for a different selected identity',()=>{
        const requestsPage=readFileSync(new URL('../app/pages/requests/index.vue',import.meta.url),'utf8');
        expect(requestsPage).toContain('requestUserMatchesIdentity(currentUser.value,identity.value)');
        expect(requestsPage).toContain('v-if="requestViewReady"');
        expect(requestsPage).toContain('v-else-if="!requestViewReady"');
        expect(requestsPage).toContain('<RequestList v-else');
    });

    it('lets CDPH/WIC update both participant name parts from the Participant editor', () => {
        expect(medical).toContain('Participant First Name<input v-model="draft.participantFirstName"');
        expect(medical).toContain('Participant Last Name<input v-model="draft.participantLastName"');
        expect(drawer).toContain('participantName: `${firstName} ${lastName}`');
    });

    it('keeps participant name editing visible when approved-request details are collapsed', () => {
        expect(drawer).toContain('aria-label="Edit participant name"');
        expect(drawer).toContain('@click="editParticipantName"');
        expect(drawer).toContain('reviewDetailsExpanded.value = true;');
        expect(drawer).toContain("startEditing('participant');");
    });

    it('keeps request-form fields read-only until section editing and isolates issuance months to staff processing', () => {
        expect(drawer).toContain('>Edit</button>');
        expect(drawer).not.toContain('>Edit fields</button>');
        expect(medical).toContain('<span>Medical Office/Clinic</span>');
        expect(drawer).toContain('Prescription');
        expect(authorization).toContain('+ Add issuance month');
        expect(drawer).not.toContain('+ Add benefit month');
        expect(authorization).toContain('month-select');
    });

    it('opens uploaded documentation beside the request and uses the requested section order', () => {
        expect(drawer).toContain('attachment-toggle');
        expect(drawer).toContain('RequestDocumentPreview');
        expect(drawer).toContain('request-document-pane');
        expect(drawer).not.toContain('Submitted prescription form');
        expect(drawer).not.toContain('<h3>Local Agency</h3>');
        const preview=readFileSync(new URL('../app/components/RequestDocumentPreview.vue', import.meta.url),'utf8');
        expect(preview).toMatch(/'x-demo-user':\s*identity.value/);
        expect(preview).toContain('URL.revokeObjectURL');
        expect(preview).toContain('Open in new tab');
        expect(preview).toContain('target="_blank"');
        expect(preview).toContain('rel="noopener"');
        expect(medical.indexOf('<h3>Participant</h3>')).toBeLessThan(medical.indexOf('>Prescription</h3>'));
        expect(medical.indexOf('>Prescription</h3>')).toBeLessThan(medical.indexOf('<h3>WIC Food Restrictions</h3>'));
        expect(medical.indexOf('<h3>WIC Food Restrictions</h3>')).toBeLessThan(medical.indexOf('<h3>Health Care Provider</h3>'));
        expect(drawer.slice(drawer.indexOf('ref="shippingSection"'))).toContain('rep?.email');
    });

    it('keeps CDPH decisions and shipment together', () => {
        expect(drawer).not.toContain('Staff-only fields');
        expect(drawer).toContain('Are you sure you want to deny this request?');
        expect(drawer).toContain('v-if="pendingDecision"');
        expect(drawer).toContain('Confirm Denial');
        expect(drawer).not.toContain('window.confirm');
        expect(drawer).toContain('Review Decision');
        expect(drawer).toContain("canStaffEdit || request.status==='denied' || identity==='agency'");
        expect(drawer).toContain('Awaiting CDPH/WIC Decision');
        expect(drawer).toContain('Reason for Denial');
        expect(drawer).toContain('Edit review decision');
        expect(drawer).not.toContain('Undo approval or denial');
        expect(drawer.indexOf('<RequestMedicalDetails')).toBeLessThan(drawer.indexOf('<h3>Review Decision</h3>'));
        expect(drawer.indexOf('<h3>Request More Info</h3>')).toBeLessThan(drawer.indexOf('<h3>Review Decision</h3>'));
        expect(drawer).toContain('<span>Request More Info</span>');
        expect(drawer).toContain('class="review-details-toggle" type="button" :aria-expanded="moreInfoExpanded"');
        expect(drawer).toContain('canCollapseMoreInfo');
        expect(drawer).toContain('Next Steps');
        expect(drawer).toContain('class="cdph-fields" :disabled="draft.status === \'denied\'"');
        expect(drawer.indexOf('State-Issued Formula Authorization')).toBeLessThan(drawer.indexOf('<h3>Shipping</h3>'));
    });

    it('shows product metadata and combined approval quantities in CDPH processing', () => {
        expect(medical).toContain('<span>Formula Name</span>');
        expect(authorization).toContain('Product Number');
        expect(authorization).toContain('Units Per Case');
        expect(authorization).toContain('Yield');
        expect(authorization).toContain('Total Units Approved');
        expect(drawer).toContain('<fieldset class="local-surplus-assignment" :class=');
        expect(drawer).toContain('No matching units are available to assign from the requesting agency.');
        expect(drawer).toContain('Assign<br />Units');
        expect(drawer).toContain('On Hand</h4>');
        expect(drawer).toContain('v-if="savedLocalSurplusTotal(formulaIndex)>0" class="muted-copy local-surplus-reserved-summary">{{ savedLocalSurplusTotal(formulaIndex) }} {{ unitLabel(savedLocalSurplusTotal(formulaIndex)) }} reserved');
        expect(drawer).toContain('.local-surplus-reserved-summary {color:var(--blue-accent);font-size:.78rem;font-weight:700;line-height:1.5;}');
        expect(drawer).toContain('{{lot.onHand-lot.reserved}} {{unitLabel(lot.onHand-lot.reserved)}} available</span>');
        expect(drawer).toContain('.local-surplus-assignment > .transfer-heading {display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}');
        expect(drawer).toContain('>Reserve Stock</button>');
        expect(drawer).not.toContain('Reserved for this request');
        expect(drawer).toContain('@click="saveStaffFields"');
        expect(drawer).toContain('async function clearAndReleaseLocalSurplus(authorization:FormulaAuthorization,lotId:string)');
        expect(drawer).toContain('@click="clearAndReleaseLocalSurplus(authorization,lot.id)"');
        expect(drawer).toContain('<div class="transfer-heading"><h4>On Hand</h4><button type="button" class="text-button" :disabled="saving" @click="refreshTransferStock()">Refresh Stock</button></div>');
        expect(drawer).toContain('.local-surplus-reserve {grid-column:1;grid-row:2;}');
        expect(drawer).toContain('Reserve Stock puts a hold on the stock so it is no longer available to be used elsewhere.');
        expect(drawer).toContain('.local-surplus-instructions {margin:7px 0 14px !important;font-size:.875rem;line-height:1.5;}');
        expect(drawer).toContain('.local-surplus-assignment {display:grid;gap:0;margin:8px 0;padding:10px 12px;');
        expect(drawer).toContain('.local-surplus-lot {display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:12px 0;border-top:1px solid var(--line);');
        expect(drawer).toContain('.local-surplus-assignment h4 {margin:0;font-size:1rem;}');
        expect(drawer).toContain('.local-surplus-assignment > p {margin:0;font-size:.875rem;line-height:1.5;}');
        expect(drawer).toContain('gap:7px;justify-items:end;font-size:var(--form-label-size);');
        expect(drawer).toContain('.local-surplus-assign-control {display:grid;grid-template-columns:140px;justify-items:end;gap:4px;flex:0 0 140px;width:140px;margin-left:auto;}');
        expect(transferAllocation).toContain('Transfer<br />Units');
        expect(transferAllocation).toContain('Reserve Stock asks the sending agency to confirm product, count, and labels needed.');
        expect(transferAllocation).toContain('<small v-if="item.row.transferId" class="transfer-reserved-quantity"><strong>{{item.row.unitsToTransfer??0}} {{unitLabel(item.row.unitsToTransfer??0)}} reserved</strong> — See Shipping for status</small>');
        expect(transferAllocation).toContain('<small v-if="expirationDate(item)">{{expirationDate(item)}}</small>');
        expect(drawer).toContain(':source-lots="transferStock?.lots??[]"');
        expect(transferAllocation).toContain('.transfer-lot .surplus-lot-info > strong,.allocated-transfer > div > strong {font-size:14px;line-height:1.4;}');
        expect(transferAllocation).toContain('.allocated-transfer .transfer-reserved-quantity {color:var(--blue-accent);font-size:.875rem;line-height:1.5;}');
        expect(drawer).toContain('@clear="clearIssuanceTransfer"');
        expect(transferAllocation).toContain('>Clear</button>');
        expect(drawer).toContain('async function clearIssuanceTransfer(index:number)');
        expect(transferAllocation).toContain('<div class="transfer-lot-actions">');
        expect(transferAllocation).toContain('.transfer-lot {display:grid;grid-template-columns:minmax(0,1fr) 140px;gap:12px;align-items:start;');
        expect(transferAllocation).toContain('.transfer-lot > .transfer-lot-actions {display:grid;gap:7px;justify-items:end;width:140px;margin-left:auto;}');
        expect(transferAllocation).toContain('gap:7px;font-size:var(--form-label-size);');
        expect(transferAllocation).toContain('.transfer-heading h4,.selected-transfers h5 {margin:0;font-size:1rem;}');
        expect(transferAllocation).toContain('.transfer-allocation p {margin:10px 0;font-size:.875rem;}');
        expect(transferAllocation).toContain('.transfer-allocation-compact > .other-agency-instructions {font-size:.875rem;line-height:1.5;}');
        expect(transferAllocation).toContain('.transfer-allocation-compact p {margin-top:4px;margin-bottom:14px;}');
        expect(drawer).not.toContain('<RequestTransferAllocation v-if="otherAgencyLots(authorization).length"');
        expect(drawer).toContain(':compact="true"');
        expect(drawer).toMatch(/class="authorization-formula"[\s\S]*?<RequestAuthorizationFields[\s\S]*?<RequestTransferAllocation[\s\S]*?@reserve="reserveIssuanceTransfer"[\s\S]*?<RequestSupplyPlan[\s\S]*?<\/fieldset>\s*<div class="issuance-heading"><h3><label[^>]*>Next Steps/);
        expect(drawer).toContain('Upload all {{ shipment.transferLabelCount }} requested shipping');
        expect(drawer).toContain('<RequestSupplyPlan');
        expect(drawer).not.toContain('Amount Approved');
        expect(drawer).not.toContain('Expected Surplus Unit');
        expect(drawer).not.toContain('Agency Unit(s) On Hand');
        expect(drawer).not.toContain('Cases Ordered');
        expect(drawer).toContain('>Issuance</h3>');
        expect(drawer).toContain('Next Steps <span aria-hidden="true">*</span>');
        expect(drawer).toContain('required aria-required="true"');
        expect(drawer.indexOf('Issuance')).toBeLessThan(drawer.indexOf('<RequestAuthorizationFields'));
        expect(drawer.indexOf('Issuance')).toBeLessThan(drawer.indexOf('Next Steps'));
    });

    it('keeps order calculations in Supply Plan and makes clearing On Hand allocations clear', () => {
        expect(distributorOrder).not.toContain('Units Still to Plan');
        expect(distributorOrder).not.toContain('<dt>Recommended Cases</dt>');
        expect(distributorOrder).not.toContain('Extra Units from Recommended Cases');
        expect(distributorOrder).toContain('Cases to Plan');
        expect(distributorOrder).not.toContain('<small v-if="specialDistributorSelected" class="special-order-indicator">Special Order</small>');
        expect(distributorOrder).toContain('class="special-order-indicator">Special Order</small>');
        expect(distributorOrder).toMatch(/class="planned-order"[\s\S]*?class="special-order-indicator">Special Order<\/small>/);
        expect(distributorOrder).toContain('class="planned-order-details"');
        expect(distributorOrder).toContain(':max="recommendedCases"');
        expect(distributorOrder).toContain('Number(cases.value) <= recommendedCases.value');
        expect(distributorOrder).toContain('@input="setCases(($event.target as HTMLInputElement).value)"');
        expect(distributorOrder).toContain('Adding more would create excess inventory.');
        expect(distributorOrder).toContain('v-if="caseLimitMessage" class="form-error" role="alert"');
        expect(distributorOrder).toContain('recommendedCases.value !== undefined && Number(cases.value) <= recommendedCases.value ?');
        expect(distributorOrder).toContain('const maxQuantityReached = computed(() => recommendedCases.value === 0 && plan.value.supply.plannedUnits > 0)');
        expect(distributorOrder).toContain('caseLimitMessage.value = \'\';');
        expect(distributorOrder).toContain('watch(maxQuantityReached, reached => {');
        expect(distributorOrder).toContain('The recommended quantity has been reached, so Distributor and Cases to Plan are disabled to prevent excess inventory. Clear a planned order below to make changes.');
        expect(distributorOrder).toContain(':disabled="busy || maxQuantityReached || !distributors.length"');
        expect(distributorOrder).toContain(':disabled="busy || maxQuantityReached" @input="setCases');
        expect(drawer).toContain('>Clear</button>');
        expect(drawer).toContain('Reserve Stock puts a hold on the stock so it is no longer available to be used elsewhere.');
    });

    it('lets staff clear a planned distributor order from its Distributor Order panel', () => {
        expect(distributorOrder).toContain('plannedOrders');
        expect(distributorOrder).toContain('>Clear</button>');
        expect(distributorOrder.indexOf('<slot :preview="preview"')).toBeGreaterThan(distributorOrder.indexOf('</section>'));
        expect(distributorOrder.indexOf('class="order-fields"')).toBeLessThan(distributorOrder.indexOf('class="planned-orders"'));
        expect(distributorOrder).toMatch(/\.order-actions \{[^}]*gap:12px;[^}]*margin:4px 0 10px;/);
        expect(drawer).toContain('@clear-order="clearDistributorOrder"');
        expect(drawer).toContain('Are you sure you want to clear this planned distributor order?');
    });

    it('clears only the selected order and keeps the current Issuance draft',()=>{
        const clearOrder=drawer.slice(drawer.indexOf('async function confirmDeleteShipment('),drawer.indexOf('function editingShipmentLogistics('));
        expect(clearOrder).toContain('const updates={deleteShipmentIndex:index,deleteShipmentId:shipmentId}');
        expect(clearOrder).toContain('await save(updates,()=>{draft.shipments=removeShipmentDraftRow(shipmentRows,index,shipmentId);});');
        expect(clearOrder).toContain('draft.shipments=removeShipmentDraftRow(shipmentRows,index,shipmentId)');
        expect(clearOrder).not.toContain('Object.assign(draft,copyRequest(updated))');
    });
    it('keeps On Hand allocation saves and clears scoped to the selected formula and lot',()=>{
        expect(drawer).toContain('updateFormulaLocalSurplusAllocation(formulaAuthorizations(props.request),formulaIndex,lotId,units)');
        expect(drawer).toContain('await save({formulaAuthorizations:authorizations},()=>{});');
        expect(drawer).toContain('@click="saveStaffFields(false)"');
        const clearOnHand=drawer.slice(drawer.indexOf('async function clearAndReleaseLocalSurplus('),drawer.indexOf('function localSurplusAvailable('));
        expect(clearOnHand).toContain('if(assigned<=0&&saved<=0)return;');
        expect(clearOnHand).toContain('if(saved>0){await saveLocalSurplusAllocation(formulaIndex,lotId,0);if(error.value)return;}');
        expect(clearOnHand).toContain('if(!error.value)setLocalSurplusAllocation(authorization,lotId,0);');
        expect(clearOnHand).not.toContain('saveStaffFields');
    });
    it('clears only the selected agency-transfer row and saves Issuance before reserving',()=>{
        const clearTransfer=drawer.slice(drawer.indexOf('async function clearIssuanceTransfer('),drawer.indexOf('async function reserveIssuanceTransfer('));
        const reserveTransfer=drawer.slice(drawer.indexOf('async function reserveIssuanceTransfer('),drawer.indexOf('const canRepEdit'));
        expect(clearTransfer).toContain('deleteShipmentId:shipmentId');
        expect(clearTransfer).toContain('draft.shipments=removeShipmentDraftRow(shipmentRows,index,shipmentId)');
        expect(reserveTransfer).toContain('await saveStaffFields(false);');
        expect(reserveTransfer).toContain('if(error.value){issuanceTransferMessage.value=error.value;return;}');
        expect(reserveTransfer).toContain('await reserveShipmentTransfer(index)');
        expect(drawer).toContain('await save({shipmentDrafts:draft.shipments,reserveTransferIndex:index},updated=>{draft.shipments=staffShipmentRows(updated);});');
    });
    it('saves the Issuance before writing a distributor plan and reports either failure', () => {
        const saveOrder = drawer.slice(drawer.indexOf('async function saveDistributorOrder('), drawer.indexOf('async function save('));
        expect(saveOrder).toMatch(/await saveStaffFields\(false\)[\s\S]*?if \(error\.value\)[\s\S]*?return;[\s\S]*?shipmentRows/);
        expect(saveOrder).toContain('Select a formula in Issuance before planning this order.');
        expect(saveOrder).toContain('Select a distributor before planning this order.');
        expect(saveOrder).toContain('Review Issuance and try again.');
    });

    it('preserves unsaved shipment drafts while saving Issuance and a distributor order',()=>{
        const saveOrder=drawer.slice(drawer.indexOf('async function saveDistributorOrder('),drawer.indexOf('async function save('));
        expect(saveOrder).toMatch(/const shipmentRows=\(draft\.shipments\?\?staffShipmentRows\(request\)\)/);
        expect(saveOrder).toMatch(/await saveStaffFields\(false\)[\s\S]*?draft\.shipments=shipmentRows/);
        expect(saveOrder).toContain('shipmentDrafts: [...shipmentRows, row]');
        expect(saveOrder).toContain('draft.shipments=staffShipmentRows(updated)');
    });

    it('blocks new distributor orders when no additional order is needed while keeping planned orders clearable', () => {
        expect(distributorOrder).toContain('<template v-if="plan.cases !== 0">');
        expect(distributorOrder).toContain('Current supply covers the approved quantity. Clear any existing planned orders below if they are no longer needed.');
        expect(distributorOrder.indexOf('class="planned-orders"')).toBeGreaterThan(distributorOrder.indexOf('class="order-fields"'));
        expect(distributorOrder).toContain('emit(\'clearOrder\',order.index)');
    });

    it('shows the recommended order before distributor fields and keeps the Supply Plan below', () => {
        expect(distributorOrder.indexOf('aria-label="Recommended order"')).toBeLessThan(distributorOrder.indexOf('class="order-fields"'));
        expect(distributorOrder.indexOf('<slot :preview="preview"')).toBeGreaterThan(distributorOrder.indexOf('</section>'));
        expect(supplyPlan).not.toContain('class="order-recommendation"');
        expect(supplyPlan).toContain("label:'Pending Distributor Order'");
        expect(supplyPlan).toContain('if(props.orderPreview||plan.value.supply.plannedUnits||!plan.value.cases');
        expect(supplyPlan).toContain('Send the ETA in Shipping when ready.');
        expect(supplyPlan).toContain('.shipping-next-step {color:var(--blue-accent);font-weight:600;}');
    });

    it('keeps approval pending for agencies until issuance is saved and hides the unfinished authorization',()=>{
        expect(list).toContain("function agencyIssuancePending(request:RequestRecord)");
        expect(list).toContain(":status=\"agencyIssuancePending(request)?'pending':request.status\"");
        expect(drawer).toContain('showAuthorizationWorkspace=computed(()=>canCollapseReviewDetails.value&&(canStaffEdit.value||hasSavedIssuance.value))');
        expect(drawer).toContain("RequestIssuanceSummary v-if=\"identity==='agency' && hasSavedIssuance\"");
        expect(drawer.indexOf("<RequestSupplyPlan")).toBeLessThan(drawer.indexOf("class=\"staff-save-action\""));

        expect(drawer).toContain('v-if="canAccessShipping" ref="shippingSection"');
        expect(drawer).toContain('Save the issuance and supply plan before creating a shipment.');
        expect(drawer).toContain('Reserve Stock puts a hold on the stock so it is no longer available to be used elsewhere.');
        expect(drawer.indexOf('v-if="error" class="form-error" role="alert">{{error}}</p>')).toBeLessThan(drawer.indexOf('class="staff-save-action"'));
    });
});
