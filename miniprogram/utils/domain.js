"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.timeNow = exports.dayNow = void 0;
exports.inRange = inRange;
exports.daysBetween = daysBetween;
exports.medicationDays = medicationDays;
exports.medicationProgress = medicationProgress;
exports.dailyMedicationCounts = dailyMedicationCounts;
exports.dailyMax = dailyMax;
exports.todayFeedingTotal = todayFeedingTotal;
exports.minutesSinceLastFeeding = minutesSinceLastFeeding;
exports.formatDuration = formatDuration;
exports.calcDurationMin = calcDurationMin;
exports.dailyFeedingTotals = dailyFeedingTotals;
exports.dailyWakingCounts = dailyWakingCounts;
exports.wakingReasonStats = wakingReasonStats;
exports.dailyNapMinutes = dailyNapMinutes;
exports.report = report;
exports.cloneRecord = cloneRecord;
const dayNow = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
exports.dayNow = dayNow;
const timeNow = () => `${(0, exports.dayNow)()}T${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
exports.timeNow = timeNow;
function inRange(date, from, to) {
    const day = date.slice(0, 10);
    return day >= from && day <= to;
}
function daysBetween(fromDate, toDate = (0, exports.dayNow)()) {
    if (!fromDate)
        return 0;
    return Math.max(0, Math.round((Date.parse(toDate.slice(0, 10)) - Date.parse(fromDate.slice(0, 10))) / 86400000));
}
function medicationDays(m, today = (0, exports.dayNow)()) {
    const end = m.endDate && m.endDate < today ? m.endDate : today;
    return Math.max(0, Math.round((Date.parse(end) - Date.parse(m.startDate)) / 86400000) + 1);
}
function medicationProgress(m, logs, today = (0, exports.dayNow)()) {
    const takenDays = medicationDays(m, today);
    const prescribedDaysAgo = m.prescribedAt ? daysBetween(m.prescribedAt, today) : daysBetween(m.startDate, today);
    const plannedDays = Number(m.plannedDays) || 0;
    const remainingDays = plannedDays > 0 ? Math.max(0, plannedDays - takenDays) : null;
    const todayLogs = logs.filter(l => l.medicationId === m.id && !l.missed && l.occurredAt.startsWith(today));
    const totalTakenCount = logs.filter(l => l.medicationId === m.id && !l.missed).length;
    return {
        prescribedDaysAgo,
        takenDays,
        plannedDays,
        remainingDays,
        todayCount: todayLogs.length,
        frequency: m.frequency,
        totalTakenCount
    };
}
function dailyMedicationCounts(logs, medicationId = '') {
    const result = {};
    for (const l of logs) {
        if (l.missed)
            continue;
        if (medicationId && l.medicationId !== medicationId)
            continue;
        const d = l.occurredAt.slice(0, 10);
        result[d] = (result[d] ?? 0) + 1;
    }
    return result;
}
function dailyMax(records) {
    const result = {};
    for (const t of records) {
        const d = t.measuredAt.slice(0, 10);
        result[d] = Math.max(result[d] ?? 0, t.value);
    }
    return result;
}
function todayFeedingTotal(feedings, today = (0, exports.dayNow)()) {
    return feedings
        .filter(f => f.fedAt.startsWith(today))
        .reduce((sum, f) => sum + (Number(f.amountMl) || 0), 0);
}
function minutesSinceLastFeeding(feedings, nowMs = Date.now()) {
    if (!feedings.length)
        return null;
    const latest = [...feedings].sort((a, b) => b.fedAt.localeCompare(a.fedAt))[0];
    const t = Date.parse(latest.fedAt);
    if (!Number.isFinite(t))
        return null;
    return Math.max(0, Math.round((nowMs - t) / 60000));
}
function formatDuration(minutes) {
    if (minutes <= 0)
        return '0分钟';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (!h)
        return `${m}分钟`;
    if (!m)
        return `${h}小时`;
    return `${h}小时${m}分`;
}
function calcDurationMin(startAt, endAt) {
    if (!startAt || !endAt)
        return 0;
    const diff = Date.parse(endAt) - Date.parse(startAt);
    if (!Number.isFinite(diff) || diff < 0)
        return 0;
    return Math.round(diff / 60000);
}
function dailyFeedingTotals(feedings) {
    const result = {};
    for (const f of feedings) {
        const d = f.fedAt.slice(0, 10);
        result[d] = (result[d] ?? 0) + (Number(f.amountMl) || 0);
    }
    return result;
}
function dailyWakingCounts(wakings) {
    const result = {};
    for (const w of wakings) {
        const d = w.wokeAt.slice(0, 10);
        result[d] = (result[d] ?? 0) + 1;
    }
    return result;
}
function wakingReasonStats(wakings) {
    const counts = {};
    for (const w of wakings) {
        for (const r of w.reasons || []) {
            counts[r] = (counts[r] ?? 0) + 1;
        }
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}
function dailyNapMinutes(naps, sleepType = '') {
    const result = {};
    for (const n of naps) {
        if (sleepType && n.sleepType !== sleepType)
            continue;
        const d = n.startAt.slice(0, 10);
        const min = Number(n.durationMin) || calcDurationMin(n.startAt, n.endAt || '');
        result[d] = (result[d] ?? 0) + min;
    }
    return result;
}
function report(b, from, to, memberName = '') {
    const temperatures = (b.temperatures || []).filter(t => inRange(t.measuredAt, from, to));
    const meds = (b.medications || []).filter(m => m.startDate <= to && (!m.endDate || m.endDate >= from));
    const logs = (b.medicationLogs || []).filter(l => inRange(l.occurredAt, from, to));
    const labs = (b.labs || []).filter(l => inRange(l.testedAt, from, to));
    const events = (b.events || []).filter(e => inRange(e.occurredAt, from, to));
    const feedings = (b.feedings || []).filter(f => inRange(f.fedAt, from, to));
    const wakings = (b.nightWakings || []).filter(w => inRange(w.wokeAt, from, to));
    const naps = (b.naps || []).filter(n => inRange(n.startAt, from, to));
    const lines = [
        `${memberName ? `【${memberName}】` : ''}康程病程报告：${from} 至 ${to}`,
        '每日最高体温：',
        ...Object.entries(dailyMax(temperatures))
            .sort()
            .map(([d, v]) => `${d}：${v.toFixed(1)}℃`),
        '异常体温记录：',
        ...temperatures
            .filter(t => t.value >= 37.3 || t.value < 36)
            .map(t => `${t.measuredAt.replace('T', ' ')}：${t.value}℃ ${t.method} ${t.note}`),
        '用药方案：',
        ...meds.map(m => `${m.name}（${m.spec}）：${m.dose}${m.unit}/次，每日${m.frequency}次，${m.route}；${m.prescribedAt ? `开药日 ${m.prescribedAt}，` : ''}${m.startDate} 至 ${m.endDate || '持续中'}${m.plannedDays ? `（计划${m.plannedDays}天）` : ''}；${m.note}`),
        '实际服药/输液记录：',
        ...logs.map(l => `${l.occurredAt} ${b.medications.find(m => m.id === l.medicationId)?.name || '未知药物'}：${l.missed ? '漏服' : l.dose + (b.medications.find(m => m.id === l.medicationId)?.unit || '')} ${l.note}`),
        '主要症状与备注：',
        ...temperatures
            .filter(t => t.symptoms.length || t.note)
            .map(t => `${t.measuredAt}：${t.symptoms.join('、')} ${t.note}`),
        '化验：',
        ...labs.map(l => `${l.testedAt} ${l.name}：${l.value} ${l.unit}；参考 ${l.reference || '未填'}；${l.hospital} ${l.note}`),
        '重要病程事件：',
        ...events.map(e => `${e.occurredAt} ${e.title}：${e.detail}`)
    ];
    if (feedings.length) {
        lines.push('每日吃奶总量：', ...Object.entries(dailyFeedingTotals(feedings))
            .sort()
            .map(([d, v]) => `${d}：${v}ml`));
    }
    if (wakings.length) {
        lines.push('夜醒统计：', ...Object.entries(dailyWakingCounts(wakings))
            .sort()
            .map(([d, v]) => `${d}：夜醒 ${v} 次`), '夜醒原因分布：' + wakingReasonStats(wakings).map(([r, c]) => `${r}(${c}次)`).join('、'));
    }
    if (naps.length) {
        lines.push('每日午睡/睡眠时长：', ...Object.entries(dailyNapMinutes(naps))
            .sort()
            .map(([d, v]) => `${d}：${formatDuration(v)}`));
    }
    lines.push('此摘要仅供记录与复诊沟通，不自动诊断或推荐用药。');
    return lines.join('\n');
}
function cloneRecord(value) {
    return JSON.parse(JSON.stringify(value));
}
