<script setup lang="ts">
import {unitLabel} from '~/../shared/quantityLabels';
import type {RequestRecord} from '~/../shared/domain';
import type {FormulaAuthorization} from '~/../shared/formulaAuthorizations';
import {remainingSupplyOrder,supplyPlanWithDistributorPreview,type DistributorOrderPreview} from '~/../shared/issuanceSupply';
const props=defineProps<{request:Partial<RequestRecord>;authorization:FormulaAuthorization;unitsPerCase?:number;formulaDescription?:string;publishedShipments?:RequestRecord['shipments'];orderPreview?:DistributorOrderPreview}>();
const formulaLabel = computed(() => props.formulaDescription?.trim() || props.authorization.formulaName || props.authorization.productName);
const plan=computed(()=>remainingSupplyOrder(props.request,props.authorization,props.unitsPerCase??props.authorization.unitsPerCase,props.publishedShipments));
const sourceRows=computed(()=>plan.value.supply.rows.filter(row=>row.kind!=='surplus'));
const previewPlan = computed(() => supplyPlanWithDistributorPreview(plan.value, props.orderPreview));
const previewRows = computed(() => previewPlan.value.previewRow ? [previewPlan.value.previewRow] : []);
const surplusRows=computed(()=>[{key:'planned-surplus',kind:'surplus' as const,label:'Expected Surplus',units:previewPlan.value.surplus}]);
</script>
<template>
    <section class="supply-plan" :aria-label="`Supply Plan for ${formulaLabel}`">
        <h4>Supply Plan</h4>
        <p class="supply-plan-formula">{{ formulaLabel }}</p>
        <p class="approved-total">{{plan.supply.total}} {{unitLabel(plan.supply.total)}} Approved</p>
        <RequestSupplySources :rows="sourceRows" />
        <div v-if="previewRows.length" class="order-preview" aria-live="polite">
            <RequestSupplySources :rows="previewRows" />
            <small>Unsaved Order</small>
        </div>
        <p v-if="!orderPreview && plan.supply.total > 0 && plan.supply.plannedUnits" class="draft-coverage">In distributor drafts: <strong>{{plan.supply.plannedUnits}} {{unitLabel(plan.supply.plannedUnits)}}</strong>.<template v-if="plan.stillToPlan===0"> Drafts cover the recommendation. Review and send ETA in Shipping.</template><template v-else-if="plan.stillToPlan!==undefined"> Still to plan: {{plan.stillToPlan}} {{unitLabel(plan.stillToPlan)}}.</template></p>
        <p v-if="plan.supply.unknownPlannedUnits" class="muted-copy">A distributor draft needs Units Per Case before its planned quantity can be calculated.</p>
        <RequestSupplySources :rows="surplusRows" />
        <p v-if="!orderPreview && plan.needed&&plan.surplus!==undefined" class="muted-copy">Expected surplus includes the recommended whole-case order.</p>
        <p v-if="sourceRows.some(row=>row.kind==='transfer'&&row.pending)" class="muted-copy">Selected transfer quantities are included above. Reserve Stock in Issuance to confirm the allocations.</p>
        <p v-if="plan.supply.local>plan.supply.total" class="plan-warning" role="status">On Hand allocations exceed the approved total. Review the assigned quantities.</p>
    </section>
</template>
<style scoped>
.supply-plan {margin-top:18px;padding:16px;border:2px solid light-dark(#002595,#75baff);border-radius:10px;background:var(--surface);}
.supply-plan h4 {margin:0 0 4px;font-size:1rem;}
.supply-plan-formula {margin:0 0 8px;font-size:1.15rem;font-weight:750;line-height:1.3;}
.supply-plan .approved-total {margin:0 0 10px;color:light-dark(#002595,#75baff);font-size:1.15rem;font-weight:700;line-height:1.35;}
.order-preview {border-top:1px solid var(--line);}
.order-preview small {color:var(--muted);}
.supply-plan .muted-copy,.plan-warning,.draft-coverage {margin:8px 0 0;font-size:.875rem;}
.plan-warning {color:light-dark(#8a4200,#ffc789);}
</style>
