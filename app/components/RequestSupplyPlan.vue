<script setup lang="ts">
import {unitLabel} from '~/../shared/quantityLabels';
import type {RequestRecord} from '~/../shared/domain';
import type {FormulaAuthorization} from '~/../shared/formulaAuthorizations';
import {remainingSupplyOrder,supplyPlanWithDistributorPreview,type DistributorOrderPreview} from '~/../shared/issuanceSupply';
const props=defineProps<{request:Partial<RequestRecord>;authorization:FormulaAuthorization;unitsPerCase?:number;formulaDescription?:string;publishedShipments?:RequestRecord['shipments'];orderPreview?:DistributorOrderPreview}>();
const formulaLabel = computed(() => props.formulaDescription?.trim() || props.authorization.formulaName || props.authorization.productName);
const plan=computed(()=>remainingSupplyOrder(props.request,props.authorization,props.unitsPerCase??props.authorization.unitsPerCase,props.publishedShipments));
const pendingDistributorRow=computed(()=>{
    if(props.orderPreview||plan.value.supply.plannedUnits||!plan.value.cases||plan.value.orderUnits===undefined)return undefined;
    return {key:'pending-distributor-order',kind:'distributor' as const,label:'Pending Distributor Order',units:plan.value.orderUnits,cases:plan.value.cases,unitsPerCase:plan.value.unitsPerCase,stage:'planned' as const};
});
const sourceRows=computed(()=>[
    ...plan.value.supply.rows.filter(row=>row.kind!=='surplus'),
    ...(pendingDistributorRow.value?[pendingDistributorRow.value]:[]),
]);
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
        <p v-if="plan.supply.rows.some(row=>row.kind==='distributor'&&row.stage==='planned')" class="muted-copy shipping-next-step">Send the ETA in Shipping when ready.</p>
        <div v-if="previewRows.length" class="order-preview" aria-live="polite">
            <RequestSupplySources :rows="previewRows" />
            <small>Unsaved Order</small>
        </div>
        <p v-if="plan.supply.unknownPlannedUnits" class="muted-copy">A distributor draft needs Units Per Case before its planned quantity can be calculated.</p>
        <RequestSupplySources :rows="surplusRows" />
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
.supply-plan .muted-copy,.plan-warning {margin:8px 0 0;font-size:.875rem;}
.shipping-next-step {color:var(--blue-accent);font-weight:600;}
.plan-warning {color:light-dark(#8a4200,#ffc789);}
</style>
