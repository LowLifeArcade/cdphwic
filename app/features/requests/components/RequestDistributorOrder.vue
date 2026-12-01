<script setup lang="ts">
import type { RequestRecord } from '#shared/domain';
import type { DistributorProfile } from '#shared/distributors';
import type { FormulaAuthorization } from '#shared/formulaAuthorizations';
import type { FulfillmentType } from '#shared/fulfillmentAllocations';
import { isMcKessonDistributorName } from '#shared/distributors';
import { unitLabel } from '#shared/quantityLabels';
import { remainingSupplyOrder, supplyPlanWithDistributorPreview } from '#shared/issuanceSupply';
import { validUnitSize } from '#shared/shipmentQuantities';

const props = defineProps<{
    request: Partial<RequestRecord>;
    authorization: FormulaAuthorization;
    publishedShipments?: RequestRecord['shipments'];
    unitsPerCase?: number;
    distributors: DistributorProfile[];
    distributorStatus: 'idle' | 'pending' | 'success' | 'error';
    issuanceSaved: boolean;
    busy: boolean;
    splitOrders: boolean;
    plannedOrders: Array<{index:number;distributor:string;cases:number}>;
    feedback?: { message: string; failed: boolean };
}>();
const emit = defineEmits<{ retryDistributors: []; clearOrder: [index:number]; save: [selection: { distributorId: string; cases: number; unitsPerCase: number; fulfillmentType?: FulfillmentType }] }>();
const distributorId = ref('');
const cases = ref<number | ''>('');
const caseLimitMessage = ref('');
const fulfillmentType = ref<FulfillmentType | ''>('');
const distributor = computed(() => props.distributors.find(item => item.id === distributorId.value));
const specialDistributorSelected = computed(() => !!distributor.value && !isMcKessonDistributorName(distributor.value.name));
const plan = computed(() => remainingSupplyOrder(props.request, props.authorization, props.unitsPerCase, props.publishedShipments));
const recommendedCases = computed(() => plan.value.stillToPlan !== undefined && validUnitSize(props.unitsPerCase)
    ? Math.ceil(plan.value.stillToPlan / props.unitsPerCase!) : undefined);
const maxQuantityReached = computed(() => recommendedCases.value === 0 && plan.value.supply.plannedUnits > 0);
function setCases(value: number | string) {
    if (value === '') {
        cases.value = '';
        caseLimitMessage.value = '';
        return;
    }
    const entered = Number(value);
    const maximum = recommendedCases.value;
    caseLimitMessage.value = Number.isSafeInteger(entered) && maximum !== undefined && entered > maximum
        ? `The recommended amount is ${maximum} ${maximum === 1 ? 'case' : 'cases'}. Adding more would create excess inventory.`
        : '';
    cases.value = Number.isSafeInteger(entered) && entered > 0 && maximum !== undefined
        ? Math.min(entered, maximum)
        : entered;
}
const preview = computed(() => Number.isSafeInteger(cases.value) && Number(cases.value) > 0 &&
    recommendedCases.value !== undefined && Number(cases.value) <= recommendedCases.value ? {
    cases: Number(cases.value),
    distributor: distributor.value?.name,
} : undefined);
const previewPlan = computed(() => supplyPlanWithDistributorPreview(plan.value, preview.value));
const canSave = computed(() => props.issuanceSaved && !props.busy && plan.value.supply.total > 0 &&
    !!distributor.value && Number.isSafeInteger(cases.value) && Number(cases.value) > 0 &&
    recommendedCases.value !== undefined && Number(cases.value) <= recommendedCases.value &&
    validUnitSize(props.unitsPerCase) && (!props.splitOrders || !!fulfillmentType.value));
function saveOrder() {
    if (!canSave.value) return;
    emit('save', {
        distributorId: distributorId.value, cases: Number(cases.value), unitsPerCase: props.unitsPerCase!,
        fulfillmentType: props.splitOrders ? fulfillmentType.value || undefined : undefined,
    });
}
watch(() => props.feedback, feedback => {
    if (feedback && !feedback.failed) {
        cases.value = '';
        caseLimitMessage.value = '';
    }
});
watch(maxQuantityReached, reached => {
    if (reached) caseLimitMessage.value = '';
});
</script>

<template>
    <section class="distributor-order" aria-label="Distributor Order">
        <h4>Distributor Order</h4>
        <div v-if="plan.supply.total > 0" class="order-recommendation" aria-label="Recommended order" aria-live="polite">
            <h5>Recommended Order</h5>
            <p v-if="preview && previewPlan.stillToPlan !== undefined">{{ previewPlan.stillToPlan }} {{ unitLabel(previewPlan.stillToPlan) }} still to plan after this order.</p>
            <p v-else-if="preview">Confirm Units Per Case to calculate the remaining quantity.</p>
            <template v-else-if="plan.orderUnits!==undefined">
                <p v-if="plan.needed">{{plan.needed}} {{unitLabel(plan.needed)}} to cover from distributor orders.</p>
                <strong v-if="plan.cases">{{plan.cases}} {{plan.cases===1?'Case':'Cases'}} × {{plan.unitsPerCase}} {{unitLabel(plan.unitsPerCase)}} = {{plan.orderUnits}} {{unitLabel(plan.orderUnits)}}</strong>
                <strong v-else>No additional order needed.</strong>
            </template>
            <p v-else>Confirm Units Per Case for this formula and its shipments to calculate the recommended order.</p>
        </div>
        <p v-if="plan.supply.total <= 0" class="muted-copy">–</p>
        <template v-else>
            <template v-if="plan.cases !== 0">
            <p v-if="maxQuantityReached" class="muted-copy" role="status">The recommended quantity has been reached, so Distributor and Cases to Plan are disabled to prevent excess inventory. Clear a planned order below to make changes.</p>
            <p class="muted-copy" v-if="!issuanceSaved">Save Issuance before saving a distributor order plan.</p>
            <p class="muted-copy" v-else-if="!validUnitSize(unitsPerCase)">Set Units per Case in Issuance to plan this order.</p>
            <p v-if="distributorStatus === 'error'" class="form-error" role="alert">Distributors could not be loaded.
                <button class="text-button" type="button" @click="emit('retryDistributors')">Retry</button>
            </p>
            <p v-else-if="distributorStatus === 'success' && !distributors.length" class="muted-copy">No distributors are configured.</p>
            <div class="order-fields">
                <label class="field-label">Distributor
                    <select v-model="distributorId" class="form-input" :disabled="busy || maxQuantityReached || !distributors.length">
                        <option value="" disabled>{{ distributorStatus === 'pending' || distributorStatus === 'idle' ? 'Loading Distributors…' : 'Select Distributor' }}</option>
                        <option v-for="distributor in distributors" :key="distributor.id" :value="distributor.id">{{ distributor.name }}</option>
                    </select>
                    <small v-if="specialDistributorSelected" class="special-order-indicator">Special Order</small>
                </label>
                <label v-if="splitOrders" class="field-label">Fulfillment Type
                    <select v-model="fulfillmentType" class="form-input" :disabled="busy">
                        <option value="">Select Type</option>
                        <option value="standard">Standard Order</option>
                        <option value="special">Special Order</option>
                    </select>
                </label>
                <label class="field-label order-cases">Cases to Plan
                    <input :value="cases" class="form-input" type="number" min="1" :max="recommendedCases" step="1" :disabled="busy || maxQuantityReached" @input="setCases(($event.target as HTMLInputElement).value)" />
                </label>
            </div>
            <p v-if="caseLimitMessage" class="form-error" role="alert">{{caseLimitMessage}}</p>
            <div class="order-actions">
                <button v-if="recommendedCases" class="text-button" type="button" :disabled="busy" @click="cases = recommendedCases">Use Recommended Cases</button>
                <button class="button button-secondary" type="button" :disabled="!canSave" @click="saveOrder">Save Planned Order</button>
            </div>
            <p v-if="feedback" :class="feedback.failed ? 'form-error' : 'muted-copy'" :role="feedback.failed ? 'alert' : 'status'">{{ feedback.message }}</p>
            </template>
            <p v-else class="muted-copy">Current supply covers the approved quantity. Clear any existing planned orders below if they are no longer needed.</p>
        </template>
        <div v-if="plannedOrders.length" class="planned-orders" aria-label="Planned distributor orders">
            <div v-for="order in plannedOrders" :key="order.index" class="planned-order">
                <span>{{order.distributor}} · {{order.cases}} {{order.cases===1?'case':'cases'}}<small v-if="!isMcKessonDistributorName(order.distributor)" class="special-order-indicator">Special Order</small></span>
                <button class="text-button" type="button" :disabled="busy" @click="emit('clearOrder',order.index)">Clear</button>
            </div>
        </div>
    </section>
    <slot :preview="preview" />
</template>

<style scoped>
.distributor-order {margin:16px 0;padding:14px;border:1px solid var(--line);border-radius:8px;}
.distributor-order h4 {margin:0 0 8px;font-size:1rem;}
.order-recommendation {margin:12px 0;padding:12px;border-radius:6px;background:light-dark(#eef3ff,#172c46);}
.order-recommendation h5 {margin:0 0 6px;font-size:.95rem;}
.order-recommendation p {margin:0 0 8px;font-size:.875rem;}
.order-recommendation strong {display:block;color:light-dark(#002595,#75baff);}
.order-fields {display:flex;flex-wrap:wrap;gap:10px;align-items:end;}
.order-fields .field-label {flex:1 1 140px;margin:0;}
.order-fields .order-cases {flex:0 0 88px;}
.order-actions {display:flex;flex-wrap:wrap;justify-content:flex-end;gap:12px;margin:4px 0 10px;}
.planned-orders {display:grid;margin:0 0 10px;}
.planned-order {display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 0;border-top:1px solid var(--line);font-size:.9rem;}
.special-order-indicator {display:inline-block;margin-left:6px;padding:2px 6px;border-radius:999px;background:light-dark(#fff0d8,#493214);color:light-dark(#8a4200,#ffc789);font-size:.75rem;font-weight:700;line-height:1.3;}
</style>
