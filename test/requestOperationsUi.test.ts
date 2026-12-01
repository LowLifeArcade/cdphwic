import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const list = readFileSync(new URL('../app/components/RequestList.vue', import.meta.url), 'utf8');
const medical = readFileSync(new URL('../app/features/requests/components/RequestMedicalDetails.vue', import.meta.url), 'utf8');
const authorization = readFileSync(new URL('../app/features/requests/components/RequestAuthorizationFields.vue', import.meta.url), 'utf8');
const distributorOrder = readFileSync(new URL('../app/features/requests/components/RequestDistributorOrder.vue', import.meta.url), 'utf8');
const supplyPlan = readFileSync(new URL('../app/components/RequestSupplyPlan.vue', import.meta.url), 'utf8');
const drawer = readFileSync(new URL('../app/components/RequestDetailDrawer.vue', import.meta.url), 'utf8');
const transferAllocation = readFileSync(new URL('../app/components/RequestTransferAllocation.vue', import.meta.url), 'utf8');

describe('request operations UI', () => {
    it('does not revalidate formula order types when saving issuance before reserving a transfer', () => {
        const saveStaffFields=drawer.slice(drawer.indexOf('async function saveStaffFields()'),drawer.indexOf('async function changeFormulaOrder('));
        expect(saveStaffFields).not.toContain('formulaOrders:');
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
        expect(drawer).toContain('Select the number of units from your On Hand surplus to assign to this request. Save Issuance to apply the assignment; choose Clear and Save to release it.');
        expect(drawer).toContain('.local-surplus-instructions {margin:4px 0 8px !important;font-size:.875rem;line-height:1.5;}');
        expect(drawer).toContain('.local-surplus-assignment {display:grid;gap:0;margin:8px 0;padding:10px 12px;');
        expect(drawer).toContain('.local-surplus-lot {display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line);');
        expect(drawer).toContain('.local-surplus-assignment h4 {margin:0;font-size:1rem;}');
        expect(drawer).toContain('.local-surplus-assignment > p {margin:0;font-size:.875rem;line-height:1.5;}');
        expect(drawer).toContain('gap:7px;justify-items:end;font-size:var(--form-label-size);');
        expect(transferAllocation).toContain('Transfer<br />Units');
        expect(transferAllocation).toContain('gap:7px;font-size:var(--form-label-size);');
        expect(transferAllocation).toContain('.transfer-heading h4,.selected-transfers h5 {margin:0;font-size:1rem;}');
        expect(transferAllocation).toContain('.transfer-allocation p {margin:10px 0;font-size:.875rem;}');
        expect(transferAllocation).toContain('.transfer-allocation-compact > .other-agency-instructions {font-size:.875rem;line-height:1.5;}');
        expect(transferAllocation).toContain('.transfer-allocation-compact p {margin-top:4px;margin-bottom:0;}');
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
        expect(drawer.indexOf('Issuance')).toBeLessThan(drawer.indexOf('<RequestAuthorizationFields'));
        expect(drawer.indexOf('Issuance')).toBeLessThan(drawer.indexOf('Next Steps'));
    });

    it('keeps order calculations in Supply Plan and makes clearing On Hand allocations clear', () => {
        expect(distributorOrder).not.toContain('Units Still to Plan');
        expect(distributorOrder).not.toContain('<dt>Recommended Cases</dt>');
        expect(distributorOrder).not.toContain('Extra Units from Recommended Cases');
        expect(distributorOrder).toContain('Cases to Plan');
        expect(drawer).toContain('>Clear</button>');
        expect(drawer).toContain('Save Issuance to apply the assignment; choose Clear and Save to release it.');
    });

    it('lets staff clear a planned distributor order from its Distributor Order panel', () => {
        expect(distributorOrder).toContain('plannedOrders');
        expect(distributorOrder).toContain('Clear order');
        expect(distributorOrder.indexOf('<slot :preview="preview"')).toBeGreaterThan(distributorOrder.indexOf('</section>'));
        expect(distributorOrder.indexOf('class="order-fields"')).toBeLessThan(distributorOrder.indexOf('class="planned-orders"'));
        expect(distributorOrder).toMatch(/\.order-actions \{[^}]*gap:12px;[^}]*margin:4px 0 10px;/);
        expect(drawer).toContain('@clear-order="clearDistributorOrder"');
        expect(drawer).toContain('Are you sure you want to clear this planned distributor order?');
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
    });

    it('keeps approval pending for agencies until issuance is saved and hides the unfinished authorization',()=>{
        expect(list).toContain("function agencyIssuancePending(request:RequestRecord)");
        expect(list).toContain(":status=\"agencyIssuancePending(request)?'pending':request.status\"");
        expect(drawer).toContain('showAuthorizationWorkspace=computed(()=>canCollapseReviewDetails.value&&(canStaffEdit.value||hasSavedIssuance.value))');
        expect(drawer).toContain("RequestIssuanceSummary v-if=\"identity==='agency' && hasSavedIssuance\"");
        expect(drawer.indexOf("<RequestSupplyPlan")).toBeLessThan(drawer.indexOf("class=\"staff-save-action\""));

        expect(drawer).toContain('v-if="canAccessShipping" ref="shippingSection"');
        expect(drawer).toContain('Save the issuance and supply plan before creating a shipment.');
        expect(drawer).toContain('Save Issuance to apply the assignment; choose Clear and Save to release it.');
        expect(drawer.indexOf('v-if="error" class="form-error" role="alert">{{error}}</p>')).toBeLessThan(drawer.indexOf('class="staff-save-action"'));
    });
});
