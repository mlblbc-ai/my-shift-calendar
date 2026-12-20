/* One-way sync of shifts into a dedicated "نوباتي" calendar in Google Calendar.
 * Uses Google Identity Services (token model) and the Calendar REST API.
 * Only events this app created (tagged with a private extended property)
 * are ever changed or deleted. */
const GCal = (function () {
  // OAuth 2.0 Web client ID from Google Cloud Console. Sync stays hidden while empty.
  const CLIENT_ID = '42346301165-ogc5ua63jku54u0nl9733na620ccg3b0.apps.googleusercontent.com';
  const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';
  const API = 'https://www.googleapis.com/calendar/v3';
  const STORE_KEY = 'myshifts.gcal';
  const TAG = 'nawbaty';

  // Google Calendar event colors (colorId 1-11).
  const EVENT_COLORS = {
    1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26', 6: '#f4511e',
    7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000',
  };

  let token = null;
  let tokenExpiry = 0;
  let gisLoading = null;

  const enabled = () => !!CLIENT_ID;

  function loadMeta() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveMeta(m) { localStorage.setItem(STORE_KEY, JSON.stringify(m)); }

  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gisLoading) return gisLoading;
    gisLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gisLoading = null; reject(new Error('gis-load')); };
      document.head.appendChild(s);
    });
    return gisLoading;
  }

  async function getToken() {
    if (token && Date.now() < tokenExpiry - 60000) return token;
    await loadGis();
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        callback: (resp) => {
          if (resp.error) return reject(new Error(resp.error));
          token = resp.access_token;
          tokenExpiry = Date.now() + Number(resp.expires_in || 3600) * 1000;
          resolve(token);
        },
        error_callback: (err) => reject(new Error((err && err.type) || 'auth')),
      });
      client.requestAccessToken({ prompt: loadMeta().calendarId ? '' : 'consent' });
    });
  }

  async function api(method, path, body) {
    const res = await fetch(API + path, {
      method,
      headers: Object.assign({ Authorization: `Bearer ${token}` }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error((data.error && data.error.message) || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function nearestColorId(hex) {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [r, g, b] = rgb(hex);
    let best = '1', bestD = Infinity;
    for (const [id, c] of Object.entries(EVENT_COLORS)) {
      const [r2, g2, b2] = rgb(c);
      const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
      if (d < bestD) { bestD = d; best = id; }
    }
    return best;
  }

  function addDays(dateStr, n) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    return dt.toISOString().slice(0, 10);
  }

  function hashOf(obj) {
    const s = JSON.stringify(obj);
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return String(h);
  }

  /* Build the events the calendar should contain, keyed by a stable id. */
  function desiredEvents(state, typeName, holidayLabel) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
    const out = new Map();
    for (const [date, ids] of Object.entries(state.shifts)) {
      const note = state.notes[date] || '';
      for (const id of ids) {
        const type = state.types.find((x) => x.id === id);
        if (!type) continue;
        const ev = {
          summary: typeName(type),
          description: note,
          colorId: nearestColorId(type.color),
          transparency: type.noHours ? 'transparent' : 'opaque',
        };
        if (type.noHours || !type.start || !type.end) {
          ev.start = { date };
          ev.end = { date: addDays(date, 1) };
        } else {
          const endDate = type.end <= type.start ? addDays(date, 1) : date;
          ev.start = { dateTime: `${date}T${type.start}:00`, timeZone: tz };
          ev.end = { dateTime: `${endDate}T${type.end}:00`, timeZone: tz };
        }
        out.set(`${date}_${id}`, ev);
      }
    }
    for (const [date, name] of Object.entries(state.holidays)) {
      out.set(`${date}_holiday`, {
        summary: `★ ${name ? name + ' · ' : ''}${holidayLabel}`,
        start: { date },
        end: { date: addDays(date, 1) },
        colorId: '11',
        transparency: 'transparent',
      });
    }
    for (const [key, ev] of out) {
      ev.extendedProperties = { private: { [TAG]: '1', key, h: hashOf(ev) } };
    }
    return out;
  }

  async function ensureCalendar(title) {
    const meta = loadMeta();
    if (meta.calendarId) {
      try {
        await api('GET', `/calendars/${encodeURIComponent(meta.calendarId)}`);
        return meta.calendarId;
      } catch (e) {
        if (e.status !== 404 && e.status !== 403) throw e;
      }
    }
    const cal = await api('POST', '/calendars', {
      summary: title,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo',
    });
    saveMeta(Object.assign(loadMeta(), { calendarId: cal.id }));
    return cal.id;
  }

  async function listOurEvents(calId) {
    const found = new Map();
    let pageToken = '';
    do {
      const q = new URLSearchParams({ privateExtendedProperty: `${TAG}=1`, maxResults: '2500', showDeleted: 'false' });
      if (pageToken) q.set('pageToken', pageToken);
      const data = await api('GET', `/calendars/${encodeURIComponent(calId)}/events?${q}`);
      for (const ev of data.items || []) {
        const p = ev.extendedProperties && ev.extendedProperties.private;
        if (p && p.key) found.set(p.key, { id: ev.id, h: p.h });
      }
      pageToken = data.nextPageToken || '';
    } while (pageToken);
    return found;
  }

  async function runPool(tasks, size, onDone) {
    let i = 0;
    const worker = async () => {
      while (i < tasks.length) {
        const task = tasks[i++];
        await task();
        onDone();
      }
    };
    await Promise.all(Array.from({ length: Math.min(size, tasks.length) }, worker));
  }

  /* opts: { state, typeName, holidayLabel, calendarTitle, onProgress(done, total) } */
  async function sync(opts) {
    await getToken();
    const calId = await ensureCalendar(opts.calendarTitle);
    const want = desiredEvents(opts.state, opts.typeName, opts.holidayLabel);
    const have = await listOurEvents(calId);
    const base = `/calendars/${encodeURIComponent(calId)}/events`;
    const tasks = [];
    let added = 0, updated = 0, removed = 0;
    for (const [key, ev] of want) {
      const cur = have.get(key);
      if (!cur) tasks.push(async () => { await api('POST', base, ev); added++; });
      else if (cur.h !== ev.extendedProperties.private.h) tasks.push(async () => { await api('PUT', `${base}/${cur.id}`, ev); updated++; });
    }
    for (const [key, cur] of have) {
      if (!want.has(key)) {
        tasks.push(async () => {
          try { await api('DELETE', `${base}/${cur.id}`); } catch (e) { if (e.status !== 410 && e.status !== 404) throw e; }
          removed++;
        });
      }
    }
    let done = 0;
    if (opts.onProgress) opts.onProgress(0, tasks.length);
    await runPool(tasks, 4, () => { done++; if (opts.onProgress) opts.onProgress(done, tasks.length); });
    const meta = Object.assign(loadMeta(), { lastSync: Date.now() });
    saveMeta(meta);
    return { added, updated, removed, total: want.size };
  }

  function disconnect() {
    if (token && window.google && google.accounts && google.accounts.oauth2) {
      google.accounts.oauth2.revoke(token, () => {});
    }
    token = null; tokenExpiry = 0;
    localStorage.removeItem(STORE_KEY);
  }

  return { enabled, sync, disconnect, meta: loadMeta, _desiredEvents: desiredEvents };
})();
