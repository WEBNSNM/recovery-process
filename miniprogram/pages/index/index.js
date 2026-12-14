const { request } = require('../../utils/api')
const {
  dayNow,
  timeNow,
  inRange,
  medicationProgress,
  dailyMedicationCounts,
  dailyMax,
  todayFeedingTotal,
  minutesSinceLastFeeding,
  formatDuration,
  calcDurationMin,
  dailyFeedingTotals,
  dailyWakingCounts,
  wakingReasonStats,
  dailyNapMinutes,
  report
} = require('../../utils/domain')
const { validateRecord, validateBackup } = require('../../utils/schema')

const symptomOptions = ['畏寒', '肌肉酸痛', '关节痛', '皮疹', '咳嗽', '乏力', '其他']
const wakingReasonOptions = ['饿了', '尿湿/换尿布', '哭闹/做梦', '口渴', '冷/热', '出牙/不适', '找妈妈', '其他']
const labNames = [
  '铁蛋白 Ferritin', 'CRP', '血沉 ESR', '白细胞 WBC', '中性粒细胞',
  '血红蛋白 Hb', '血小板 PLT', 'ALT', 'AST', 'LDH', '甘油三酯 TG', '纤维蛋白原'
]
const roleLabelMap = { sick: '生病护理', baby: '2岁宝宝', general: '通用' }
const roleValues = ['baby', 'sick', 'general']
const roleLabels = ['2岁宝宝', '生病护理', '通用']

const viewTitleMap = {
  members: '家庭成员管理',
  medications: '用药管理',
  temperatures: '体温记录',
  labs: '化验记录',
  feedings: '吃奶记录',
  nightWakings: '夜醒记录',
  naps: '午睡与睡眠'
}

const apiPathMap = {
  members: '/members',
  temperatures: '/temperatures',
  medications: '/medications',
  medicationLogs: '/medication-logs',
  labs: '/labs',
  events: '/events',
  feedings: '/feedings',
  nightWakings: '/night-wakings',
  naps: '/naps'
}

const f = (key, label, type = 'text', options = [], optionLabels = null) => ({ key, label, type, options, optionLabels })

const forms = {
  members: [
    f('name', '家人称呼（如：小宝、爸爸、妈妈）'),
    f('role', '关注类型（决定首页专属事项）', 'select', roleValues, roleLabels),
    f('birthday', '出生日期（可空）', 'date'),
    f('note', '备注', 'textarea')
  ],
  temperatures: [
    f('measuredAt', '测量日期和时间', 'datetime'),
    f('value', '体温（℃）', 'digit'),
    f('method', '测量方式', 'select', ['耳温', '腋温', '口温', '其他']),
    f('symptoms', '伴随症状', 'symptoms'),
    f('note', '备注', 'textarea')
  ],
  medications: [
    f('name', '药品名称'),
    f('spec', '规格（如 4mg/片，可空）'),
    f('unit', '每次剂量单位（片/ml/袋）'),
    f('dose', '每次剂量', 'digit'),
    f('frequency', '每日几次', 'number'),
    f('route', '给药途径', 'select', ['口服', '静脉输液', '肌注', '外用/其他']),
    f('prescribedAt', '医生开药日期', 'date'),
    f('plannedDays', '计划吃几天（0 表示长期/未定）', 'number'),
    f('startDate', '开始吃药日期', 'date'),
    f('endDate', '停药日期（在服可留空）', 'date'),
    f('note', '医生交代及备注', 'textarea')
  ],
  medicationLogs: [
    f('medicationId', '选择处方药品', 'medication'),
    f('occurredAt', '服药时间', 'datetime'),
    f('dose', '实际剂量', 'digit'),
    f('missed', '是否漏服', 'switch'),
    f('note', '备注', 'textarea')
  ],
  labs: [
    f('testedAt', '检测日期', 'date'),
    f('name', '指标名称'),
    f('value', '数值', 'digit'),
    f('unit', '单位'),
    f('reference', '参考范围（可空）'),
    f('hospital', '医院（可空）'),
    f('note', '备注', 'textarea')
  ],
  feedings: [
    f('fedAt', '吃奶时间', 'datetime'),
    f('amountMl', '奶量（ml）', 'digit'),
    f('feedingType', '类型', 'select', ['配方奶', '母乳', '牛奶', '辅食/其他']),
    f('note', '备注', 'textarea')
  ],
  nightWakings: [
    f('wokeAt', '夜醒时间', 'datetime'),
    f('durationMin', '清醒持续分钟（可填0）', 'number'),
    f('reasons', '夜醒原因（可多选）', 'reasons'),
    f('note', '备注 / 安抚方式', 'textarea')
  ],
  naps: [
    f('sleepType', '睡眠类型', 'select', ['午睡', '小睡', '夜间']),
    f('startAt', '入睡时间', 'datetime'),
    f('endAt', '醒来时间（可空）', 'datetime'),
    f('durationMin', '时长（分钟，填醒来时间自动计算）', 'number'),
    f('note', '备注', 'textarea')
  ]
}

function blank(k, memberId = '') {
  return {
    members: { name: '', role: 'baby', birthday: '', note: '' },
    temperatures: { memberId, measuredAt: timeNow(), value: '', method: '耳温', symptoms: [], note: '' },
    medications: {
      memberId, name: '', spec: '', unit: '片', dose: '', frequency: 1, route: '口服',
      prescribedAt: dayNow(), plannedDays: 0, startDate: dayNow(), endDate: '', note: ''
    },
    medicationLogs: { memberId, medicationId: '', occurredAt: timeNow(), dose: '', missed: false, note: '' },
    labs: { memberId, testedAt: dayNow(), name: 'CRP', value: '', unit: '', reference: '', hospital: '', note: '' },
    feedings: { memberId, fedAt: timeNow(), amountMl: 180, feedingType: '配方奶', note: '' },
    nightWakings: { memberId, wokeAt: timeNow(), durationMin: 10, reasons: [], note: '' },
    naps: { memberId, sleepType: '午睡', startAt: timeNow(), endAt: '', durationMin: 0, note: '' }
  }[k]
}

function formatTodayLabel() {
  const d = new Date()
  const w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  return `${d.getMonth() + 1}月${d.getDate()}日 · ${w}`
}

function filterByMember(list, memberId, hasMembers) {
  if (!memberId) return list
  return list.filter(x => x.memberId === memberId || (!hasMembers && !x.memberId))
}

Page({
  data: {
    todayLabel: formatTodayLabel(),
    accessKey: '',
    tab: 'home',
    view: '',
    viewTitle: '',
    members: [],
    currentMemberId: '',
    currentMember: null,
    currentRole: 'general',
    roleLabelMap,
    // 全量缓存，便于秒切成员和生成家庭总览
    allData: {
      temperatures: [], medications: [], medicationLogs: [], labs: [], events: [],
      feedings: [], nightWakings: [], naps: []
    },
    // 当前成员视图数据
    temperatures: [],
    medications: [],
    medicationLogs: [],
    labs: [],
    events: [],
    feedings: [],
    nightWakings: [],
    naps: [],
    activeMeds: [],
    todayTakenTotal: 0,
    todayPlanTotal: 0,
    maxToday: '—',
    sinceLastFeedText: '暂无',
    lastFeedTimeText: '还未记录吃奶',
    todayFeedingMl: 0,
    todayFeedingCount: 0,
    todayWakingCount: 0,
    latestWakingShort: '暂无记录',
    todayNapText: '0分钟',
    todayNapCount: 0,
    recentFeed: [],
    familySummaries: [],
    // 表单状态
    resource: 'medications',
    fields: [],
    form: {},
    editId: '',
    logMode: false,
    error: '',
    busy: false,
    symptomOptions: symptomOptions.map(s => ({ name: s, checked: false })),
    reasonOptions: wakingReasonOptions.map(s => ({ name: s, checked: false })),
    labNames,
    medNames: [],
    selectedMedName: '',
    // 曲线与报告状态
    rangeDays: 7,
    from: dayNow(),
    to: dayNow(),
    medFilterNames: ['全部药品'],
    medFilterIndex: 0,
    labKeys: [],
    labIndex: 0,
    wakingReasonSummary: '',
    summary: ''
  },

  onLoad() {
    this.setData({
      accessKey: wx.getStorageSync('kangcheng-access-key') || '',
      currentMemberId: wx.getStorageSync('kangcheng-member-id') || '',
      from: new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10),
      to: dayNow()
    })
    this.reload()
  },

  keyInput(e) {
    this.setData({ accessKey: e.detail.value })
  },

  connect() {
    wx.setStorageSync('kangcheng-access-key', this.data.accessKey)
    this.reload()
  },

  async reload() {
    this.setData({ busy: true, error: '' })
    try {
      const [mRes, t, m, ml, l, e, fRes, wRes, nRes] = await Promise.all([
        request('/members'),
        request('/temperatures'),
        request('/medications'),
        request('/medication-logs'),
        request('/labs'),
        request('/events'),
        request('/feedings'),
        request('/night-wakings'),
        request('/naps')
      ])
      const members = (mRes.data || []).map(x => ({
        ...x,
        initial: (x.name || '家').slice(0, 1),
        roleLabel: roleLabelMap[x.role] || '通用'
      }))
      let currentMemberId = this.data.currentMemberId
      if (members.length && !members.some(x => x.id === currentMemberId)) {
        currentMemberId = members[0].id
        wx.setStorageSync('kangcheng-member-id', currentMemberId)
      }
      if (!members.length) currentMemberId = ''

      const allData = {
        temperatures: t.data || [],
        medications: m.data || [],
        medicationLogs: ml.data || [],
        labs: l.data || [],
        events: e.data || [],
        feedings: fRes.data || [],
        nightWakings: wRes.data || [],
        naps: nRes.data || []
      }
      this.setData({ members, currentMemberId, allData })
      this.computeMemberView()
    } catch (err) {
      this.setData({ error: err.message || '连接失败' })
    } finally {
      this.setData({ busy: false })
    }
  },

  computeMemberView() {
    const { members, currentMemberId, allData } = this.data
    const today = dayNow()
    const hasMembers = members.length > 0
    const currentMember = members.find(x => x.id === currentMemberId) || null
    const currentRole = currentMember ? currentMember.role : 'general'

    // 构建全家成员今日总结卡片
    const familySummaries = members.map(mem => {
      const mTemps = allData.temperatures.filter(x => x.memberId === mem.id)
      const mLogs = allData.medicationLogs.filter(x => x.memberId === mem.id)
      const mMeds = allData.medications.filter(x => x.memberId === mem.id).map(x => ({ ...x, ...medicationProgress(x, mLogs, today) }))
      const mActive = mMeds.filter(x => x.startDate <= today && (!x.endDate || x.endDate >= today))
      const mFeeds = allData.feedings.filter(x => x.memberId === mem.id)
      const mWakes = allData.nightWakings.filter(x => x.memberId === mem.id)
      const mNaps = allData.naps.filter(x => x.memberId === mem.id)
      const todayMaxVal = Math.max(0, ...mTemps.filter(x => x.measuredAt.startsWith(today)).map(x => x.value))
      const maxStr = todayMaxVal ? todayMaxVal.toFixed(1) + '℃' : '—'

      if (mem.role === 'baby') {
        const ml = todayFeedingTotal(mFeeds, today)
        const minAgo = minutesSinceLastFeeding(mFeeds)
        const wakeCnt = mWakes.filter(x => x.wokeAt.startsWith(today)).length
        const napMin = mNaps.filter(x => x.startAt.startsWith(today)).reduce((s, n) => s + (Number(n.durationMin) || calcDurationMin(n.startAt, n.endAt || '')), 0)
        return {
          ...mem,
          headline: minAgo !== null ? `距上次吃奶 ${formatDuration(minAgo)}前` : '今日尚未记录吃奶',
          stats: [
            { label: '今日奶量', value: `${ml}ml` },
            { label: '今日午睡', value: formatDuration(napMin) },
            { label: '夜醒次数', value: `${wakeCnt}次` },
            { label: '最高体温', value: maxStr }
          ]
        }
      }
      if (mem.role === 'sick') {
        const taken = mActive.reduce((s, x) => s + x.todayCount, 0)
        const plan = mActive.reduce((s, x) => s + x.frequency, 0)
        const leadMed = mActive[0]
        return {
          ...mem,
          headline: leadMed ? `${leadMed.name} · 开药第${leadMed.prescribedDaysAgo}天 · 已吃${leadMed.takenDays}天` : '当前无在服方案',
          stats: [
            { label: '在服药物', value: `${mActive.length}种` },
            { label: '今日打卡', value: plan ? `${taken}/${plan}次` : '—' },
            { label: '最高体温', value: maxStr }
          ]
        }
      }
      const ml = todayFeedingTotal(mFeeds, today)
      return {
        ...mem,
        headline: `在服 ${mActive.length} 种药 · 最高体温 ${maxStr}`,
        stats: [
          { label: '在服药物', value: `${mActive.length}种` },
          { label: '今日奶量', value: `${ml}ml` },
          { label: '最高体温', value: maxStr }
        ]
      }
    })

    // 计算当前成员数据
    const temps = filterByMember(allData.temperatures, currentMemberId, hasMembers)
      .sort((a, b) => b.measuredAt.localeCompare(a.measuredAt))
      .map(x => ({ ...x, symptomsText: (x.symptoms || []).join('、') }))
    const rawLogs = filterByMember(allData.medicationLogs, currentMemberId, hasMembers)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    const meds = filterByMember(allData.medications, currentMemberId, hasMembers)
      .map(x => ({ ...x, ...medicationProgress(x, rawLogs, today) }))
    const medMap = Object.fromEntries(meds.map(x => [x.id, x]))
    const logs = rawLogs.map(x => ({
      ...x,
      name: medMap[x.medicationId]?.name || '未知药物',
      unit: medMap[x.medicationId]?.unit || ''
    }))
    const labs = filterByMember(allData.labs, currentMemberId, hasMembers)
      .sort((a, b) => b.testedAt.localeCompare(a.testedAt))
    const events = filterByMember(allData.events, currentMemberId, hasMembers)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    const feedings = filterByMember(allData.feedings, currentMemberId, hasMembers)
      .sort((a, b) => b.fedAt.localeCompare(a.fedAt))
    const nightWakings = filterByMember(allData.nightWakings, currentMemberId, hasMembers)
      .sort((a, b) => b.wokeAt.localeCompare(a.wokeAt))
      .map(w => ({ ...w, reasonsText: (w.reasons || []).join('、') }))
    const naps = filterByMember(allData.naps, currentMemberId, hasMembers)
      .sort((a, b) => b.startAt.localeCompare(a.startAt))
      .map(n => {
        const min = Number(n.durationMin) || calcDurationMin(n.startAt, n.endAt || '')
        return { ...n, durationMin: min, durationText: formatDuration(min) }
      })

    const activeMeds = meds.filter(x => x.startDate <= today && (!x.endDate || x.endDate >= today))
    const todayTakenTotal = activeMeds.reduce((s, x) => s + x.todayCount, 0)
    const todayPlanTotal = activeMeds.reduce((s, x) => s + x.frequency, 0)
    const todayTemps = temps.filter(x => x.measuredAt.startsWith(today))
    const minSinceFeed = minutesSinceLastFeeding(feedings)
    const todayFeeds = feedings.filter(x => x.fedAt.startsWith(today))
    const todayWakings = nightWakings.filter(x => x.wokeAt.startsWith(today))
    const todayNaps = naps.filter(x => x.startAt.startsWith(today))
    const todayNapMin = todayNaps.reduce((s, n) => s + (n.durationMin || 0), 0)

    // 汇总最近 4 条动态
    const recentPool = [
      ...feedings.slice(0, 4).map(x => ({ sortKey: x.fedAt, time: x.fedAt.slice(5).replace('T', ' '), title: `吃奶 ${x.amountMl}ml`, detail: `${x.feedingType} ${x.note}` })),
      ...naps.slice(0, 4).map(x => ({ sortKey: x.startAt, time: x.startAt.slice(5).replace('T', ' '), title: `${x.sleepType} ${x.durationText}`, detail: x.note || `${x.startAt.slice(11, 16)} 入睡` })),
      ...nightWakings.slice(0, 4).map(x => ({ sortKey: x.wokeAt, time: x.wokeAt.slice(5).replace('T', ' '), title: `夜醒${x.durationMin ? ' ' + x.durationMin + '分钟' : ''}`, detail: x.reasonsText || x.note || '无原因备注' })),
      ...logs.slice(0, 4).map(x => ({ sortKey: x.occurredAt, time: x.occurredAt.slice(5).replace('T', ' '), title: `服药 ${x.name}`, detail: x.missed ? '漏服' : `${x.dose}${x.unit} ${x.note}` })),
      ...temps.slice(0, 4).map(x => ({ sortKey: x.measuredAt, time: x.measuredAt.slice(5).replace('T', ' '), title: `体温 ${x.value}℃`, detail: `${x.method} ${x.symptomsText} ${x.note}` }))
    ].sort((a, b) => b.sortKey.localeCompare(a.sortKey)).slice(0, 4)

    this.setData({
      currentMember,
      currentRole,
      familySummaries,
      temperatures: temps,
      medications: meds,
      medicationLogs: logs,
      labs,
      events,
      feedings,
      nightWakings,
      naps,
      activeMeds,
      todayTakenTotal,
      todayPlanTotal,
      maxToday: todayTemps.length ? Math.max(...todayTemps.map(x => x.value)).toFixed(1) + '℃' : '—',
      sinceLastFeedText: minSinceFeed !== null ? formatDuration(minSinceFeed) + '前' : '暂无记录',
      lastFeedTimeText: feedings[0] ? `上次 ${feedings[0].fedAt.slice(11, 16)} · ${feedings[0].amountMl}ml (${feedings[0].feedingType})` : '点下方「吃奶记录」开始记录',
      todayFeedingMl: todayFeedingTotal(feedings, today),
      todayFeedingCount: todayFeeds.length,
      todayWakingCount: todayWakings.length,
      latestWakingShort: nightWakings[0] ? (nightWakings[0].reasonsText || '已记录') : '暂无',
      todayNapText: formatDuration(todayNapMin),
      todayNapCount: todayNaps.length,
      recentFeed: recentPool,
      medNames: meds.map(x => x.name),
      medFilterNames: ['全部药品', ...meds.map(x => x.name)],
      medFilterIndex: 0,
      labKeys: [...new Set(labs.map(x => `${x.name} (${x.unit})`))],
      labIndex: 0
    })

    if (this.data.tab === 'family' && !this.data.view) {
      setTimeout(() => this.renderTrend(), 80)
    }
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    this.setData({ tab, view: '', editId: '' })
    if (tab === 'family') setTimeout(() => this.renderTrend(), 80)
  },

  selectMember(e) {
    const id = e.currentTarget.dataset.id
    wx.setStorageSync('kangcheng-member-id', id)
    this.setData({ currentMemberId: id })
    this.computeMemberView()
  },

  selectMemberInFamily(e) {
    const id = e.currentTarget.dataset.id
    wx.setStorageSync('kangcheng-member-id', id)
    this.setData({ currentMemberId: id })
    this.computeMemberView()
  },

  chooseMemberAndBack(e) {
    const id = e.currentTarget.dataset.id
    wx.setStorageSync('kangcheng-member-id', id)
    this.setData({ currentMemberId: id, view: '', tab: 'home', editId: '' })
    this.computeMemberView()
  },

  goFamilyTrend() {
    this.setData({ tab: 'family', view: '' })
    setTimeout(() => this.renderTrend(), 80)
  },

  openView(e) {
    const view = e.currentTarget.dataset.view
    this.setData({
      view,
      viewTitle: viewTitleMap[view] || '记录',
      logMode: false
    })
    this.resetForm(view)
    wx.pageScrollTo({ scrollTop: 0 })
  },

  closeView() {
    this.setData({ view: '', editId: '', logMode: false })
    if (this.data.tab === 'family') setTimeout(() => this.renderTrend(), 80)
  },

  setMedMode(e) {
    const logMode = e.currentTarget.dataset.mode === 'log'
    this.setData({ logMode })
    this.resetForm(logMode ? 'medicationLogs' : 'medications')
  },

  resetForm(resource) {
    const form = blank(resource, this.data.currentMemberId)
    this.setData({
      resource,
      fields: forms[resource] || [],
      form,
      editId: '',
      selectedMedName: '',
      symptomOptions: symptomOptions.map(name => ({ name, checked: false })),
      reasonOptions: wakingReasonOptions.map(name => ({ name, checked: false }))
    })
  },

  fieldInput(e) {
    const { key } = e.currentTarget.dataset
    const form = { ...this.data.form, [key]: e.detail.value }
    if (this.data.resource === 'naps' && (key === 'startAt' || key === 'endAt') && form.startAt && form.endAt) {
      form.durationMin = calcDurationMin(form.startAt, form.endAt)
    }
    this.setData({ form })
  },

  datePart(e) {
    const { key, part } = e.currentTarget.dataset
    const cur = this.data.form[key] || timeNow()
    const [d, t] = cur.split('T')
    const next = part === 'date' ? `${e.detail.value}T${t || '08:00'}` : `${d || dayNow()}T${e.detail.value}`
    const form = { ...this.data.form, [key]: next }
    if (this.data.resource === 'naps' && form.startAt && form.endAt) {
      form.durationMin = calcDurationMin(form.startAt, form.endAt)
    }
    this.setData({ form })
  },

  selectField(e) {
    const { key } = e.currentTarget.dataset
    const idx = Number(e.detail.value)
    if (key === 'medicationId') {
      const med = this.data.medications[idx]
      if (!med) return
      this.setData({
        selectedMedName: med.name,
        form: { ...this.data.form, medicationId: med.id, dose: med.dose }
      })
      return
    }
    const field = this.data.fields.find(x => x.key === key)
    if (!field) return
    this.setData({ form: { ...this.data.form, [key]: field.options[idx] } })
  },

  symptomChange(e) {
    const set = new Set(e.detail.value)
    this.setData({
      form: { ...this.data.form, symptoms: e.detail.value },
      symptomOptions: symptomOptions.map(name => ({ name, checked: set.has(name) }))
    })
  },

  reasonChange(e) {
    const set = new Set(e.detail.value)
    this.setData({
      form: { ...this.data.form, reasons: e.detail.value },
      reasonOptions: wakingReasonOptions.map(name => ({ name, checked: set.has(name) }))
    })
  },

  chooseIndicator(e) {
    this.setData({ form: { ...this.data.form, name: labNames[Number(e.detail.value)] } })
  },

  async quickTakeMed(e) {
    const medId = e.currentTarget.dataset.id
    const med = this.data.medications.find(x => x.id === medId)
    if (!med) return
    this.setData({ busy: true, error: '' })
    try {
      await request('/medication-logs', 'POST', {
        memberId: this.data.currentMemberId,
        medicationId: med.id,
        occurredAt: timeNow(),
        dose: Number(med.dose),
        missed: false,
        note: '首页一键打卡'
      })
      wx.showToast({ title: `已打卡 ${med.name}` })
      await this.reload()
    } catch (err) {
      this.setData({ error: err.message })
    } finally {
      this.setData({ busy: false })
    }
  },

  async save() {
    const resource = this.data.resource
    const payload = { ...this.data.form }
    if (resource !== 'members') payload.memberId = this.data.currentMemberId
    for (const numKey of ['value', 'dose', 'frequency', 'plannedDays', 'amountMl', 'durationMin']) {
      if (payload[numKey] !== undefined && payload[numKey] !== '') payload[numKey] = Number(payload[numKey])
    }
    this.setData({ busy: true, error: '' })
    try {
      validateRecord(resource, payload)
      const base = apiPathMap[resource]
      if (this.data.editId) {
        await request(`${base}/${encodeURIComponent(this.data.editId)}`, 'PUT', payload)
      } else {
        await request(base, 'POST', payload)
      }
      wx.showToast({ title: '已保存' })
      this.resetForm(resource)
      await this.reload()
    } catch (err) {
      this.setData({ error: err.message || '保存失败' })
    } finally {
      this.setData({ busy: false })
    }
  },

  edit(e) {
    const { resource, id } = e.currentTarget.dataset
    const item = (this.data[resource] || []).find(x => x.id === id)
    if (!item) return
    const view = resource === 'medicationLogs' ? 'medications' : resource
    const symSet = new Set(item.symptoms || [])
    const rsnSet = new Set(item.reasons || [])
    const med = resource === 'medicationLogs' ? this.data.medications.find(x => x.id === item.medicationId) : null
    this.setData({
      view,
      viewTitle: viewTitleMap[view] || '编辑记录',
      logMode: resource === 'medicationLogs',
      resource,
      fields: forms[resource] || [],
      form: { ...item },
      editId: id,
      selectedMedName: med ? med.name : '',
      symptomOptions: symptomOptions.map(name => ({ name, checked: symSet.has(name) })),
      reasonOptions: wakingReasonOptions.map(name => ({ name, checked: rsnSet.has(name) }))
    })
    wx.pageScrollTo({ scrollTop: 0 })
  },

  cancelEdit() {
    this.resetForm(this.data.resource)
  },

  remove(e) {
    const { resource, id } = e.currentTarget.dataset
    const tip = resource === 'members' ? '删除该家人将同时清除名下全部记录，确定吗？' : '删除后不可恢复，确定删除？'
    wx.showModal({
      title: '确认删除',
      content: tip,
      success: async r => {
        if (!r.confirm) return
        this.setData({ busy: true, error: '' })
        try {
          await request(`${apiPathMap[resource]}/${encodeURIComponent(id)}`, 'DELETE')
          wx.showToast({ title: '已删除' })
          await this.reload()
        } catch (err) {
          this.setData({ error: err.message })
        } finally {
          this.setData({ busy: false })
        }
      }
    })
  },

  rangeButton(e) {
    const days = Number(e.currentTarget.dataset.days)
    this.setData({
      rangeDays: days,
      from: new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10),
      to: dayNow()
    })
    this.renderTrend()
  },

  rangeChange(e) {
    this.setData({ [e.currentTarget.dataset.key]: e.detail.value, rangeDays: 0 })
    this.renderTrend()
  },

  labChange(e) {
    this.setData({ labIndex: Number(e.detail.value) })
    this.renderTrend()
  },

  medFilterChange(e) {
    this.setData({ medFilterIndex: Number(e.detail.value) })
    this.renderTrend()
  },

  renderTrend() {
    const { from, to, currentRole, currentMember } = this.data
    const backup = {
      backupVersion: 2,
      exportedAt: new Date().toISOString(),
      temperatures: this.data.temperatures,
      medications: this.data.medications,
      medicationLogs: this.data.medicationLogs,
      labs: this.data.labs,
      events: this.data.events,
      feedings: this.data.feedings,
      nightWakings: this.data.nightWakings,
      naps: this.data.naps
    }
    const summary = report(backup, from, to, currentMember ? currentMember.name : '')
    const rangeWakings = this.data.nightWakings.filter(w => inRange(w.wokeAt, from, to))
    const wakingReasonSummary = wakingReasonStats(rangeWakings).map(([r, c]) => `${r} ${c}次`).join(' · ')
    this.setData({ summary, wakingReasonSummary })

    if (currentRole === 'baby' || currentRole === 'general') {
      const feedPts = Object.entries(dailyFeedingTotals(this.data.feedings.filter(x => inRange(x.fedAt, from, to))))
        .sort().map(([label, value]) => ({ label: label.slice(5), value }))
      this.drawChart('feedingChart', feedPts, '#e07a5f', 'ml')

      const wakePts = Object.entries(dailyWakingCounts(rangeWakings))
        .sort().map(([label, value]) => ({ label: label.slice(5), value }))
      this.drawChart('wakingChart', wakePts, '#c47d1e', '次')

      const napPts = Object.entries(dailyNapMinutes(this.data.naps.filter(x => inRange(x.startAt, from, to))))
        .sort().map(([label, value]) => ({ label: label.slice(5), value }))
      this.drawChart('napChart', napPts, '#75538c', '分')
    }

    if (currentRole === 'sick' || currentRole === 'general') {
      const selectedMed = this.data.medFilterIndex > 0 ? this.data.medications[this.data.medFilterIndex - 1] : null
      const medPts = Object.entries(
        dailyMedicationCounts(this.data.medicationLogs.filter(x => inRange(x.occurredAt, from, to)), selectedMed ? selectedMed.id : '')
      ).sort().map(([label, value]) => ({ label: label.slice(5), value }))
      this.drawChart('medChart', medPts, '#2f6f6d', '次')

      const key = this.data.labKeys[this.data.labIndex]
      const labPts = key
        ? this.data.labs
            .filter(x => inRange(x.testedAt, from, to) && `${x.name} (${x.unit})` === key)
            .sort((a, b) => a.testedAt.localeCompare(b.testedAt))
            .map(x => ({ label: x.testedAt.slice(5), value: x.value }))
        : []
      this.drawChart('labChart', labPts, '#3c7a5f', '')
    }

    const tempPts = Object.entries(dailyMax(this.data.temperatures.filter(x => inRange(x.measuredAt, from, to))))
      .sort().map(([label, value]) => ({ label: label.slice(5), value }))
    this.drawChart('temperatureChart', tempPts, '#c4514e', '℃')
  },

  drawChart(id, points, color, unit) {
    const ctx = wx.createCanvasContext(id, this)
    const w = 300, h = 200, padL = 34, padR = 18, padT = 26, padB = 28
    ctx.clearRect(0, 0, w, h)
    if (!points.length) {
      ctx.setFillStyle('#9b8f82')
      ctx.setFontSize(13)
      ctx.fillText('所选时间暂无记录', 96, 100)
      ctx.draw()
      return
    }
    const vals = points.map(p => p.value)
    const min = Math.min(...vals), max = Math.max(...vals)
    const span = max - min || Math.max(1, max * 0.2)
    const yMin = Math.max(0, min - span * 0.18)
    const yMax = max + span * 0.18
    const plotW = w - padL - padR
    const plotH = h - padT - padB

    ctx.setStrokeStyle('#efe8de')
    ctx.setLineWidth(1)
    for (let i = 0; i <= 2; i++) {
      const y = padT + (plotH * i) / 2
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke()
    }

    const coords = points.map((p, i) => ({
      x: points.length === 1 ? padL + plotW / 2 : padL + (plotW * i) / (points.length - 1),
      y: padT + plotH - ((p.value - yMin) / (yMax - yMin || 1)) * plotH,
      label: p.label,
      value: p.value
    }))

    // 柔和折线
    ctx.setStrokeStyle(color)
    ctx.setLineWidth(2.5)
    ctx.beginPath()
    coords.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)))
    ctx.stroke()

    coords.forEach((c, i) => {
      ctx.setFillStyle('#ffffff')
      ctx.beginPath(); ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2); ctx.fill()
      ctx.setStrokeStyle(color)
      ctx.setLineWidth(2)
      ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.stroke()

      ctx.setFillStyle('#4a4037')
      ctx.setFontSize(10)
      ctx.fillText(`${c.value}${unit}`, Math.max(4, c.x - 14), Math.max(14, c.y - 9))
      if (coords.length <= 7 || i === 0 || i === coords.length - 1 || i % Math.ceil(coords.length / 5) === 0) {
        ctx.setFillStyle('#9b8f82')
        ctx.fillText(c.label, Math.max(4, c.x - 14), h - 8)
      }
    })
    ctx.draw()
  },

  copyReport() {
    wx.setClipboardData({ data: this.data.summary })
  },

  async exportBackup() {
    try {
      const data = await request('/export')
      wx.setClipboardData({ data: JSON.stringify(data, null, 2) })
    } catch (e) {
      this.setData({ error: e.message })
    }
  },

  importBackup() {
    wx.getClipboardData({
      success: r => {
        wx.showModal({
          title: '确认覆盖恢复',
          content: '将使用剪贴板 JSON 覆盖当前全部家庭数据，确定继续？',
          success: async m => {
            if (!m.confirm) return
            try {
              const parsed = validateBackup(JSON.parse(r.data))
              await request('/import', 'POST', parsed)
              wx.showToast({ title: '已恢复' })
              await this.reload()
            } catch (e) {
              this.setData({ error: e.message || '导入失败' })
            }
          }
        })
      }
    })
  }
})
