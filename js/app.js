/* UI for نوباتي / MyShifts */
(function () {
  const APP_VERSION = '1.16.0'; // keep in sync with VERSION in sw.js
  const $ = (sel) => document.querySelector(sel);

  const ui = {
    year: 0,
    month: 0, // 0-11
    paint: false,
    paintType: null, // type id, or '__erase'
    dayDate: null,
    editingType: null,
    editingColor: null,
  };

  /* ---------- helpers ---------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(y, m, d) { return `${y}-${pad(m + 1)}-${pad(d)}`; }
  function todayKey() {
    const n = new Date();
    return dateKey(n.getFullYear(), n.getMonth(), n.getDate());
  }
  function parseKey(k) {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function fmtTime(hhmm) {
    if (!hhmm) return '';
    let [h, m] = hhmm.split(':').map(Number);
    const pm = h >= 12;
    let h12 = h % 12; if (h12 === 0) h12 = 12;
    const mm = m ? `:${pad(m)}` : '';
    if (LANG === 'ar') return `${h12}${mm} ${pm ? 'م' : 'ص'}`;
    return `${h12}${mm} ${pm ? 'PM' : 'AM'}`;
  }

  function typeSummary(type) {
    if (type.noHours) return t('noHours');
    const s = `${fmtTime(type.start)} – ${fmtTime(type.end)} · ${t('hoursLabel', typeHours(type))}`;
    return isOvernight(type) ? `${s} · ${t('overnight')}` : s;
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  function confirmDialog(text, yesLabel) {
    return new Promise((resolve) => {
      const dlg = $('#confirm-dialog');
      $('#confirm-text').textContent = text;
      $('#confirm-yes').textContent = yesLabel || t('confirm');
      dlg.returnValue = '';
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'yes'), { once: true });
      dlg.showModal();
    });
  }

  /* ---------- theme & language ---------- */
  function applyTheme() {
    const s = Store.state.settings.theme;
    const dark = s === 'dark' || (s === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#0f172a' : '#2563eb');
  }

  function applyLanguage() {
    LANG = resolveLang(Store.state.settings.lang);
    document.documentElement.lang = LANG;
    document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
    document.title = t('appName');
    $('#app-version').textContent = `${t('appName')} · ${t('versionLabel')} ${APP_VERSION}`;
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
      el.title = t(el.dataset.i18nAria);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    const ws = $('#set-weekstart');
    ws.innerHTML = '';
    [6, 0, 1].forEach((d) => {
      const o = document.createElement('option');
      o.value = String(d);
      o.textContent = t('days')[d];
      ws.appendChild(o);
    });
    ws.value = String(Store.state.settings.weekStart);
  }

  /* ---------- calendar ---------- */
  function renderCalendar() {
    const { year, month } = ui;
    const weekStart = Number(Store.state.settings.weekStart);
    $('#month-title').textContent = `${t('months')[month]} ${year}`;
    $('#month-title').title = `${t('months')[month]} ${year}`;

    const wd = $('#weekdays');
    wd.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const d = (weekStart + i) % 7;
      const el = document.createElement('div');
      el.textContent = t('daysShort')[d];
      if (d === 5) el.classList.add('weekend');
      wd.appendChild(el);
    }

    const grid = $('#grid');
    grid.innerHTML = '';
    const first = new Date(year, month, 1);
    const offset = (first.getDay() - weekStart + 7) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const tk = todayKey();

    for (let i = 0; i < offset; i++) {
      const blank = document.createElement('div');
      blank.className = 'cell blank';
      grid.appendChild(blank);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = dateKey(year, month, d);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.dataset.date = key;
      if (key === tk) cell.classList.add('today');
      const isHoliday = Object.prototype.hasOwnProperty.call(Store.state.holidays, key);
      if (isHoliday) cell.classList.add('holiday');

      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = d;
      cell.appendChild(num);

      if (isHoliday) {
        const mark = document.createElement('span');
        mark.className = 'holiday-mark';
        mark.textContent = '★';
        const hn = Store.state.holidays[key];
        mark.title = hn || t('officialHoliday');
        cell.appendChild(mark);
      }
      if (Store.state.notes[key]) {
        const nd = document.createElement('span');
        nd.className = 'note-dot';
        nd.title = Store.state.notes[key];
        cell.appendChild(nd);
      }

      const dayTypes = Store.shiftsOn(key).map((id) => Store.typeById(id)).filter(Boolean);
      const useHalves = Store.state.settings.dayLayout === 'split'
        && dayTypes.length && !dayTypes.some((ty) => ty.noHours);
      const makeChip = (type) => {
        const c = document.createElement('span');
        c.className = 'shift-chip';
        c.style.background = type.color;
        c.textContent = Store.typeName(type).replace(/\//g, '/\u200b');
        c.title = Store.typeName(type);
        return c;
      };
      const fillFor = (types) => {
        if (types.length === 1) return types[0].color;
        const step = 100 / types.length;
        return `linear-gradient(to bottom, ${types.map((ty, i) => `${ty.color} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
      };
      if (useHalves) {
        // Fixed halves: daytime shifts on top, night shifts at the bottom.
        const dayPart = dayTypes.filter((ty) => !isNightType(ty));
        const nightPart = dayTypes.filter((ty) => isNightType(ty));
        cell.classList.add('halves');
        if (dayPart.length) cell.classList.add('day-filled');
        if (nightPart.length) cell.classList.add('night-filled');
        const wrap = document.createElement('div');
        wrap.className = 'halves-wrap';
        for (const [part, cls] of [[dayPart, 'half-day'], [nightPart, 'half-night']]) {
          const half = document.createElement('div');
          half.className = `half ${cls}` + (part.length ? '' : ' empty');
          if (part.length) half.style.background = fillFor(part);
          part.forEach((ty) => half.appendChild(makeChip(ty)));
          wrap.appendChild(half);
        }
        cell.prepend(wrap);
      } else {
        const chips = document.createElement('div');
        chips.className = 'cell-shifts';
        if (dayTypes.length) {
          cell.classList.add('filled');
          cell.style.background = fillFor(dayTypes);
        }
        dayTypes.forEach((ty) => chips.appendChild(makeChip(ty)));
        cell.appendChild(chips);
      }

      const labelParts = [`${d} ${t('months')[month]}`];
      if (isHoliday) labelParts.push(t('officialHoliday'));
      Store.shiftsOn(key).forEach((id) => { const ty = Store.typeById(id); if (ty) labelParts.push(Store.typeName(ty)); });
      cell.setAttribute('aria-label', labelParts.join('، '));

      grid.appendChild(cell);
    }
    renderStats();
    renderLayoutButton();
  }

  function renderStats() {
    const { year, month } = ui;
    const prefix = `${year}-${pad(month + 1)}-`;
    let hours = 0, count = 0, hHours = 0, hCount = 0;
    const perType = new Map();
    for (const [date, ids] of Object.entries(Store.state.shifts)) {
      if (!date.startsWith(prefix)) continue;
      const isHoliday = Object.prototype.hasOwnProperty.call(Store.state.holidays, date);
      for (const id of ids) {
        const type = Store.typeById(id);
        if (!type) continue;
        perType.set(id, (perType.get(id) || 0) + 1);
        if (type.noHours) continue;
        const h = typeHours(type);
        hours += h; count++;
        if (isHoliday) { hHours += h; hCount++; }
      }
    }
    const el = $('#stats');
    el.innerHTML = '';
    const title = document.createElement('h2');
    title.className = 'section-title';
    title.textContent = t('statsTitle');
    el.appendChild(title);

    if (perType.size === 0) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = t('noShifts');
      el.appendChild(p);
      return;
    }

    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    const addTile = (label, value, cls) => {
      const tile = document.createElement('div');
      tile.className = 'tile' + (cls ? ' ' + cls : '');
      const v = document.createElement('div'); v.className = 'tile-value'; v.textContent = fmtNum(value);
      const l = document.createElement('div'); l.className = 'tile-label'; l.textContent = label;
      tile.append(v, l);
      tiles.appendChild(tile);
    };
    addTile(t('totalHours'), hours);
    addTile(t('shiftCount'), count);
    addTile(t('holidayShifts'), hCount, 'holiday-tile');
    addTile(t('holidayHours'), hHours, 'holiday-tile');
    el.appendChild(tiles);

    const legend = document.createElement('div');
    legend.className = 'legend';
    for (const type of Store.state.types) {
      const n = perType.get(type.id);
      if (!n) continue;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'legend-item';
      const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = type.color;
      const chev = document.createElement('span'); chev.className = 'legend-chev'; chev.textContent = '›';
      item.append(sw, document.createTextNode(`${Store.typeName(type)} × ${n}`), chev);
      item.addEventListener('click', () => openTypeDays(type));
      legend.appendChild(item);
    }
    el.appendChild(legend);
  }

  /* List the days of the shown month that have a given shift type. */
  function openTypeDays(type) {
    const { year, month } = ui;
    const prefix = `${year}-${pad(month + 1)}-`;
    const dates = Object.keys(Store.state.shifts)
      .filter((d) => d.startsWith(prefix) && Store.state.shifts[d].includes(type.id))
      .sort();
    $('#td-title').textContent = `${Store.typeName(type)} · ${t('months')[month]} ${year}`;
    $('#td-swatch').style.background = type.color;
    const hours = type.noHours ? 0 : typeHours(type) * dates.length;
    $('#td-summary').textContent = type.noHours
      ? t('typeDaysCount', dates.length)
      : `${t('typeDaysCount', dates.length)} · ${t('hoursLabel', hours)}`;
    const list = $('#td-list');
    list.innerHTML = '';
    for (const key of dates) {
      const d = parseKey(key);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'td-row';
      const isHoliday = Object.prototype.hasOwnProperty.call(Store.state.holidays, key);
      const main = document.createElement('span');
      main.className = 'td-date' + (isHoliday ? ' holiday-text' : '');
      main.textContent = `${t('days')[d.getDay()]} ${d.getDate()} ${t('months')[d.getMonth()]}${isHoliday ? ' ★' : ''}`;
      const sub = document.createElement('span');
      sub.className = 'muted small';
      const parts = [];
      if (!type.noHours) parts.push(`${fmtTime(type.start)} – ${fmtTime(type.end)}`);
      if (isHoliday) parts.push(Store.state.holidays[key] || t('officialHoliday'));
      if (Store.state.notes[key]) parts.push(Store.state.notes[key]);
      sub.textContent = parts.join(' · ');
      row.append(main, sub);
      row.addEventListener('click', () => { $('#type-days-dialog').close(); openDay(key); });
      list.appendChild(row);
    }
    $('#type-days-dialog').showModal();
  }

  function renderLayoutButton() {
    const split = Store.state.settings.dayLayout === 'split';
    const btn = $('#btn-layout');
    btn.setAttribute('aria-pressed', String(split));
    btn.title = split ? t('layoutSplit') : t('layoutStack');
    btn.setAttribute('aria-label', btn.title);
    $('#layout-line').setAttribute('d', split ? 'M4 12h16' : 'M8 9h8M8 15h8');
  }

  function goMonth(delta) {
    let m = ui.month + delta, y = ui.year;
    if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
    ui.month = m; ui.year = y;
    renderCalendar();
  }

  function goToday() {
    const n = new Date();
    ui.year = n.getFullYear(); ui.month = n.getMonth();
    renderCalendar();
  }

  /* ---------- paint mode ---------- */
  function renderPaintBar() {
    const bar = $('#paint-bar');
    bar.hidden = !ui.paint;
    $('#btn-paint').setAttribute('aria-pressed', String(ui.paint));
    $('#btn-paint').classList.toggle('active', ui.paint);
    if (!ui.paint) return;
    if (!ui.paintType || (ui.paintType !== '__erase' && !Store.typeById(ui.paintType))) {
      ui.paintType = Store.state.types[0] ? Store.state.types[0].id : '__erase';
    }
    const row = $('#paint-types');
    row.innerHTML = '';
    for (const type of Store.state.types) {
      row.appendChild(makeTypeChip(type, ui.paintType === type.id, () => { ui.paintType = type.id; renderPaintBar(); }));
    }
    const erase = document.createElement('button');
    erase.type = 'button';
    erase.className = 'chip erase' + (ui.paintType === '__erase' ? ' selected' : '');
    erase.textContent = t('eraser');
    erase.setAttribute('aria-pressed', String(ui.paintType === '__erase'));
    erase.addEventListener('click', () => { ui.paintType = '__erase'; renderPaintBar(); });
    row.appendChild(erase);
  }

  function makeTypeChip(type, selected, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (selected ? ' selected' : '');
    b.style.setProperty('--chip-color', type.color);
    b.setAttribute('aria-pressed', String(selected));
    const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = type.color;
    b.append(sw, document.createTextNode(Store.typeName(type)));
    b.addEventListener('click', onClick);
    return b;
  }

  function paintDay(key) {
    if (ui.paintType === '__erase') {
      delete Store.state.shifts[key];
      Store.save();
    } else {
      Store.toggleShift(key, ui.paintType);
    }
    renderCalendar();
  }

  /* ---------- day dialog ---------- */
  function openDay(key) {
    ui.dayDate = key;
    const date = parseKey(key);
    $('#day-title').textContent = `${t('days')[date.getDay()]} ${date.getDate()} ${t('months')[date.getMonth()]} ${date.getFullYear()}`;
    renderDayTypes();
    const isHoliday = Object.prototype.hasOwnProperty.call(Store.state.holidays, key);
    $('#day-holiday').checked = isHoliday;
    $('#day-holiday-name').hidden = !isHoliday;
    $('#day-holiday-name').value = isHoliday ? Store.state.holidays[key] : '';
    $('#day-note').value = Store.state.notes[key] || '';
    $('#day-dialog').showModal();
  }

  function renderDayTypes() {
    const key = ui.dayDate;
    const row = $('#day-types');
    row.innerHTML = '';
    const on = Store.shiftsOn(key);
    for (const type of Store.state.types) {
      const chip = makeTypeChip(type, on.includes(type.id), () => {
        Store.toggleShift(key, type.id);
        renderDayTypes();
        renderCalendar();
      });
      const sub = document.createElement('small');
      sub.className = 'chip-sub';
      sub.textContent = type.noHours ? '' : `${fmtTime(type.start)} – ${fmtTime(type.end)}`;
      if (sub.textContent) chip.appendChild(sub);
      row.appendChild(chip);
    }
  }

  function saveDayExtras() {
    const key = ui.dayDate;
    if (!key) return;
    Store.setHoliday(key, $('#day-holiday').checked, $('#day-holiday-name').value);
    Store.setNote(key, $('#day-note').value);
    renderCalendar();
  }

  /* ---------- settings ---------- */
  function showSettings(show) {
    $('#calendar-view').hidden = show;
    $('#settings-view').hidden = !show;
    if (show) {
      $('#set-lang').value = Store.state.settings.lang;
      $('#set-theme').value = Store.state.settings.theme;
      $('#set-weekstart').value = String(Store.state.settings.weekStart);
      renderTypesList();
      window.scrollTo(0, 0);
    } else {
      renderCalendar();
      renderPaintBar();
    }
  }

  function renderTypesList() {
    const list = $('#types-list');
    list.innerHTML = '';
    for (const type of Store.state.types) {
      const row = document.createElement('div');
      row.className = 'type-row';
      const sw = document.createElement('span'); sw.className = 'swatch big'; sw.style.background = type.color;
      const info = document.createElement('div'); info.className = 'type-info';
      const name = document.createElement('div'); name.className = 'type-name'; name.textContent = Store.typeName(type);
      const sub = document.createElement('div'); sub.className = 'muted small'; sub.textContent = typeSummary(type);
      info.append(name, sub);
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'link-btn'; edit.textContent = t('edit');
      edit.addEventListener('click', () => openTypeEditor(type));
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'link-btn danger-text'; del.textContent = t('delete');
      del.addEventListener('click', async () => {
        const n = Store.typeUsage(type.id);
        const ok = await confirmDialog(t('deleteTypeConfirm', Store.typeName(type), n), t('delete'));
        if (!ok) return;
        Store.deleteType(type.id);
        renderTypesList();
      });
      row.append(sw, info, edit, del);
      list.appendChild(row);
    }
  }

  function openTypeEditor(type) {
    ui.editingType = type || null;
    const base = type || { name: '', start: '08:00', end: '16:00', noHours: false, color: unusedColor() };
    $('#type-title').textContent = type ? t('editType') : t('newType');
    $('#type-name').value = type ? Store.typeName(type) : '';
    $('#type-start').value = base.start || '08:00';
    $('#type-end').value = base.end || '16:00';
    $('#type-nohours').checked = !!base.noHours;
    ui.editingColor = base.color;
    renderColorPicker();
    updateTypeForm();
    $('#type-dialog').showModal();
  }

  function unusedColor() {
    const used = new Set(Store.state.types.map((x) => x.color));
    return PALETTE.find((c) => !used.has(c)) || PALETTE[0];
  }

  function renderColorPicker() {
    const row = $('#type-colors');
    row.innerHTML = '';
    const colors = PALETTE.includes(ui.editingColor) ? PALETTE : PALETTE.concat([ui.editingColor]);
    for (const c of colors) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'color-swatch' + (c === ui.editingColor ? ' selected' : '');
      b.style.background = c;
      b.setAttribute('aria-label', c);
      b.setAttribute('aria-pressed', String(c === ui.editingColor));
      b.addEventListener('click', () => { ui.editingColor = c; renderColorPicker(); });
      row.appendChild(b);
    }
    const custom = document.createElement('input');
    custom.type = 'color';
    custom.className = 'color-custom';
    custom.value = ui.editingColor;
    custom.setAttribute('aria-label', t('color'));
    custom.addEventListener('input', () => { ui.editingColor = custom.value; });
    custom.addEventListener('change', () => renderColorPicker());
    row.appendChild(custom);
  }

  function updateTypeForm() {
    const noHours = $('#type-nohours').checked;
    $('#type-times').hidden = noHours;
    const draft = { start: $('#type-start').value, end: $('#type-end').value, noHours };
    $('#type-hours').textContent = noHours ? '' : typeSummary(draft);
  }

  function saveTypeFromForm() {
    const name = $('#type-name').value.trim();
    if (!name) return false;
    const old = ui.editingType;
    const noHours = $('#type-nohours').checked;
    const type = {
      id: old ? old.id : newTypeId(),
      key: old ? old.key : null,
      // Keep default names translatable until the user renames them.
      name: old && old.key && !old.name && name === Store.typeName(old) ? null : name,
      start: noHours ? '' : $('#type-start').value,
      end: noHours ? '' : $('#type-end').value,
      color: ui.editingColor,
      noHours,
    };
    if (!noHours && (!type.start || !type.end)) return false;
    Store.upsertType(type);
    return true;
  }

  function download(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- swipe ---------- */
  function attachSwipe(el) {
    let x0 = null, y0 = null;
    el.addEventListener('touchstart', (e) => {
      // Scrolling the paint bar's type chips must not change the month.
      if (e.touches.length !== 1 || e.target.closest('#paint-bar, .chip-row, dialog')) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const rtl = document.documentElement.dir === 'rtl';
      // Swiping toward the "previous" side reveals the next month.
      const next = rtl ? dx > 0 : dx < 0;
      goMonth(next ? 1 : -1);
    }, { passive: true });
  }

  /* ---------- wiring ---------- */
  function bind() {
    $('#btn-prev').addEventListener('click', () => goMonth(-1));
    $('#btn-next').addEventListener('click', () => goMonth(1));
    $('#btn-today').addEventListener('click', goToday);
    $('#btn-paint').addEventListener('click', () => { ui.paint = !ui.paint; renderPaintBar(); });
    $('#btn-settings').addEventListener('click', () => showSettings(true));
    $('#btn-share').addEventListener('click', openShare);
    $('#btn-layout').addEventListener('click', () => {
      const next = Store.state.settings.dayLayout === 'split' ? 'stack' : 'split';
      Store.setSetting('dayLayout', next);
      renderLayoutButton();
      renderCalendar();
      toast(next === 'split' ? t('layoutSplit') : t('layoutStack'));
    });
    $('#td-close').addEventListener('click', () => $('#type-days-dialog').close());
    $('#type-days-dialog').addEventListener('click', (e) => { if (e.target === $('#type-days-dialog')) $('#type-days-dialog').close(); });
    $('#share-image').addEventListener('click', () => shareMonth('image'));
    $('#share-pdf').addEventListener('click', () => shareMonth('pdf'));
    $('#btn-back').addEventListener('click', () => showSettings(false));

    $('#grid').addEventListener('click', (e) => {
      const cell = e.target.closest('.cell[data-date]');
      if (!cell) return;
      if (ui.paint) paintDay(cell.dataset.date); else openDay(cell.dataset.date);
    });
    attachSwipe($('#calendar-view'));

    // Day dialog
    $('#day-holiday').addEventListener('change', () => {
      const on = $('#day-holiday').checked;
      $('#day-holiday-name').hidden = !on;
      if (on) $('#day-holiday-name').focus();
    });
    $('#day-dialog').addEventListener('close', () => { saveDayExtras(); ui.dayDate = null; });
    $('#day-dialog').addEventListener('click', (e) => { if (e.target === $('#day-dialog')) $('#day-dialog').close(); });
    $('#day-clear').addEventListener('click', () => {
      Store.clearDay(ui.dayDate);
      $('#day-holiday').checked = false;
      $('#day-holiday-name').value = '';
      $('#day-note').value = '';
      $('#day-dialog').close();
    });

    // Settings
    $('#set-lang').addEventListener('change', (e) => {
      Store.setSetting('lang', e.target.value);
      applyLanguage();
      renderTypesList();
      refreshInstallUI();
    });
    $('#set-theme').addEventListener('change', (e) => { Store.setSetting('theme', e.target.value); applyTheme(); });
    $('#set-weekstart').addEventListener('change', (e) => Store.setSetting('weekStart', Number(e.target.value)));
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

    $('#btn-add-type').addEventListener('click', () => openTypeEditor(null));
    $('#type-nohours').addEventListener('change', updateTypeForm);
    $('#type-start').addEventListener('input', updateTypeForm);
    $('#type-end').addEventListener('input', updateTypeForm);
    $('#type-cancel').addEventListener('click', () => $('#type-dialog').close());
    $('#type-form').addEventListener('submit', (e) => {
      if (!saveTypeFromForm()) { e.preventDefault(); $('#type-name').focus(); return; }
      renderTypesList();
    });

    $('#btn-export').addEventListener('click', () => {
      download(`myshifts-backup-${todayKey()}.json`, Store.exportJSON());
      toast(t('exportDone'));
    });
    $('#btn-drive-save').addEventListener('click', async () => {
      // Shared as .txt because Android's share sheet does not accept .json files.
      const blob = new Blob([Store.exportJSON()], { type: 'text/plain' });
      toast(t('driveSaveTip'));
      const result = await MonthExport.shareOrDownload(blob, `nawbaty-backup-${todayKey()}.txt`, `${t('appName')} · ${t('backup')}`);
      if (result === 'downloaded') toast(t('savedFile'));
    });
    $('#btn-drive-restore').addEventListener('click', () => {
      toast(t('driveRestoreTip'));
      $('#import-file').click();
    });
    $('#btn-check-update').addEventListener('click', checkForUpdate);
    $('#btn-update-now').addEventListener('click', () => applyUpdate());
    $('#upd-close').addEventListener('click', () => $('#update-dialog').close());
    $('#btn-reset').addEventListener('click', async () => {
      if (!(await confirmDialog(t('resetConfirm'), t('resetYes')))) return;
      Store.reset();
      ui.paint = false;
      applyTheme();
      applyLanguage();
      showSettings(true);
      toast(t('resetDone'));
    });
    $('#btn-import').addEventListener('click', () => $('#import-file').click());
    $('#import-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const text = await file.text();
      try {
        const parsed = JSON.parse(text);
        if (!isValidState(parsed)) throw new Error('invalid');
      } catch (err) {
        toast(t('importFail'));
        return;
      }
      if (!(await confirmDialog(t('importConfirm'), t('import')))) return;
      Store.importJSON(text);
      applyTheme();
      applyLanguage();
      showSettings(true);
      toast(t('importDone'));
    });
  }

  /* ---------- share month ---------- */
  function openShare() {
    $('#share-title').textContent = t('shareTitle', `${t('months')[ui.month]} ${ui.year}`);
    $('#share-dialog').showModal();
  }

  async function shareMonth(kind) {
    const btns = [$('#share-image'), $('#share-pdf')];
    btns.forEach((b) => { b.disabled = true; });
    try {
      const canvas = MonthExport.renderCanvas({
        year: ui.year,
        month: ui.month,
        state: Store.state,
        t,
        typeName: (ty) => Store.typeName(ty),
        typeHours,
        rtl: LANG === 'ar',
      });
      const base = `${LANG === 'ar' ? 'nawbaty' : 'myshifts'}-${ui.year}-${pad(ui.month + 1)}`;
      const blob = kind === 'pdf'
        ? await MonthExport.canvasToPdf(canvas)
        : await MonthExport.canvasToBlob(canvas, 'image/png');
      const filename = `${base}.${kind === 'pdf' ? 'pdf' : 'png'}`;
      const result = await MonthExport.shareOrDownload(blob, filename, `${t('appName')} · ${t('months')[ui.month]} ${ui.year}`);
      $('#share-dialog').close();
      if (result === 'downloaded') toast(t('savedFile'));
    } catch (e) {
      console.warn(e);
      toast(t('shareFail'));
    } finally {
      btns.forEach((b) => { b.disabled = false; });
    }
  }

  /* ---------- install suggestion ---------- */
  const INSTALL_DISMISS_KEY = 'myshifts.installDismissedAt';
  const INSTALL_SNOOZE_DAYS = 3;
  let installEvent = null;

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: fullscreen)').matches
      || window.navigator.standalone === true;
  }
  function isIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function installSnoozed() {
    const at = Number(localStorage.getItem(INSTALL_DISMISS_KEY) || 0);
    return at && Date.now() - at < INSTALL_SNOOZE_DAYS * 864e5;
  }
  function installHintText() {
    if (installEvent) return t('installHint');
    if (isIos()) return t('installHintIos');
    return t('installHintManual');
  }

  function refreshInstallUI() {
    const can = !isStandalone();
    // Settings card: always offered while the app runs in the browser.
    $('#install-card').hidden = !can;
    $('#install-card-hint').textContent = installHintText();
    $('#btn-install-settings').hidden = !installEvent;
    // Banner: only when the browser can install it (or on iPhone), and not snoozed.
    const showBanner = can && !installSnoozed() && (installEvent || isIos());
    $('#install-banner').hidden = !showBanner;
    document.body.classList.toggle('with-install-banner', !!showBanner);
    $('#install-hint').textContent = installHintText();
    $('#btn-install').hidden = !installEvent;
  }

  async function promptInstall() {
    if (!installEvent) return;
    const ev = installEvent;
    installEvent = null;
    ev.prompt();
    try {
      const choice = await ev.userChoice;
      if (choice.outcome !== 'accepted') localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
    } catch (e) { /* ignore */ }
    refreshInstallUI();
  }

  function setupInstall() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      installEvent = e;
      refreshInstallUI();
    });
    window.addEventListener('appinstalled', () => {
      installEvent = null;
      $('#install-banner').hidden = true;
      document.body.classList.remove('with-install-banner');
      $('#install-card').hidden = true;
      toast(t('installed'));
    });
    $('#btn-install').addEventListener('click', promptInstall);
    $('#btn-install-settings').addEventListener('click', promptInstall);
    $('#btn-install-later').addEventListener('click', () => {
      localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
      $('#install-banner').hidden = true;
      document.body.classList.remove('with-install-banner');
    });
    refreshInstallUI();
  }

  /* ---------- updates ---------- */
  let swReg = null;
  let reloading = false;

  function showUpdateBanner(show) {
    $('#update-banner').hidden = !show;
  }

  function trackInstalling(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(true);
    });
  }

  function setupUpdates() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      swReg = reg;
      if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(true);
      trackInstalling(reg.installing);
      reg.addEventListener('updatefound', () => trackInstalling(reg.installing));
      // Check again whenever the app comes back to the foreground.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch((e) => console.warn('SW registration failed', e));
  }

  function waitForInstalled(worker) {
    return new Promise((resolve) => {
      if (worker.state === 'installed' || worker.state === 'activated') return resolve(worker.state);
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' || worker.state === 'activated' || worker.state === 'redundant') resolve(worker.state);
      });
    });
  }

  const UPDATED_FROM_KEY = 'myshifts.updatedFrom';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* phase: 'checking' | 'downloading' | 'installing' | 'uptodate' | 'updated' | 'error' */
  function setUpdateUI(phase, version) {
    const dlg = $('#update-dialog');
    const busy = ['checking', 'downloading', 'installing'].includes(phase);
    $('#upd-spinner').hidden = !busy;
    $('#upd-ok').hidden = !(phase === 'uptodate' || phase === 'updated');
    $('#upd-err').hidden = phase !== 'error';
    $('#upd-actions').hidden = busy;
    const prog = $('#upd-progress');
    prog.hidden = !busy;
    prog.classList.toggle('indeterminate', phase === 'checking');
    $('#upd-bar').style.width = phase === 'downloading' ? '60%' : phase === 'installing' ? '100%' : '';
    const texts = {
      checking: [t('checking'), t('checkingText')],
      downloading: [t('downloading'), t('downloadingText')],
      installing: [t('installing'), t('installingText')],
      uptodate: [t('upToDateTitle'), t('upToDateText', APP_VERSION)],
      updated: [t('updatedTitle'), t('updatedText', version || APP_VERSION)],
      error: [t('updateFailTitle'), t('updateFail')],
    };
    $('#upd-title').textContent = texts[phase][0];
    $('#upd-text').textContent = texts[phase][1];
    if (!dlg.open) dlg.showModal();
  }

  async function applyUpdate() {
    showUpdateBanner(false);
    setUpdateUI('installing');
    localStorage.setItem(UPDATED_FROM_KEY, APP_VERSION);
    await sleep(900); // let the progress bar finish so the step is visible
    if (swReg && swReg.waiting) {
      swReg.waiting.postMessage('skipWaiting'); // controllerchange then reloads the page
    } else {
      location.reload();
    }
  }

  async function checkForUpdate() {
    const btn = $('#btn-check-update');
    btn.disabled = true;
    const started = Date.now();
    setUpdateUI('checking');
    try {
      if (!swReg) throw new Error('no service worker');
      if (!swReg.waiting) {
        await swReg.update();
        if (swReg.installing) {
          setUpdateUI('downloading');
          await waitForInstalled(swReg.installing);
        }
      }
      // Keep the loading state on screen long enough to read.
      const wait = 1400 - (Date.now() - started);
      if (wait > 0) await sleep(wait);
      if (swReg.waiting) {
        await applyUpdate();
        return;
      }
      setUpdateUI('uptodate');
    } catch (e) {
      const wait = 1000 - (Date.now() - started);
      if (wait > 0) await sleep(wait);
      setUpdateUI('error');
    } finally {
      btn.disabled = false;
    }
  }

  /* After an update-triggered reload, confirm the new version clearly. */
  function announceUpdateResult() {
    const from = localStorage.getItem(UPDATED_FROM_KEY);
    if (!from) return;
    localStorage.removeItem(UPDATED_FROM_KEY);
    if (from !== APP_VERSION) setUpdateUI('updated', APP_VERSION);
  }

  function init() {
    Store.load();
    applyTheme();
    applyLanguage();
    const n = new Date();
    ui.year = n.getFullYear(); ui.month = n.getMonth();
    bind();
    renderCalendar();
    renderPaintBar();

    setupInstall();
    setupUpdates();
    announceUpdateResult();
  }

  init();
})();
