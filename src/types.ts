export type MemberRole = 'sick' | 'baby' | 'general';

export type Member = {
    id: string;
    name: string;
    role: MemberRole;
    birthday?: string;
    note: string;
};

export type Temperature = {
    id: string;
    memberId?: string;
    measuredAt: string;
    value: number;
    method: string;
    symptoms: string[];
    note: string;
};

export type Medication = {
    id: string;
    memberId?: string;
    name: string;
    spec: string;
    unit: string;
    dose: number;
    frequency: number;
    route: string;
    prescribedAt?: string;
    plannedDays?: number;
    startDate: string;
    endDate?: string;
    note: string;
};

export type MedicationLog = {
    id: string;
    memberId?: string;
    medicationId: string;
    occurredAt: string;
    dose: number;
    missed: boolean;
    note: string;
};

export type Lab = {
    id: string;
    memberId?: string;
    testedAt: string;
    name: string;
    value: number;
    unit: string;
    reference: string;
    hospital: string;
    note: string;
};

export type Event = {
    id: string;
    memberId?: string;
    occurredAt: string;
    title: string;
    detail: string;
};

export type Feeding = {
    id: string;
    memberId?: string;
    fedAt: string;
    amountMl: number;
    feedingType: string;
    note: string;
};

export type NightWaking = {
    id: string;
    memberId?: string;
    wokeAt: string;
    durationMin: number;
    reasons: string[];
    note: string;
};

export type Nap = {
    id: string;
    memberId?: string;
    startAt: string;
    endAt?: string;
    durationMin: number;
    sleepType: string;
    note: string;
};

export type Backup = {
    backupVersion: number;
    exportedAt: string;
    members?: Member[];
    temperatures: Temperature[];
    medications: Medication[];
    medicationLogs: MedicationLog[];
    labs: Lab[];
    events: Event[];
    feedings?: Feeding[];
    nightWakings?: NightWaking[];
    naps?: Nap[];
};

export const symptoms = ['畏寒', '肌肉酸痛', '关节痛', '皮疹', '咳嗽', '乏力', '其他'];
export const wakingReasons = ['饿了', '尿湿/换尿布', '哭闹/做梦', '口渴', '冷/热', '出牙/不适', '找妈妈', '其他'];
export const feedingTypes = ['配方奶', '母乳', '牛奶', '辅食/其他'];
export const sleepTypes = ['午睡', '小睡', '夜间'];
export const labNames = ['铁蛋白 Ferritin', 'CRP', '血沉 ESR', '白细胞 WBC', '中性粒细胞', '血红蛋白 Hb', '血小板 PLT', 'ALT', 'AST', 'LDH', '甘油三酯 TG', '纤维蛋白原'];
