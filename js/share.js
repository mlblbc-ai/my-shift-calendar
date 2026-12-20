/* Render a month as an image, wrap it in a PDF, and share or download it. */
const MonthExport = (function () {
  const W = 1080;
  const PAD = 48;
  const GAP = 10;
  const FONT = 'system-ui, -apple-system, "Segoe UI", Tahoma, "Noto Sans Arabic", Roboto, sans-serif';
  const C = {
    bg: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#e2e8f0',
    cellBg: '#f8fafc', holiday: '#dc2626', holidayBg: '#fef2f2', accent: '#2563eb',
  };

  function pad2(n) { return String(n).padStart(2, '0'); }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Fit text into maxWidth by shrinking the font, then by wrapping onto 2 lines. */
  function fitLines(ctx, text, maxWidth, size, weight, minSize) {
    for (let s = size; s >= minSize; s -= 1) {
      ctx.font = `${weight} ${s}px ${FONT}`;
      if (ctx.measureText(text).width <= maxWidth) return { size: s, lines: [text] };
    }
    ctx.font = `${weight} ${minSize}px ${FONT}`;
    const words = text.split(/(?<=\/)|\s+/);
    const lines = [''];
    for (const w of words) {
      const cur = lines[lines.length - 1];
      const tryLine = cur ? (cur.endsWith('/') ? cur + w : cur + ' ' + w) : w;
      if (ctx.measureText(tryLine).width <= maxWidth || !cur) lines[lines.length - 1] = tryLine;
      else lines.push(w);
    }
    return { size: minSize, lines: lines.slice(0, 2) };
  }

  /* opts: { year, month, state, lang, t, typeName, typeHours, rtl } */
  function renderCanvas(opts) {
    const { year, month, state, t, typeName, typeHours, rtl } = opts;
    const splitMode = state.settings.dayLayout === 'split';
    const weekStart = Number(state.settings.weekStart);
    const first = new Date(year, month, 1);
    const offset = (first.getDay() - weekStart + 7) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const rows = Math.ceil((offset + daysInMonth) / 7);

    const cw = (W - PAD * 2 - GAP * 6) / 7;
    const ch = 150;
    const headerH = 150;
    const weekH = 50;
    const gridH = rows * ch + (rows - 1) * GAP;

    // Month stats
    const prefix = `${year}-${pad2(month + 1)}-`;
    let hours = 0, count = 0, hHours = 0, hCount = 0;
    const perType = new Map();
    const holidaysInMonth = [];
    for (const [date, ids] of Object.entries(state.shifts)) {
      if (!date.startsWith(prefix)) continue;
      const isHol = Object.prototype.hasOwnProperty.call(state.holidays, date);
      for (const id of ids) {
        const type = state.types.find((x) => x.id === id);
        if (!type) continue;
        perType.set(id, (perType.get(id) || 0) + 1);
        if (type.noHours) continue;
        const h = typeHours(type);
        hours += h; count++;
        if (isHol) { hHours += h; hCount++; }
      }
    }
    for (const [date, name] of Object.entries(state.holidays)) {
      if (date.startsWith(prefix)) holidaysInMonth.push([Number(date.slice(8)), name]);
    }
    holidaysInMonth.sort((a, b) => a[0] - b[0]);

    const statsH = 140;
    const legendRows = Math.ceil(state.types.filter((x) => perType.get(x.id)).length / 3);
    const legendH = legendRows * 44;
    const holH = holidaysInMonth.length ? 30 + holidaysInMonth.length * 36 : 0;
    const H = PAD + headerH + weekH + gridH + 40 + statsH + legendH + holH + PAD;

    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = Math.ceil(H);
    const ctx = canvas.getContext('2d');
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, canvas.height);

    const startX = rtl ? W - PAD : PAD;
    const endX = rtl ? PAD : W - PAD;
    const startAlign = rtl ? 'right' : 'left';
    const endAlign = rtl ? 'left' : 'right';

    // Header
    let y = PAD;
    ctx.textBaseline = 'top';
    ctx.textAlign = startAlign;
    ctx.fillStyle = C.accent;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(t('appName'), startX, y);
    ctx.fillStyle = C.text;
    ctx.font = `800 60px ${FONT}`;
    ctx.fillText(`${t('months')[month]} ${year}`, startX, y + 50);
    y += headerH;

    // Column x positions (column 0 is the first day of the week, on the start side)
    const colX = (i) => (rtl ? W - PAD - (i + 1) * cw - i * GAP : PAD + i * (cw + GAP));

    // Weekday names
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 7; i++) {
      const d = (weekStart + i) % 7;
      ctx.fillStyle = d === 5 ? C.holiday : C.muted;
      ctx.font = `700 26px ${FONT}`;
      const label = t('days')[d];
      const fit = fitLines(ctx, label, cw - 6, 26, 700, 16);
      ctx.font = `700 ${fit.size}px ${FONT}`;
      ctx.fillText(fit.lines[0], colX(i) + cw / 2, y + weekH / 2 - 4);
    }
    y += weekH;

    // Cells
    for (let day = 1; day <= daysInMonth; day++) {
      const idx = offset + day - 1;
      const r = Math.floor(idx / 7), c = idx % 7;
      const x = colX(c), cy = y + r * (ch + GAP);
      const key = `${prefix}${pad2(day)}`;
      const isHol = Object.prototype.hasOwnProperty.call(state.holidays, key);
      const types = (state.shifts[key] || []).map((id) => state.types.find((x) => x.id === id)).filter(Boolean);
      const halves = splitMode && types.length > 0 && !types.some((ty) => ty.noHours);

      ctx.save();
      roundRect(ctx, x, cy, cw, ch, 16);
      ctx.clip();
      if (types.length) {
        if (halves) {
          // Fixed day half (reading side) and night half.
          const halfW = cw / 2;
          const parts = [types.filter((ty) => !isNightType(ty)), types.filter((ty) => isNightType(ty))];
          parts.forEach((part, pi) => {
            const hx = rtl ? x + cw - (pi + 1) * halfW : x + pi * halfW;
            if (!part.length) { ctx.fillStyle = isHol ? C.holidayBg : C.cellBg; ctx.fillRect(hx, cy, halfW, ch); return; }
            const band = ch / part.length;
            part.forEach((ty, i) => { ctx.fillStyle = ty.color; ctx.fillRect(Math.floor(hx), cy + i * band, Math.ceil(halfW) + 1, Math.ceil(band)); });
          });
          ctx.strokeStyle = 'rgba(148,163,184,0.6)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(x + cw / 2, cy); ctx.lineTo(x + cw / 2, cy + ch); ctx.stroke(); ctx.setLineDash([]);
        } else {
        // The first band also holds the day number, so text slots line up with bands.
        const slot = (ch - 52) / types.length;
        types.forEach((ty, i) => {
          const top = i === 0 ? cy : cy + 52 + i * slot;
          const bottom = cy + 52 + (i + 1) * slot;
          ctx.fillStyle = ty.color;
          ctx.fillRect(x, top, cw, Math.ceil(bottom - top));
        });
        }
      } else {
        ctx.fillStyle = isHol ? C.holidayBg : C.cellBg;
        ctx.fillRect(x, cy, cw, ch);
      }
      ctx.restore();
      if (!types.length || halves) {
        roundRect(ctx, x + 0.5, cy + 0.5, cw - 1, ch - 1, 16);
        ctx.strokeStyle = C.border; ctx.lineWidth = 1.5; ctx.stroke();
      }

      // Day number
      const numX = rtl ? x + cw - 14 : x + 14;
      ctx.textAlign = startAlign;
      ctx.textBaseline = 'top';
      ctx.font = `800 32px ${FONT}`;
      const numOnColor = halves ? types.some((ty) => !isNightType(ty)) : types.length > 0;
      if (isHol && numOnColor) {
        const tw = ctx.measureText(String(day)).width;
        ctx.fillStyle = '#ffffff';
        roundRect(ctx, rtl ? numX - tw - 8 : numX - 8, cy + 8, tw + 16, 40, 20);
        ctx.fill();
      }
      ctx.fillStyle = isHol ? C.holiday : (numOnColor ? '#ffffff' : C.text);
      ctx.fillText(String(day), numX, cy + 12);
      if (isHol) {
        ctx.textAlign = endAlign;
        ctx.font = `700 26px ${FONT}`;
        const markOnColor = halves ? types.some((ty) => isNightType(ty)) : types.length > 0;
        ctx.fillStyle = markOnColor ? '#ffffff' : C.holiday;
        ctx.fillText('★', rtl ? x + 12 : x + cw - 12, cy + 12);
      }

      // Shift names, one per band
      if (types.length) {
        const top = cy + 50;
        const slot = (ch - 52) / types.length;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (halves) {
          const halfW = cw / 2;
          [types.filter((ty) => !isNightType(ty)), types.filter((ty) => isNightType(ty))].forEach((part, pi) => {
            const cx = rtl ? x + cw - (pi + 0.5) * halfW : x + (pi + 0.5) * halfW;
            const slotH = (ch - 52) / Math.max(part.length, 1);
            part.forEach((ty, i) => {
              const fit = fitLines(ctx, typeName(ty), halfW - 8, 20, 700, 12);
              ctx.font = `700 ${fit.size}px ${FONT}`;
              ctx.fillStyle = '#ffffff';
              ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
              const lh = fit.size * 1.15;
              const cyText = top + slotH * i + slotH / 2 - ((fit.lines.length - 1) * lh) / 2;
              fit.lines.forEach((line, li) => ctx.fillText(line, cx, cyText + li * lh));
              ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            });
          });
        } else types.forEach((ty, i) => {
          const fit = fitLines(ctx, typeName(ty), cw - 12, 24, 700, 15);
          ctx.font = `700 ${fit.size}px ${FONT}`;
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
          const lh = fit.size * 1.15;
          const cyText = top + slot * i + slot / 2 - ((fit.lines.length - 1) * lh) / 2;
          fit.lines.forEach((line, li) => ctx.fillText(line, x + cw / 2, cyText + li * lh));
          ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        });
      }
    }
    y += gridH + 40;

    // Stats tiles
    const tiles = [
      [t('totalHours'), hours, C.text],
      [t('shiftCount'), count, C.text],
      [t('holidayShifts'), hCount, C.holiday],
      [t('holidayHours'), hHours, C.holiday],
    ];
    const tw = (W - PAD * 2 - GAP * 3) / 4;
    tiles.forEach(([label, value, color], i) => {
      const x = rtl ? W - PAD - (i + 1) * tw - i * GAP : PAD + i * (tw + GAP);
      roundRect(ctx, x, y, tw, statsH - 20, 16);
      ctx.fillStyle = C.cellBg; ctx.fill();
      ctx.strokeStyle = C.border; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = startAlign; ctx.textBaseline = 'top';
      const tx = rtl ? x + tw - 18 : x + 18;
      ctx.fillStyle = color; ctx.font = `800 44px ${FONT}`;
      ctx.fillText(String(Math.round(value * 100) / 100), tx, y + 14);
      const fit = fitLines(ctx, label, tw - 30, 20, 500, 14);
      ctx.fillStyle = C.muted; ctx.font = `500 ${fit.size}px ${FONT}`;
      fit.lines.forEach((line, li) => ctx.fillText(line, tx, y + 68 + li * fit.size * 1.2));
    });
    y += statsH;

    // Legend
    const used = state.types.filter((x) => perType.get(x.id));
    const colW = (W - PAD * 2) / 3;
    used.forEach((ty, i) => {
      const r = Math.floor(i / 3), c = i % 3;
      const lx = rtl ? W - PAD - c * colW : PAD + c * colW;
      const ly = y + r * 44 + 16;
      ctx.fillStyle = ty.color;
      ctx.beginPath(); ctx.arc(rtl ? lx - 12 : lx + 12, ly, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.text; ctx.font = `600 24px ${FONT}`;
      ctx.textAlign = startAlign; ctx.textBaseline = 'middle';
      ctx.fillText(`${typeName(ty)} × ${perType.get(ty.id)}`, rtl ? lx - 32 : lx + 32, ly);
    });
    y += legendH;

    // Public holidays list
    if (holidaysInMonth.length) {
      y += 10;
      ctx.textAlign = startAlign; ctx.textBaseline = 'top';
      holidaysInMonth.forEach(([d, name]) => {
        ctx.fillStyle = C.holiday; ctx.font = `600 24px ${FONT}`;
        const label = `★ ${d} ${t('months')[month]}${name ? ' · ' + name : ''} · ${t('officialHoliday')}`;
        ctx.fillText(label, startX, y);
        y += 36;
      });
    }
    return canvas;
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  }

  /* Minimal single-page PDF with one JPEG image filling the page width (A4 width). */
  async function canvasToPdf(canvas) {
    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    const jpeg = new Uint8Array(await jpegBlob.arrayBuffer());
    const pw = 595.28;
    const ph = +(pw * canvas.height / canvas.width).toFixed(2);
    const enc = new TextEncoder();
    const parts = [];
    const offsets = [];
    let len = 0;
    const push = (chunk) => { const b = typeof chunk === 'string' ? enc.encode(chunk) : chunk; parts.push(b); len += b.length; };
    const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };

    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
    obj(4, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
      push(jpeg);
      push('\nendstream');
    });
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    const xref = len;
    let x = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) x += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    push(x);
    push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* Returns 'shared', 'downloaded' or 'cancelled'. */
  async function shareOrDownload(blob, filename, title) {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return 'shared';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
      }
    }
    downloadBlob(blob, filename);
    return 'downloaded';
  }

  return { renderCanvas, canvasToBlob, canvasToPdf, shareOrDownload };
})();
