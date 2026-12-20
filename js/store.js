/* Data model and local persistence for نوباتي / MyShifts */
const STORAGE_KEY = 'myshifts.v1';

const PALETTE = ['#f59e0b', '#2563eb', '#7c3aed', '#16a34a', '#dc2626', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#475569'];

function defaultTypes() {
  return [
    { id: 'morning', key: 'morning', name: null, start: '08:00', end: '14:00', color: '#f59e0b', noHours: false },
    { id: 'fullday', key: 'fullday', name: null, start: '08:00', end: '20:00', color: '#2563eb', noHours: false },
    { id: 'night', key: 'night', name: null, start: '20:00', end: '08:00', color: '#7c3aed', noHours: false },
    { id: 'leave', key: 'leave', name: null, start: '', end: '', color: '#16a34a', noHours: true },
  ];
}

function defaultState() {
  return {
    version: 1,
    settings: { lang: 'ar', theme: 'light', weekStart: 6, dayLayout: 'stack' }, // dayLayout: 'stack' | 'split' // 6 = Saturday (JS getDay)
    types: defaultTypes(),
    shifts: {},   // 'YYYY-MM-DD' -> [typeId, ...]
    holidays: {}, // 'YYYY-MM-DD' -> name ('' allowed)
    notes: {},    // 'YYYY-MM-DD' -> text
  };
}

function isValidState(s) {
  return s && typeof s === 'object'
    && s.settings && typeof s.settings === 'object'
    && Array.isArray(s.types)
    && s.types.every((x) => x && typeof x.id === 'string' && typeof x.color === 'string')
    && s.shifts && typeof s.shifts === 'object'
    && s.holidays && typeof s.holidays === 'object'
    && s.notes && typeof s.notes === 'object';
}

function normalizeState(s) {
  const d = defaultState();
  const settings = Object.assign({}, d.settings, s.settings);
  const typeIds = new Set(s.types.map((x) => x.id));
  const shifts = {};
  for (const [date, ids] of Object.entries(s.shifts)) {
    if (!Array.isArray(ids)) continue;
    const kept = ids.filter((id) => typeIds.has(id));
    if (kept.length) shifts[date] = kept;
  }
  return {
    version: 1,
    settings,
    types: s.types.map((x) => ({
      id: x.id,
      key: x.key || null,
      name: x.name ?? null,
      start: x.start || '',
      end: x.end || '',
      color: x.color,
      noHours: !!x.noHours,
    })),
    shifts,
    holidays: Object.assign({}, s.holidays),
    notes: Object.assign({}, s.notes),
  };
}

const Store = {
  state: null,

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValidState(parsed)) {
          this.state = normalizeState(parsed);
          return;
        }
      }
    } catch (e) {
      console.warn('Could not load data', e);
    }
    this.state = defaultState();
  },

  save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  },

  typeById(id) {
    return this.state.types.find((x) => x.id === id);
  },

  typeName(type) {
    if (type.name) return type.name;
    if (type.key) return t('defaultTypes')[type.key] || type.key;
    return '?';
  },

  shiftsOn(date) {
    return this.state.shifts[date] || [];
  },

  toggleShift(date, typeId) {
    const list = this.shiftsOn(date).slice();
    const i = list.indexOf(typeId);
    if (i >= 0) list.splice(i, 1); else list.push(typeId);
    if (list.length) this.state.shifts[date] = list; else delete this.state.shifts[date];
    this.save();
  },

  setHoliday(date, isHoliday, name) {
    if (isHoliday) this.state.holidays[date] = (name || '').trim();
    else delete this.state.holidays[date];
    this.save();
  },

  setNote(date, text) {
    const v = (text || '').trim();
    if (v) this.state.notes[date] = v; else delete this.state.notes[date];
    this.save();
  },

  clearDay(date) {
    delete this.state.shifts[date];
    delete this.state.holidays[date];
    delete this.state.notes[date];
    this.save();
  },

  typeUsage(typeId) {
    let n = 0;
    for (const ids of Object.values(this.state.shifts)) if (ids.includes(typeId)) n++;
    return n;
  },

  upsertType(type) {
    const i = this.state.types.findIndex((x) => x.id === type.id);
    if (i >= 0) this.state.types[i] = type; else this.state.types.push(type);
    this.save();
  },

  deleteType(typeId) {
    this.state.types = this.state.types.filter((x) => x.id !== typeId);
    for (const [date, ids] of Object.entries(this.state.shifts)) {
      const kept = ids.filter((id) => id !== typeId);
      if (kept.length) this.state.shifts[date] = kept; else delete this.state.shifts[date];
    }
    this.save();
  },

  setSetting(key, value) {
    this.state.settings[key] = value;
    this.save();
  },

  reset() {
    localStorage.removeItem(STORAGE_KEY);
    this.state = defaultState();
  },

  exportJSON() {
    return JSON.stringify(Object.assign({ app: 'MyShifts', exportedAt: new Date().toISOString() }, this.state), null, 2);
  },

  importJSON(text) {
    const parsed = JSON.parse(text);
    if (!isValidState(parsed)) throw new Error('invalid');
    this.state = normalizeState(parsed);
    this.save();
  },
};

/* Hours of a shift type. Overnight shifts (end <= start) wrap past midnight. */
function typeHours(type) {
  if (type.noHours || !type.start || !type.end) return 0;
  const [sh, sm] = type.start.split(':').map(Number);
  const [eh, em] = type.end.split(':').map(Number);
  let mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60;
  return mins / 60;
}

function isOvernight(type) {
  if (type.noHours || !type.start || !type.end) return false;
  return type.end <= type.start;
}

function newTypeId() {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* Night shifts go in the night half of a split day: overnight, or starting from 5 PM. */
function isNightType(type) {
  if (type.noHours || !type.start) return false;
  return isOvernight(type) || type.start >= '17:00';
}
