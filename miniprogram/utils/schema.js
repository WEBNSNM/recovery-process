"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.column = exports.definitions = void 0;
exports.validateRecord = validateRecord;
exports.validateBackup = validateBackup;
exports.definitions = {
    members: { table: 'members', fields: ['name', 'role', 'birthday', 'note'] },
    temperatures: { table: 'temperatures', fields: ['memberId', 'measuredAt', 'value', 'method', 'symptoms', 'note'] },
    medications: { table: 'medications', fields: ['memberId', 'name', 'spec', 'unit', 'dose', 'frequency', 'route', 'prescribedAt', 'plannedDays', 'startDate', 'endDate', 'note'] },
    medicationLogs: { table: 'medication_logs', fields: ['memberId', 'medicationId', 'occurredAt', 'dose', 'missed', 'note'] },
    labs: { table: 'labs', fields: ['memberId', 'testedAt', 'name', 'value', 'unit', 'reference', 'hospital', 'note'] },
    events: { table: 'events', fields: ['memberId', 'occurredAt', 'title', 'detail'] },
    feedings: { table: 'feedings', fields: ['memberId', 'fedAt', 'amountMl', 'feedingType', 'note'] },
    nightWakings: { table: 'night_wakings', fields: ['memberId', 'wokeAt', 'durationMin', 'reasons', 'note'] },
    naps: { table: 'naps', fields: ['memberId', 'startAt', 'endAt', 'durationMin', 'sleepType', 'note'] }
};
const column = (s) => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
exports.column = column;
const ARRAY_FIELDS = new Set(['symptoms', 'reasons']);
const BOOL_FIELDS = new Set(['missed']);
const NUM_FIELDS = new Set(['value', 'dose', 'frequency', 'plannedDays', 'amountMl', 'durationMin']);
function date(value, time = false) {
    if (typeof value !== 'string' || !(time ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?(Z|[+-]\d{2}:\d{2})?$/ : /^\d{4}-\d{2}-\d{2}$/).test(value))
        throw Error('日期时间格式无效');
    const day = value.slice(0, 10);
    const d = new Date(day + 'T00:00:00Z');
    if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== day || !Number.isFinite(new Date(value).getTime()))
        throw Error('日期时间无效');
}
function number(v, min, max = 1e12) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)
        throw Error('数值超出有效范围');
}
function required(v) {
    if (typeof v !== 'string' || !v.trim())
        throw Error('请填写必填字段');
}
function validateRecord(resource, input) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        throw Error('记录格式无效');
    if (input.schemaVersion !== undefined && input.schemaVersion !== 1)
        throw Error('记录版本不支持');
    const out = { schemaVersion: 1 };
    for (const f of exports.definitions[resource].fields) {
        const v = input[f];
        if (ARRAY_FIELDS.has(f))
            out[f] = v ?? [];
        else if (BOOL_FIELDS.has(f))
            out[f] = v ?? false;
        else if (f === 'plannedDays' || f === 'durationMin')
            out[f] = v === undefined || v === '' || v === null ? 0 : Number(v);
        else
            out[f] = v ?? '';
        if (typeof out[f] === 'string' && out[f].length > 10000)
            throw Error('字段过长');
    }
    if (resource === 'members') {
        required(out.name);
        if (!['sick', 'baby', 'general'].includes(out.role || 'general'))
            throw Error('成员类型无效');
        out.role = out.role || 'general';
        if (out.birthday)
            date(out.birthday);
    }
    if (resource === 'temperatures') {
        date(out.measuredAt, true);
        number(out.value, 30, 45);
        if (Math.abs(out.value * 10 - Math.round(out.value * 10)) > 1e-6)
            throw Error('体温仅支持一位小数');
        if (!['腋温', '口温', '耳温', '其他'].includes(out.method))
            throw Error('测量方式无效');
        if (!Array.isArray(out.symptoms) || out.symptoms.some((s) => typeof s !== 'string'))
            throw Error('症状格式无效');
    }
    if (resource === 'medications') {
        required(out.name);
        required(out.unit);
        required(out.route);
        number(out.dose, 0.000001);
        number(out.frequency, 1, 100);
        if (!Number.isInteger(out.frequency))
            throw Error('每日次数需为整数');
        number(out.plannedDays, 0, 3650);
        if (!Number.isInteger(out.plannedDays))
            throw Error('计划疗程天数需为整数');
        if (out.prescribedAt)
            date(out.prescribedAt);
        date(out.startDate);
        if (out.endDate) {
            date(out.endDate);
            if (out.endDate < out.startDate)
                throw Error('结束日期不能早于开始日期');
        }
    }
    if (resource === 'medicationLogs') {
        required(out.medicationId);
        date(out.occurredAt, true);
        number(out.dose, out.missed ? 0 : 0.000001);
        if (typeof out.missed !== 'boolean')
            throw Error('漏服状态无效');
    }
    if (resource === 'labs') {
        date(out.testedAt);
        required(out.name);
        required(out.unit);
        number(out.value, 0);
    }
    if (resource === 'events') {
        date(out.occurredAt, true);
        required(out.title);
    }
    if (resource === 'feedings') {
        date(out.fedAt, true);
        number(out.amountMl, 0, 2000);
        out.feedingType = out.feedingType || '配方奶';
        if (!['母乳', '配方奶', '牛奶', '辅食/其他'].includes(out.feedingType))
            throw Error('喂养类型无效');
    }
    if (resource === 'nightWakings') {
        date(out.wokeAt, true);
        number(out.durationMin, 0, 720);
        if (!Array.isArray(out.reasons) || out.reasons.some((s) => typeof s !== 'string'))
            throw Error('夜醒原因格式无效');
    }
    if (resource === 'naps') {
        date(out.startAt, true);
        if (out.endAt) {
            date(out.endAt, true);
            if (out.endAt < out.startAt)
                throw Error('醒来时间不能早于入睡时间');
            if (!out.durationMin) {
                out.durationMin = Math.max(0, Math.round((Date.parse(out.endAt) - Date.parse(out.startAt)) / 60000));
            }
        }
        number(out.durationMin, 0, 1440);
        out.sleepType = out.sleepType || '午睡';
        if (!['午睡', '小睡', '夜间'].includes(out.sleepType))
            throw Error('睡眠类型无效');
    }
    for (const f of exports.definitions[resource].fields)
        if (!NUM_FIELDS.has(f) && !BOOL_FIELDS.has(f) && !ARRAY_FIELDS.has(f) && typeof out[f] !== 'string')
            throw Error('文本字段格式无效');
    return out;
}
const LEGACY_REQUIRED = ['temperatures', 'medications', 'medicationLogs', 'labs', 'events'];
function validateBackup(b) {
    if (!b || ![1, 2].includes(b.backupVersion) || typeof b.exportedAt !== 'string')
        throw Error('备份版本或结构不支持');
    const out = { backupVersion: b.backupVersion, exportedAt: b.exportedAt };
    for (const k of Object.keys(exports.definitions)) {
        const list = b[k];
        if (list === undefined && !LEGACY_REQUIRED.includes(k)) {
            out[k] = [];
            continue;
        }
        if (!Array.isArray(list) || list.length > 10000)
            throw Error('备份缺少记录列表或过大');
        const ids = new Set();
        out[k] = list.map((x) => {
            if (typeof x.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(x.id) || ids.has(x.id))
                throw Error('备份记录 ID 无效或重复，仅支持字母、数字、下划线和短横线');
            ids.add(x.id);
            return { id: x.id, ...validateRecord(k, x) };
        });
    }
    const ids = new Set(out.medications.map((m) => m.id));
    if (out.medicationLogs.some((l) => !ids.has(l.medicationId)))
        throw Error('服药记录缺少对应方案');
    return out;
}
