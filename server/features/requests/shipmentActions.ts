import type { RequestRecord } from '../../../shared/domain';
import { cancelTransferInventory } from '../../utils/requestTransferInventory';
import { applyShipmentDeletion } from '../../../shared/shipmentDeletion';
import { applyShipmentPolicy, type ShipmentPolicyCommand } from '../../../shared/shipmentPolicy';
import { applyShipmentCaseCommand, type ShipmentCaseCommand } from '../../../shared/shipmentCaseTracking';
import { requestShipments, resolveShipmentCommandIndex } from '../../../shared/requestShipments';
import { nextRecord, writeRecord } from './persistence';
import { keepSplitFulfillmentOpen } from './shipmentReceipts';

export async function deleteSubmittedShipment(db: D1Database, previous: RequestRecord, index: number, actorId: number, shipmentId?: string) {
    const rows = requestShipments(previous);
    const targetIndex = resolveShipmentCommandIndex(previous.shipmentDrafts ?? rows, { index, shipmentId });
    const row = shipmentId ? rows.find(item => item.shipmentId === shipmentId) : previous.shipmentDrafts?.[targetIndex] ?? rows[index];
    const steps = row ? await cancelTransferInventory(db, previous, row, actorId) : [];
    return writeRecord(
        db,
        previous,
        nextRecord(previous, applyShipmentDeletion(previous, index, actorId, undefined, shipmentId)),
        false,
        steps,
    );
}

export async function updateSubmittedShipmentCases(
    db: D1Database,
    previous: RequestRecord,
    command: ShipmentCaseCommand,
    actorId: number,
    actorSide: 'agency'|'reviewer' = 'reviewer',
) {
    let updates = applyShipmentCaseCommand(previous, command, actorId, undefined, actorSide);
    updates = keepSplitFulfillmentOpen(previous, updates);
    if (command.action === 'replacement' && previous.shipmentDrafts && updates.shipments) {
        const plannedIds = new Set(previous.shipmentDrafts.map(row => row.shipmentId));
        const added = updates.shipments.filter(row => row.replacementFor !== undefined && !plannedIds.has(row.shipmentId));
        updates.shipmentDrafts = [...previous.shipmentDrafts];
        for (const replacement of added) {
            const original = updates.shipments[replacement.replacementFor!];
            const originalDraftIndex = original?.shipmentId
                ? updates.shipmentDrafts.findIndex(row => row.shipmentId === original.shipmentId)
                : -1;
            updates.shipmentDrafts.splice(originalDraftIndex >= 0 ? originalDraftIndex + 1 : updates.shipmentDrafts.length, 0, replacement);
        }
    }
    return writeRecord(db, previous, nextRecord(previous, updates), false);
}

export async function updateSubmittedShipmentPolicy(
    db: D1Database,
    previous: RequestRecord,
    command: ShipmentPolicyCommand,
    actor: number,
) {
    return writeRecord(db, previous, nextRecord(previous, applyShipmentPolicy(previous, command, actor)), false);
}

export async function persistShipmentEvidence(
    db: D1Database,
    previous: RequestRecord,
    index: number,
    expectedIssue: string,
    patch: Partial<NonNullable<NonNullable<RequestRecord['shipments']>[number]['issue']>>,
    shipmentId?: string,
) {
    const rows = requestShipments(previous);
    const targetIndex = resolveShipmentCommandIndex(rows, { index, shipmentId });
    const row = rows[targetIndex];
    if (!row?.issue || JSON.stringify(row.issue) !== expectedIssue) {
        throw Object.assign(new Error('Issue changed. Refresh before adding evidence.'), {
            statusCode: 409,
            statusMessage: 'Issue changed. Refresh before adding evidence.',
        });
    }
    rows[targetIndex] = {
        ...row,
        issue: {
            ...row.issue,
            ...patch,
        },
    };
    return writeRecord(
        db,
        previous,
        nextRecord(previous, {
            shipments: rows,
        }),
        false,
    );
}
