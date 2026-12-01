<script setup lang="ts">
import {unitLabel} from '~/../shared/quantityLabels';
import type {SurplusLot} from '~/../shared/surplus';
import type {RequestShipment} from '~/../shared/requestShipments';
import {formatDisplayDate} from '~/../shared/requestPresentation';
const props=defineProps<{lots:SurplusLot[];sourceLots?:SurplusLot[];selections:Array<{row:RequestShipment;index:number}>;agencies:Array<{id:number;name:string}>;busy:boolean;loaded:boolean;loadError:boolean;message?:string;compact?:boolean}>();
const emit=defineEmits<{select:[lot:SurplusLot,units:number];reserve:[index:number];remove:[index:number];clear:[index:number];refresh:[]}>();
function agency(id?:number){return props.agencies.find(item=>item.id===id)?.name||`Agency ${id??'—'}`;}
function selection(lot:SurplusLot){return props.selections.find(item=>item.row.sourceLotId===lot.id&&!item.row.transferId);}
function expirationDate(item:{row:RequestShipment}){const date=props.sourceLots?.find(lot=>lot.id===item.row.sourceLotId)?.expirationDate;return date?`Exp ${formatDisplayDate(date)}`:undefined;}
</script>
<template>
    <section class="transfer-allocation" :class="{'transfer-allocation-compact':compact}" aria-label="Other Agency Transfer">
        <div class="transfer-heading"><h4>Other Agency Transfer</h4><button type="button" class="text-button" :disabled="busy" @click="emit('refresh')">Refresh Stock</button></div>
        <p v-if="!compact || lots.length" class="muted-copy other-agency-instructions">Reserve Stock asks the sending agency to confirm product, count, and labels needed.</p>
        <p v-if="loadError" role="alert" class="form-error">Unable to load other agency surplus. Refresh Stock to try again.</p>
        <p v-else-if="!loaded" role="status">Loading matching surplus…</p>
        <p v-else-if="!lots.length" class="muted-copy">No matching stock available at other agencies.</p>
        <article v-for="lot in lots" :key="lot.id" class="transfer-lot">
            <div class="surplus-lot-info"><strong>{{agency(lot.agencyId)}}</strong><small>{{lot.clinicName||'Clinic not specified'}}</small><small>Exp {{formatDisplayDate(lot.expirationDate)}}</small><span>{{lot.onHand-lot.reserved}} {{unitLabel(lot.onHand-lot.reserved)}} available</span></div>
            <template v-if="!selection(lot)?.row.transferId">
                <div class="transfer-lot-actions">
                    <label class="field-label transfer-unit-field"><span>Transfer<br />Units</span><input type="number" class="form-input" min="0" :max="lot.onHand-lot.reserved" step="1" :value="selection(lot)?.row.unitsToTransfer??0" :disabled="busy" :aria-label="`Transfer units from ${agency(lot.agencyId)}, ${lot.clinicName||'clinic'}, expires ${lot.expirationDate}`" @input="emit('select',lot,Number(($event.target as HTMLInputElement).value))" /></label>
                    <button type="button" class="button button-secondary" :disabled="busy||!selection(lot)?.row.unitsToTransfer" @click="emit('reserve',selection(lot)!.index)">Reserve Stock</button>
                </div>
            </template>
            <span v-else class="muted-copy">Transfer already reserved below.</span>
        </article>
        <div v-if="selections.length" class="selected-transfers">
            <h5>Allocated Transfers</h5>
            <div v-for="item in selections" :key="item.row.transferId||item.row.sourceLotId||item.index" class="allocated-transfer">
                <div><strong>{{item.row.sourceAgencyName||agency(item.row.sourceAgencyId)}}</strong><small>{{item.row.sourceClinicName||'Clinic not specified'}}</small><small v-if="expirationDate(item)">{{expirationDate(item)}}</small><small v-if="item.row.transferId" class="transfer-reserved-quantity"><strong>{{item.row.unitsToTransfer??0}} {{unitLabel(item.row.unitsToTransfer??0)}} reserved</strong> — See Shipping for status</small><small v-else>{{item.row.unitsToTransfer??0}} {{unitLabel(item.row.unitsToTransfer??0)}} · Selected — not reserved</small></div>
                <template v-if="!item.row.transferId || item.row.transferStatus==='reserved'"><button type="button" class="text-button" :disabled="busy" @click="item.row.transferId?emit('clear',item.index):emit('remove',item.index)">Clear</button></template>
            </div>
        </div>
        <p v-if="message" class="form-error" role="alert">{{message}}</p>
    </section>
</template>
<style scoped>
.transfer-allocation {margin:18px 0;padding:16px;border:1px solid var(--line);border-radius:10px;}
.transfer-allocation-compact {margin:8px 0;padding:10px 12px;}
.transfer-allocation-compact p {margin-top:4px;margin-bottom:14px;}
.transfer-heading {display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.transfer-heading h4,.selected-transfers h5 {margin:0;font-size:1rem;}
.transfer-allocation p {margin:10px 0;font-size:.875rem;}
.transfer-allocation-compact > .other-agency-instructions {font-size:.875rem;line-height:1.5;}
.transfer-lot {display:grid;grid-template-columns:minmax(0,1fr) 140px;gap:12px;align-items:start;padding:12px 0;border-top:1px solid var(--line);}
.allocated-transfer {display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 0;border-top:1px solid var(--line);}
.transfer-lot>div,.allocated-transfer>div {flex:1 1 190px;}
.transfer-lot > .transfer-lot-actions {display:grid;gap:7px;justify-items:end;width:140px;margin-left:auto;}
.transfer-lot .surplus-lot-info {display:grid;gap:3px;}
.transfer-lot .surplus-lot-info > strong,.allocated-transfer > div > strong {font-size:14px;line-height:1.4;}
.surplus-lot-info small {display:block;color:var(--muted);font-size:13px;line-height:1.4;margin:0;}
.surplus-lot-info > span {font-size:14px;line-height:1.4;font-weight:600;}
.allocated-transfer small {display:block;margin:3px 0;color:var(--muted);font-size:13px;line-height:1.4;}
.allocated-transfer .transfer-reserved-quantity {color:var(--blue-accent);font-size:.875rem;line-height:1.5;}
.transfer-lot .transfer-unit-field {box-sizing:border-box;display:grid;flex:0 0 60px;justify-items:end;width:60px;margin:0 0 0 auto;gap:7px;font-size:var(--form-label-size);}
.transfer-unit-field > span {width:100%;line-height:1.2;}
.transfer-unit-field input {box-sizing:border-box;width:60px;max-width:100%;}
.selected-transfers {margin-top:14px;}
</style>
