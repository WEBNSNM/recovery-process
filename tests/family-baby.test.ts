import { describe, it, expect } from 'vitest';
import { validateRecord, validateBackup } from '../server/schema';
import {
    medicationProgress,
    dailyMedicationCounts,
    todayFeedingTotal,
    minutesSinceLastFeeding,
    dailyFeedingTotals,
    dailyWakingCounts,
    wakingReasonStats,
    dailyNapMinutes,
    formatDuration
} from '../src/domain';

describe('family members and baby care', () => {
    it('validates family members and rejects invalid role', () => {
        const m = validateRecord('members', { name: '小宝', role: 'baby', birthday: '2024-12-01' });
        expect(m).toMatchObject({ name: '小宝', role: 'baby', birthday: '2024-12-01' });
        expect(() => validateRecord('members', { name: '测试', role: 'unknown' })).toThrow();
    });

    it('validates feedings, night wakings and auto-calculates nap duration', () => {
        const feed = validateRecord('feedings', { memberId: 'b1', fedAt: '2026-12-14T08:30', amountMl: 180, feedingType: '配方奶' });
        expect(feed.amountMl).toBe(180);

        const wake = validateRecord('nightWakings', { memberId: 'b1', wokeAt: '2026-12-14T02:15', durationMin: 15, reasons: ['饿了', '尿湿/换尿布'] });
        expect(wake.reasons).toEqual(['饿了', '尿湿/换尿布']);

        const nap = validateRecord('naps', { memberId: 'b1', startAt: '2026-12-14T13:00', endAt: '2026-12-14T14:45', sleepType: '午睡' });
        expect(nap.durationMin).toBe(105);

        expect(() => validateRecord('naps', { memberId: 'b1', startAt: '2026-12-14T14:00', endAt: '2026-12-14T13:00', sleepType: '午睡' })).toThrow();
    });

    it('computes medication progress and daily medication counts', () => {
        const med = {
            id: 'm1', name: '阿莫西林', spec: '0.5g', unit: '粒', dose: 1, frequency: 3, route: '口服',
            prescribedAt: '2026-12-10', plannedDays: 7, startDate: '2026-12-11', note: ''
        };
        const logs = [
            { id: 'l1', medicationId: 'm1', occurredAt: '2026-12-14T08:00', dose: 1, missed: false, note: '' },
            { id: 'l2', medicationId: 'm1', occurredAt: '2026-12-14T13:00', dose: 1, missed: false, note: '' },
            { id: 'l3', medicationId: 'm1', occurredAt: '2026-12-14T19:00', dose: 0, missed: true, note: '' }
        ];
        const progress = medicationProgress(med, logs, '2026-12-14');
        expect(progress.prescribedDaysAgo).toBe(4);
        expect(progress.takenDays).toBe(4);
        expect(progress.remainingDays).toBe(3);
        expect(progress.todayCount).toBe(2);
        expect(dailyMedicationCounts(logs, 'm1')).toEqual({ '2026-12-14': 2 });
    });

    it('computes baby feeding, night waking and nap statistics', () => {
        const feedings = [
            { id: 'f1', fedAt: '2026-12-14T07:00', amountMl: 180, feedingType: '配方奶', note: '' },
            { id: 'f2', fedAt: '2026-12-14T11:30', amountMl: 150, feedingType: '牛奶', note: '' }
        ];
        expect(todayFeedingTotal(feedings, '2026-12-14')).toBe(330);
        expect(dailyFeedingTotals(feedings)).toEqual({ '2026-12-14': 330 });
        expect(minutesSinceLastFeeding(feedings, Date.parse('2026-12-14T13:00'))).toBe(90);
        expect(formatDuration(90)).toBe('1小时30分');

        const wakings = [
            { id: 'w1', wokeAt: '2026-12-14T01:30', durationMin: 10, reasons: ['饿了'], note: '' },
            { id: 'w2', wokeAt: '2026-12-14T04:10', durationMin: 5, reasons: ['饿了', '口渴'], note: '' }
        ];
        expect(dailyWakingCounts(wakings)).toEqual({ '2026-12-14': 2 });
        expect(wakingReasonStats(wakings)[0]).toEqual(['饿了', 2]);

        const naps = [
            { id: 'n1', startAt: '2026-12-14T13:00', endAt: '2026-12-14T14:30', durationMin: 90, sleepType: '午睡', note: '' }
        ];
        expect(dailyNapMinutes(naps, '午睡')).toEqual({ '2026-12-14': 90 });
    });

    it('supports backupVersion 2 with members and baby records', () => {
        const b = validateBackup({
            backupVersion: 2,
            exportedAt: '2026-12-14T10:00:00Z',
            members: [{ id: 'u1', name: '小宝', role: 'baby' }],
            temperatures: [], medications: [], medicationLogs: [], labs: [], events: [],
            feedings: [{ id: 'f1', memberId: 'u1', fedAt: '2026-12-14T08:00', amountMl: 160, feedingType: '配方奶' }],
            nightWakings: [],
            naps: []
        });
        expect(b.members).toHaveLength(1);
        expect(b.feedings).toHaveLength(1);
    });
});
