import { describe, it, expect } from 'vitest';
import { surplusDb } from './helpers/surplusDb';
import { persistSurplusSubmission, createForecast, confirmForecast, submitAgencySurplusCount } from '../server/utils/surplusReports';
import { ensureSurplusLot, executeSurplusCommand, listSurplus } from '../server/utils/surplusStore';
import { listSurplusNotices, refreshSurplusNotices } from '../server/utils/surplusNotices';
import { getDemoUser } from '../server/utils/session';
import { localDate } from '../shared/surplus';
import type { RequestRecord } from '../shared/domain';
const admin = getDemoUser('admin');
const agency = getDemoUser('agency');
const variant = { formulaName: 'Fortini', form: 'ready-to-feed', flavor: '', expirationDate: '2027-12-01' };
describe('surplus reporting and notices', () => {
    it('lets an agency attest and immediately reconcile its physical surplus count', async () => {
        const { db } = surplusDb();
        const count = { operationId:'agency-count-one', formulaName:'Fortini', form:'ready-to-feed', flavor:'', quantity:8, expirationDate:variant.expirationDate, date:localDate(), confirmerName:'Agency Staff', reason:'Initial launch count' };
        const saved = await submitAgencySurplusCount(db, agency, count);
        const retried = await submitAgencySurplusCount(db, agency, count);
        expect(retried).toEqual(saved);
        expect((await listSurplus(db, agency)).lots).toMatchObject([{ id:saved.lotId, agencyId:agency.agencyId, onHand:8, reserved:0 }]);
        const movement = await db.prepare('SELECT kind,actor_id,reason,on_hand FROM surplus_movements WHERE operation_id=?').bind(count.operationId).first<any>();
        expect(movement).toMatchObject({kind:'reconcile',actor_id:agency.id,on_hand:8});
        expect(JSON.parse(movement.reason)).toMatchObject({reason:'Initial launch count',staff:'Agency Staff',date:count.date});
        await submitAgencySurplusCount(db, agency, {...count,operationId:'agency-count-two',quantity:11});
        expect((await listSurplus(db, agency)).lots).toHaveLength(1);
        expect((await listSurplus(db, agency)).lots[0]).toMatchObject({onHand:11,version:2});
    });
    it('keeps package sizes as separate surplus lots',async()=>{
        const {db}=surplusDb();
        const base={operationId:'neosure-small',formulaName:'Similac NeoSure',form:'ready-to-feed',flavor:'',quantity:4,expirationDate:variant.expirationDate,date:localDate(),confirmerName:'Agency Staff'};
        const small=await submitAgencySurplusCount(db,agency,{...base,packaging:'2 fl oz'});
        const large=await submitAgencySurplusCount(db,agency,{...base,operationId:'neosure-large',packaging:'32 fl oz'});
        expect(small.lotId).not.toBe(large.lotId);
        expect((await listSurplus(db,agency)).lots).toEqual(expect.arrayContaining([expect.objectContaining({id:small.lotId,packaging:'2 fl oz'}),expect.objectContaining({id:large.lotId,packaging:'32 fl oz'})]));
    });

    it('rejects invalid agency count values and clinics outside the agency', async () => {
        const { db } = surplusDb();
        const count = { operationId:'agency-count-invalid', formulaName:'Fortini', form:'ready-to-feed', quantity:8, expirationDate:variant.expirationDate, date:localDate(), confirmerName:'Agency Staff' };
        await expect(submitAgencySurplusCount(db, agency, {...count,date:'2999-01-01'})).rejects.toMatchObject({statusCode:400});
        await expect(submitAgencySurplusCount(db, agency, {...count,quantity:0})).rejects.toMatchObject({statusCode:400});
        await expect(submitAgencySurplusCount(db, agency, {...count,clinicId:'other-agency-clinic'})).rejects.toMatchObject({statusCode:400});
        expect((await listSurplus(db, agency)).lots).toHaveLength(0);
    });

    it('persists undated pending reports once and rejects changed retries', async () => {
        const { db } = surplusDb();
        const request = {
            id: 987,
            agencyId: 10,
            surplusItems: [{ productName: 'Fortini', productForm: 'ready-to-feed', units: 4 }],
        } as RequestRecord;
        await persistSurplusSubmission(db, 'submission-123', request, admin, 'same');
        await persistSurplusSubmission(db, 'submission-123', request, admin, 'same');
        expect(await db.prepare('SELECT COUNT(*) AS n FROM surplus_reports').first('n')).toBe(1);
        expect(await db.prepare('SELECT COUNT(*) AS n FROM surplus_lots').first('n')).toBe(0);
        await expect(persistSurplusSubmission(db, 'submission-123', request, admin, 'changed')).rejects.toThrow();
    });
    it('requires agency actual count and variance reason, then reviewer reconciliation', async () => {
        const { db } = surplusDb();
        const f = await createForecast(db, admin, {
            agencyId: agency.agencyId,
            requestRef: 'r',
            ...variant,
            expectedUnits: 8,
            dueDate: localDate(),
        });
        await expect(
            confirmForecast(db, agency, {
                forecastId: f.id,
                quantity: 5,
                date: localDate(),
                expirationDate: variant.expirationDate,
                confirmerName: 'Staff',
            }),
        ).rejects.toThrow();
        const report = await confirmForecast(db, agency, {
            forecastId: f.id,
            quantity: 5,
            date: localDate(),
            expirationDate: variant.expirationDate,
            confirmerName: 'Staff',
            reason: 'Three units were used',
        });
        expect((await listSurplus(db, agency)).lots).toHaveLength(0);
        const lot = await ensureSurplusLot(db, agency.agencyId!, variant);
        await executeSurplusCommand(db, admin, {
            kind: 'reconcile',
            operationId: 'review',
            lotId: lot.id,
            quantity: 5,
            reportId: report.id,
            expectedVersion: 0,
            reason: 'Verified count',
        });
        expect(await db.prepare('SELECT status FROM surplus_forecasts WHERE id=?').bind(f.id).first('status')).toBe(
            'reconciled',
        );
        expect((await listSurplus(db, agency)).lots[0]).toMatchObject({ onHand: 5 });
        await expect(
            executeSurplusCommand(db, agency, { kind: 'deduct', operationId: 'no', lotId: lot.id, quantity: 1 }),
        ).rejects.toThrow();
    });
    it('deduplicates donation/destruction notices at the calendar boundary, including reservations', async () => {
        const { db } = surplusDb();
        const lot = await ensureSurplusLot(db, agency.agencyId!, { ...variant, expirationDate: '2027-01-15' });
        await executeSurplusCommand(
            db,
            admin,
            {
                kind: 'reconcile',
                operationId: 'count',
                lotId: lot.id,
                quantity: 8,
                expectedVersion: 0,
                reason: 'Count',
            },
            '2026-10-26',
        );
        await executeSurplusCommand(
            db,
            admin,
            {
                kind: 'reserve',
                operationId: 'reserve',
                lotId: lot.id,
                quantity: 8,
                destinationAgencyId: 11,
                requestRef: 'r',
            },
            '2026-10-26',
        );
        await refreshSurplusNotices(db, '2026-11-16');
        await refreshSurplusNotices(db, '2026-11-16');
        expect(await db.prepare("SELECT COUNT(*) FROM surplus_notices WHERE kind='donation'").first('COUNT(*)')).toBe(
            1,
        );
        await refreshSurplusNotices(db, '2027-01-16');
        expect(
            await db.prepare("SELECT COUNT(*) FROM surplus_notices WHERE kind='destruction'").first('COUNT(*)'),
        ).toBe(1);
        expect(
            await db.prepare('SELECT on_hand,expired_units FROM surplus_lots WHERE id=?').bind(lot.id).first(),
        ).toEqual({ on_hand: 0, expired_units: 8 });
    });
    it('rejects stale counts and donations outside the 45-to-60-day window', async () => {
        const { db } = surplusDb();
        const lot = await ensureSurplusLot(db, 10, { ...variant, expirationDate: '2026-11-24' });
        await executeSurplusCommand(
            db,
            admin,
            { kind: 'reconcile', operationId: 'c', lotId: lot.id, quantity: 10, expectedVersion: 0, reason: 'Count' },
            '2026-10-26',
        );
        await expect(
            executeSurplusCommand(
                db,
                admin,
                {
                    kind: 'reconcile',
                    operationId: 'stale',
                    lotId: lot.id,
                    quantity: 10,
                    expectedVersion: 0,
                    reason: 'Old count',
                },
                '2026-10-26',
            ),
        ).rejects.toThrow();
        await expect(
            executeSurplusCommand(
                db,
                admin,
                { kind: 'deduct', operationId: 'd', lotId: lot.id, quantity: 1, requestRef: 'r', reason: 'Donation', donatedTo: 'Community Clinic' },
                '2026-10-26',
            ),
        ).rejects.toThrow();
    });
});
it('reconciles a case/whitespace variant into the same existing lot', async () => {
    const { db } = surplusDb();
    const lot = await ensureSurplusLot(db, 10, { ...variant, formulaName: 'fortini', flavor: '  Vanilla   Bean ' });
    const request = {
        id: 1234,
        agencyId: 10,
        surplusItems: [
            {
                productName: 'Fortini',
                productForm: 'ready-to-feed',
                flavor: 'Vanilla Bean',
                units: 4,
                expirationDate: variant.expirationDate,
            },
        ],
    } as RequestRecord;
    await persistSurplusSubmission(db, 'normalized-report', request, admin);
    await executeSurplusCommand(db, admin, {
        kind: 'reconcile',
        operationId: 'normalized-count',
        lotId: lot.id,
        quantity: 4,
        reportId: 'normalized-report:0',
        expectedVersion: 0,
        reason: 'Verified physical count',
    });
    expect(await db.prepare('SELECT on_hand FROM surplus_lots WHERE id=?').bind(lot.id).first('on_hand')).toBe(4);
});
