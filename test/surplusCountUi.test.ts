import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';

const page=readFileSync(new URL('../app/pages/surplus.vue',import.meta.url),'utf8');

describe('Formula Surplus agency count and lot groups',()=>{
 it('offers agency count entry with clinic and staff/date attestation',()=>{
  expect(page).toContain('Record Surplus');
  expect(page).toContain("data?.user.agencyId");
  expect(page).toContain("'/api/surplus/counts'");
  expect(page).toContain('v-model="input.confirmerName"');
  expect(page).toContain('v-model="input.date"');
  expect(page).toContain('v-model="input.clinicId"');
  expect(page).toContain('v-model="formulaSearch" class="form-input" type="search" placeholder="Search formula name or description"');
  expect(page).toContain('product.formulaDescription?.trim()');
  expect(page).toContain('v-if="!input.formulaName" class="surplus-formula-options"');
  expect(page).toContain('@click="selectSurplusProduct(product)">{{ surplusProductLabel(product) }}');
  expect(page).toContain('v-model="input.form" class="form-input" required :disabled="!surplusAvailableForms.length" @change="selectSurplusForm"');
  expect(page).toContain('surplusCatalogVariants(productData.value?.products??[])');
  expect(page).toContain('input.form=\'\';input.flavor=\'\';');
  expect(page).toContain('Select a Flavor');
  expect(page).toContain('Package Size');
  expect(page).toContain('v-for="packaging in surplusAvailablePackagings"');
  expect(page).toContain('packaging:input.packaging');
  expect(page).not.toContain('v-model="input.formulaName"\n');
  expect(page).toContain('surplusMovementReason(h.reason)');
 });

 it('summarizes multi-expiration inventory groups and retains individual lot actions',()=>{
  expect(page).toContain('groupSurplusLots(activeLots.value)');
  expect(page).toContain("row.kind==='group'");
  expect(page).toContain('row.group.earliestExpiration');
  expect(page).toMatch(/\{\{expandedInventoryGroups\[row\.group\.key\]\?'Hide':'View'\}\}\s*\{\{row\.group\.lots\.length\}\} Expiration Lots/);
  expect(page).toContain('useInRequest(row.lot)');
  expect(page).toContain("start('edit-inventory',row.lot)");
  expect(page).toContain('showHistory(selected)');
 });

 it('shows the full formula description and a separate location row without flavor or packaging',()=>{
  expect(page).toContain('{{surplusLotFormulaDescription(row.group, productData?.products ?? [])}}');
  expect(page).toContain('{{surplusLotFormulaDescription(row.lot, productData?.products ?? [])}}');
  expect(page).toContain('class="inventory-location"');
  expect(page).toContain('{{agencyName(row.group.agencyId)}} · </template>{{row.group.clinicName||\'Clinic not specified\'}}');
  expect(page).toContain('{{agencyName(row.lot.agencyId)}} · </template>{{row.lot.clinicName||\'Clinic not specified\'}}');
  expect(page).not.toContain('row.group.flavor || row.group.packaging');
  expect(page).not.toContain('row.lot.flavor || row.lot.packaging');
 });

 it('shows a recorded date for each lot and warns agencies before saving short-dated surplus',()=>{
  expect(page).toContain('<th>Date Recorded</th>');
  expect(page).toContain('row.lot.recordedAt');
  expect(page).toContain('v-if="recordedSurplusAction" role="status"');
  expect(page).toContain("if (disposition === 'destruction') return 'Less than 45 days remain before expiration. Destroy the formula and record verified destruction.';");
  expect(page).toContain("if (disposition === 'donation') return '45–60 days remain before expiration. Arrange donation and record it.';");
  expect(page).toContain('if (modal.value !== \'new\' || !validDate(input.expirationDate)) return \'\';');
  expect(page).toContain('validDate(input.expirationDate) && input.expirationDate < localDate()');
 });

 it('offers agencies audited donation and destruction actions only for eligible stock',()=>{
  expect(page).toContain("daysRemaining(selected.expirationDate,localDate())>=45");
  expect(page).toContain("daysRemaining(selected.expirationDate,localDate())<=60");
  expect(page).toContain("start('donate',selected)");
  expect(page).toContain("section.title==='Donation' && availableUnits(lot)>0");
  expect(page).toContain('Record Donation');
  expect(page).toContain("start('donate',lot)");
  expect(page).toContain("start('destroy',selected)");
  expect(page).toContain('Staff Name Attesting to Donation');
  expect(page).toContain('Donation Date');
 });

 it('offers Record Donation to authorized users and requires a donation destination',()=>{
  expect(page).toContain("v-if=\"selected && lotDisposition(selected)==='donation' && availableUnits(selected)>0\"");
  expect(page).toContain('>Record Donation</button>');
  expect(page).toContain('Where donated to');
  expect(page).toContain('v-model="input.donatedTo"');
  expect(page).toContain(':required="modal===\'donate\'"');
  expect(page).toContain('donatedTo: input.donatedTo');
  expect(page).not.toContain('Request / reference');
 });

 it('offers Record Destruction directly on eligible expired disposition rows',()=>{
  expect(page).toContain("section.title==='Expired' && (lot.expiredUnits>0 || availableUnits(lot)>0)");
  expect(page).toContain("@click=\"start('destroy',lot)\">Record Destruction</button>");
 });

 it('allows corrections from history while leaving original movement rows visible',()=>{
  expect(page).toContain('h.correctable');
  expect(page).toContain("start('correct-entry',selected,h)");
  expect(page).toContain('v-model="correctedVariantSelection"');
  expect(page).toContain('v-model="input.correctedExpirationDate"');
  expect(page).toContain('h.effective_quantity');
  expect(page).toContain('h.actor_name');
  expect(page).toContain('h.correction_target');
  expect(page).toContain('correctionOf:correctionTarget.value.id');
  expect(page).toContain('Correction Explanation');
  expect(page).toContain('class="correction-form"');
  expect(page).toContain('class="history-entry correction-original-entry"');
  expect(page).toContain('class="correction-fields"');
 });

 it('shows the Record Surplus action in Inventory and reserves Counts & Forecasts for reviewers',()=>{
  expect(page).toContain('Counts &amp; Forecasts');
  expect(page).toContain('Pending Agency Counts for Review');
  expect(page).toContain('v-if="pendingAgencyCounts.length"');
  expect(page).toContain('These counts were submitted by Local Agencies');
  expect(page).toContain('Anticipated Surplus');
  expect(page).toContain('start(\'new\')');
  expect(page).toContain('v-if="reviewer" class="surplus-counts-section"');
  expect(page).toContain('v-if="data && !reviewer" class="button" type="button" @click="start(\'new\')">Record Surplus</button>');
  expect(page).not.toContain('@click="start(\'new\')">Record physical count</button>');
  expect(page).not.toContain("start('reconcile',row.lot)");
 });

 it('lets Admin record a full physical count from Available Inventory',()=>{
  expect(page).toContain('v-if="data?.user.role === \'admin\'" class="button" type="button" @click="start(\'new\')">Record Surplus</button>');
  expect(page).toContain('<span>Agency <span class="required-marker" aria-hidden="true">*</span></span><select');
  expect(page).toContain('const agencyId = reviewer.value ? Number(input.agencyId) : data.value?.user.agencyId;');
  expect(page).toContain('Confirm the combined physical count');
  expect(page).toContain('expectedVersion: lot?.version ?? selected.value?.version ?? 0');
  expect(page).toContain("v-if=\"['confirm', 'destroy', 'donate'].includes(modal)||modal==='new'\"");
  expect(page).toContain("if (modal.value === 'new' || modal.value === 'review')");
  expect(page).toContain("kind: ['new', 'review', 'deduct'].includes(modal.value)");
  expect(page).toContain(':required="modal===\'assign-clinic\' || modal===\'new\'"');
  expect(page).toContain('<span>{{modal===\'confirm\'?\'Actual Storage Clinic\':\'Storage Clinic\'}}<span v-if="modal===\'new\'||modal===\'assign-clinic\'" class="required-marker" aria-hidden="true"> *</span></span><select');
  expect(page).toContain('<span>Expiration Date<span v-if="modal===\'new\'" class="required-marker" aria-hidden="true"> *</span></span><input');
  expect(page).toContain(`<span>{{ modal === 'donate' ? 'Staff Name Attesting to Donation' : 'Staff Name' }}<span v-if="modal==='new'" class="required-marker" aria-hidden="true"> *</span></span><input`);
  expect(page).toContain('<span>Formula Description <span class="required-marker" aria-hidden="true">*</span></span>');
  expect(page).toContain('<span>Form <span class="required-marker" aria-hidden="true">*</span></span>');
  expect(page).toContain('<span>Flavor <span class="required-marker" aria-hidden="true">*</span></span>');
  expect(page).toContain('<span>Package Size <span class="required-marker" aria-hidden="true">*</span></span>');
  expect(page).toContain('class="required-marker" aria-hidden="true"> *</span></span><input');
  expect(page).toContain('Physical Count Date');
  expect(page).toContain("'Physical Count Date'\n                            }}<span v-if=\"modal==='new'\" class=\"required-marker\" aria-hidden=\"true\"> *</span></span><input");
 });

 it('asks users to confirm expired dates before saving a physical count',()=>{
  expect(page).toContain('Expiration date is before today. Check that it was entered correctly.');
  expect(page).toContain('Expired units will be quarantined and unavailable for use.');
  expect(page).toContain('I confirmed that this expiration date is correct.');
  expect(page).toContain('if (expiredCountWarning.value && !confirmedExpiredDate.value)');
 });

 it('renders Inventory and Transfers as color-coded accessible tabs',()=>{
  expect(page).toContain('role="tablist"');
  expect(page).toContain('role="tab"');
  expect(page).toContain(':aria-selected="view===\'inventory\'"');
  expect(page).toContain('role="tabpanel"');
  expect(page).toContain('.surplus-tab[aria-selected="true"]');
  expect(page).toContain("useNuxtData<{ count: number }>('pending-transfer-count')");
  expect(page).toContain('v-if="pendingInventoryTabCount" class="surplus-tab-badge"');
  expect(page).toContain('v-if="pendingTransferTabCount" class="surplus-tab-badge"');
  expect(page).toContain('moveSurplusTab');
  expect(page).not.toContain('id="counts-tab"');
 });

 it('emphasizes lot expiration and unit counts and places count actions below the stable tab row',()=>{
  expect(page).toContain('<h2>Available Inventory</h2>');
  expect(page).toContain('class="inventory-expiration"');
  expect(page).toContain('class="inventory-quantity"');
  expect(page).toContain('class="counts-actions"');
  expect(page).toContain('.counts-actions {display:flex;');
  expect(page.indexOf('class="surplus-views"')).toBeLessThan(page.indexOf('class="counts-actions"'));
 });

 it('does not report empty inventory while the inventory request is loading or failed',()=>{
  expect(page).toContain('status===\'pending\'&&!data');
  expect(page).toContain('Loading inventory…');
  expect(page).toContain(`v-if="status === 'error' && !data"`);
  expect(page).toContain(`v-else-if="status==='success'">No matching inventory.`);
  expect(page).toContain('@click="refresh()">Retry</button>');
  expect(page).toContain('retry: 2');
  expect(page).toContain('HTTP {{ error.statusCode }}');
 });

 it('opens one role-aware inventory action popup instead of the More dropdown',()=>{
  expect(page).toContain("start('edit-inventory',row.lot)\">Edit</button>");
  expect(page).toContain("modal==='edit-inventory'");
  expect(page).toContain("'edit-inventory':'Edit Inventory'");
  expect(page).toContain("deduct:'Update Count'");
  expect(page).toContain("!['history','edit-inventory','use-request'].includes(modal)");
  expect(page).toContain('class="history-product"');
  expect(page).toContain('<span>Expires {{formatInventoryDate(selected.expirationDate)}}</span>\n                    <strong v-if="modal===\'deduct\'">Last Recorded Count: {{selected.onHand}}</strong>');
  expect(page).toContain('<strong v-if="modal!==\'deduct\'">Available Units: {{availableUnits(selected)}}</strong>');
  expect(page).toContain('Inventory History</button>');
  expect(page).toContain('Units to Destroy: <strong>{{selected.expiredUnits + availableUnits(selected)}}</strong>');
  expect(page).toContain('Units to Donate: <strong>{{availableUnits(selected)}}</strong>');
  expect(page).toContain('For inventory corrections only. To fulfill a request, use Use in Request.');
  expect(page).toContain('<label v-if="modal === \'deduct\'">Reason<select v-model="input.reason" required>');
  expect(page).toContain('<option value="Miscount">Miscount</option>');
  expect(page).toContain('<option value="Missing">Missing</option>');
  expect(page).toContain('<option value="Other">Other</option>');
  expect(page).toContain('v-if="modal===\'deduct\'&&input.reason===\'Other\'"');
  expect(page).toContain('v-model="input.otherReason"');
  expect(page).toContain('`Other: ${input.otherReason.trim()}`');
  expect(page).not.toContain('Last Recorded Count: <strong>{{selected.onHand}}</strong>');
  expect(page).toContain("modal === 'deduct' ? 'Updated Count' : 'Units'");
  expect(page).toContain("['new', 'review', 'deduct'].includes(modal.value)");
  expect(page).not.toContain('<option value="Inventory correction">Inventory correction</option>');
  expect(page).not.toContain('<option value="Request fulfillment">Request fulfillment</option>');
  expect(page).toContain("{{selected.clinicId?'Update Clinic':'Assign Clinic'}}");
  expect(page).toContain("modal.value==='assign-clinic'&&selected.value?.clinicId?'Update Clinic'");
  expect(page).toContain("start('assign-clinic',selected)");
  expect(page).toContain("start('deduct',selected)");
  expect(page).toContain('>Update Count</button>');
  expect(page).toContain("start('correct-expiry',selected)");
  expect(page).not.toContain('<summary>More</summary>');
 });

 it('uses catalog Formula Descriptions in selected-lot action dialogs',()=>{
  expect(page).toContain('surplusLotFormulaDescription(selected, productData?.products ?? [])');
  expect(page).toContain('selected ? surplusLotFormulaDescription(selected, productData?.products ?? [])');
  expect(page).toContain('surplusLotFormulaDescription(lot, productData?.products ?? [])');
  expect(page).toContain('surplusLotFormulaDescription } from');
 });

 it('uses title case and shows formula description, location, and expiration in action headers',()=>{
  expect(page).toContain("new:'Record Surplus'");
  expect(page).toContain("confirm:'Confirm Actual Usable, Uncommitted Surplus'");
  expect(page).toContain("donate:'Record Donation'");
  expect(page).toContain("destroy:'Record Verified Destruction'");
  expect(page).toContain("'correct-entry':'Correct Inventory Entry'");
  expect(page).toContain("'correct-expiry':'Correct Verified Expiration Date'");
  expect(page).toContain('<strong :title="surplusLotFormulaDescription(selected, productData?.products ?? [])">{{surplusLotFormulaDescription(selected, productData?.products ?? [])}}</strong>');
  expect(page).toContain('<span>{{agencyName(selected.agencyId)}} · {{selected.clinicName || \'Clinic not specified\'}}</span>');
  expect(page).toContain('<span>Expires {{formatInventoryDate(selected.expirationDate)}}</span>');
  expect(page).not.toContain('[surplusLotFormulaDescription(selected, productData?.products ?? []),formulaFormLabel(selected.form),selected.flavor,selected.packaging]');
 });

 it('formats the Use in Request popup like the inventory edit popup',()=>{
  expect(page).toContain("'use-request':'Use in Request'");
  expect(page).toContain("!['history','edit-inventory','use-request'].includes(modal)");
  expect(page).toContain('Find Request<input');
  expect(page).toContain('Destination Request<select');
  expect(page).toContain('Select a Request</option>');
 });

 it('shows the agency name in inventory product details only for reviewer views',()=>{
  expect(page).toContain('<span class="inventory-location"><template v-if="reviewer">{{agencyName(row.group.agencyId)}} · </template>');
  expect(page).toContain('row.group.clinicName');
 });

 it('formats inventory history dates and product details consistently',()=>{
  expect(page).toContain('{{formatDisplayDate(h.created_at)}}');
  expect(page).toContain('<strong :title="surplusLotFormulaDescription(selected, productData?.products ?? [])">{{surplusLotFormulaDescription(selected, productData?.products ?? [])}}</strong>');
  expect(page).toContain('function movementLabel');
  expect(page).toContain("reconcile:'Physical count'");
  expect(page).toContain('class="history-entry-heading"');
  expect(page).toContain("history:'Inventory History'");
  expect(page).toContain('On Hand {{h.on_hand}}');
  expect(page).toContain('formatDisplayDate(r.counted_at)');
  expect(page).not.toContain('{{ h.created_at }}');
 });
});
