import { evaluateMamdani, getCentroidSamples } from './fuzzyEngine.js';
import { FuzzyChartsManager } from './charts.js';
import {
  PRESET_SPOTS, fmtNum, fmtVal, statusMeta, outputShortKey, createEl, announce,
  loadActiveSpot, saveActiveSpot, loadComparisonList
} from './store.js';
import { initShell } from './shell.js';

const charts = new FuzzyChartsManager();
let spot = loadActiveSpot();
let result = null;
let switcherSpots = [];

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function samplePoints() {
  return getCentroidSamples(spot.sampleMode);
}

function buildSwitcher() {
  const select = document.getElementById('active-spot-switcher');
  if (!select) return;
  const { list } = loadComparisonList();
  switcherSpots = list.map((s) => ({ name: s.name, temp: s.temp, noise: s.noise, light: s.light }));
  for (const preset of PRESET_SPOTS.slice(0, 2)) {
    if (!switcherSpots.some((s) => s.name === preset.name)) {
      switcherSpots.push({ name: preset.name, temp: preset.temp, noise: preset.noise, light: preset.light });
    }
  }
  if (!switcherSpots.some((s) => s.name === spot.name)) {
    switcherSpots.unshift({ name: spot.name, temp: spot.temp, noise: spot.noise, light: spot.light });
  }
  select.replaceChildren(...switcherSpots.map((s, i) => {
    const opt = createEl('option', '', `${s.name} (${fmtVal(s.temp)} °C, ${fmtVal(s.noise)} dB, ${fmtVal(s.light)} Lux)`);
    opt.value = String(i);
    return opt;
  }));
  select.value = String(Math.max(0, switcherSpots.findIndex((s) => s.name === spot.name)));
}

function renderContext() {
  setText('context-name', spot.name);
  setText('context-params', `${fmtVal(spot.temp)} °C · ${fmtVal(spot.noise)} dB · ${fmtVal(spot.light)} Lux`);
  setText('context-score', fmtNum(result.centroid.zStar));
  const meta = statusMeta(result.classification.key);
  const badge = document.getElementById('context-badge');
  if (badge) {
    badge.className = `status-tag ${meta.cls}`;
    badge.textContent = `${meta.symbol} ${result.classification.shortLabel}`;
  }
  setText('temp-chart-val', `${fmtVal(spot.temp)} °C`);
  setText('noise-chart-val', `${fmtVal(spot.noise)} dB`);
  setText('light-chart-val', `${fmtVal(spot.light)} Lux`);
}

function renderRecommendations() {
  const grid = document.getElementById('ergonomic-recommendations-grid');
  grid.replaceChildren(...result.recommendations.map((rec) => {
    const meta = statusMeta(rec.statusKey);
    const card = createEl('article', 'surface-card p-5 space-y-3 flex flex-col justify-between');
    const top = createEl('div', 'space-y-2.5');

    const head = createEl('div', 'flex items-baseline justify-between gap-2');
    head.appendChild(createEl('h3', 'font-bold text-base', rec.param));
    head.appendChild(createEl('span', 'font-formula text-base font-bold shrink-0', rec.valueText));
    top.appendChild(head);

    top.appendChild(createEl('p', 'font-formula text-xs text-muted-custom', `Standar K3: ${rec.standardText}`));
    top.appendChild(createEl('div', '', '').appendChild(createEl('span', `status-tag ${meta.cls}`, `${meta.symbol} ${rec.statusLabel}`)).parentNode);
    top.appendChild(createEl('p', 'text-sm text-muted-custom pt-1', rec.advice));

    card.appendChild(top);
    return card;
  }));
}

function renderSteps() {
  const groups = [
    [`Suhu (${fmtVal(spot.temp)} °C)`, result.fuzzification.temp],
    [`Kebisingan (${fmtVal(spot.noise)} dB)`, result.fuzzification.noise],
    [`Pencahayaan (${fmtVal(spot.light)} Lux)`, result.fuzzification.light]
  ];
  document.getElementById('step1-fuzzification-cards').replaceChildren(...groups.map(([title, entries]) => {
    const card = createEl('div', 'surface-subtle p-4 space-y-3');
    card.appendChild(createEl('h4', 'font-bold text-sm', title));
    const ul = createEl('ul', 'space-y-2.5 text-sm');
    for (const [term, mu] of Object.entries(entries)) {
      const li = createEl('li', 'space-y-1');
      const row = createEl('div', 'flex justify-between gap-2 font-formula text-xs sm:text-sm');
      row.appendChild(createEl('span', mu > 0 ? 'font-semibold' : 'text-muted-custom', term));
      const val = createEl('span', mu > 0 ? 'font-bold' : 'text-muted-custom', fmtNum(mu));
      if (mu > 0) val.style.color = 'var(--accent)';
      row.appendChild(val);

      const track = createEl('div', 'mu-bar-track');
      const fill = createEl('div', 'mu-bar-fill');
      fill.style.width = `${Math.round(mu * 100)}%`;
      track.appendChild(fill);

      li.append(row, track);
      ul.appendChild(li);
    }
    card.appendChild(ul);
    return card;
  }));

  document.getElementById('active-rules-tbody').replaceChildren(...result.activeRules.map((rule) => {
    const tr = createEl('tr', 'border-b last:border-b-0');
    tr.style.borderColor = 'var(--border-soft)';
    tr.appendChild(createEl('td', 'py-3 px-4 font-formula font-bold', rule.id));
    tr.appendChild(createEl('td', 'py-3 px-4 text-sm', `${rule.temp}, ${rule.noise}, ${rule.light}`));
    const tdOut = createEl('td', 'py-3 px-4');
    const meta = statusMeta(outputShortKey(rule.output));
    tdOut.appendChild(createEl('span', `status-tag ${meta.cls}`, `${meta.symbol} ${rule.output}`));
    tr.appendChild(tdOut);
    tr.appendChild(createEl('td', 'py-3 px-4 font-formula text-xs sm:text-sm text-muted-custom', `min(${fmtNum(rule.muTemp)}; ${fmtNum(rule.muNoise)}; ${fmtNum(rule.muLight)})`));
    tr.appendChild(createEl('td', 'py-3 px-4 font-formula font-bold text-right', fmtNum(rule.alpha)));
    return tr;
  }));

  document.getElementById('step3-aggregation-cards').replaceChildren(...['Sangat Ideal', 'Cukup Nyaman', 'Tidak Nyaman'].map((term) => {
    const meta = statusMeta(outputShortKey(term));
    const contributors = result.activeRules.filter((r) => r.output === term).map((r) => r.id);
    const card = createEl('div', 'surface-subtle p-4 space-y-2.5');
    const top = createEl('div', 'flex items-center justify-between gap-2');
    top.appendChild(createEl('span', `status-tag ${meta.cls}`, `${meta.symbol} ${term}`));
    top.appendChild(createEl('span', 'font-formula font-bold text-lg', fmtNum(result.aggregation[term])));
    card.appendChild(top);
    card.appendChild(createEl('p', 'font-formula text-xs text-muted-custom', contributors.length ? `Kontributor: ${contributors.join(', ')}` : 'Tidak ada aturan aktif'));
    return card;
  }));

  const nonZero = result.centroid.samples.filter((s) => s.mu > 0);
  const modeDesc = spot.sampleMode === '1001'
    ? '1.001 titik (Δw = 0,1 dari 0 sampai 100)'
    : spot.sampleMode === '101'
      ? '101 titik (Δw = 1,0 dari 0 sampai 100)'
      : (nonZero.length ? nonZero.map((s) => `(${s.w}×${fmtNum(s.mu)})`).join(' + ') : '10 titik sampel');
  const finalLine = createEl('p', 'font-bold text-sm sm:text-base pt-1', `Z* = ${fmtNum(result.centroid.numerator)} / ${fmtNum(result.centroid.denominator)} = ${fmtNum(result.centroid.zStar)}`);
  finalLine.style.color = 'var(--accent)';
  document.getElementById('step4-formula-box').replaceChildren(
    createEl('p', '', `Pembilang = ∑(wᵢ × μ(wᵢ)) pada ${modeDesc} = ${fmtNum(result.centroid.numerator)}`),
    createEl('p', '', `Penyebut = ∑μ(wᵢ) = ${fmtNum(result.centroid.denominator)}`),
    finalLine
  );

  const tableWrap = document.getElementById('centroid-table-wrap');
  if (tableWrap) {
    tableWrap.classList.toggle('max-h-80', spot.sampleMode === '101');
  }

  const displaySamples = spot.sampleMode === '1001'
    ? result.centroid.samples.filter((s) => Math.abs(s.w % 10) < 1e-9)
    : result.centroid.samples;

  setText(
    'centroid-table-caption',
    spot.sampleMode === '1001'
      ? 'Ringkasan 11 titik kelipatan 10 dari total 1.001 titik hitungan (Δw = 0,1).'
      : `Menampilkan seluruh ${displaySamples.length} titik sampel.`
  );

  document.getElementById('centroid-samples-tbody').replaceChildren(...displaySamples.map((s) => {
    const tr = createEl('tr', 'border-b last:border-b-0');
    tr.style.borderColor = 'var(--border-soft)';
    tr.appendChild(createEl('td', 'py-2 px-3.5 font-bold', `w = ${s.w}`));
    tr.appendChild(createEl('td', 'py-2 px-3.5 text-muted-custom', `${fmtNum(s.clipped['Tidak Nyaman'])} / ${fmtNum(s.clipped['Cukup Nyaman'])} / ${fmtNum(s.clipped['Sangat Ideal'])}`));
    tr.appendChild(createEl('td', 'py-2 px-3.5 text-right', fmtNum(s.mu)));
    tr.appendChild(createEl('td', 'py-2 px-3.5 text-right font-bold', fmtNum(s.product)));
    return tr;
  }));
}

function renderAll() {
  result = evaluateMamdani(spot.temp, spot.noise, spot.light, samplePoints());
  renderContext();
  renderRecommendations();
  renderSteps();
  charts.updateAll(result);
}

function bootstrap() {
  initShell(() => charts.refreshTheme(result));
  buildSwitcher();

  const sampleSelect = document.getElementById('sample-mode-select');
  sampleSelect.value = spot.sampleMode;
  sampleSelect.addEventListener('change', () => {
    spot.sampleMode = sampleSelect.value;
    saveActiveSpot(spot);
    renderAll();
    const label = spot.sampleMode === '1001'
      ? 'Memakai 1.001 titik sampel (Δw = 0,1).'
      : spot.sampleMode === '101'
        ? 'Memakai 101 titik sampel.'
        : 'Memakai 10 titik diskrit.';
    announce(label);
  });

  document.getElementById('active-spot-switcher').addEventListener('change', (e) => {
    const chosen = switcherSpots[Number(e.target.value)];
    if (!chosen) return;
    spot = { ...chosen, sampleMode: spot.sampleMode };
    saveActiveSpot(spot);
    renderAll();
    announce(`Menampilkan perhitungan ${spot.name}, skor ${fmtNum(result.centroid.zStar)}.`);
  });

  const ok = charts.init();
  setText('chart-loading-status', ok ? 'Real-time' : 'Mode angka');
  document.getElementById('chart-error-box').hidden = ok;

  renderAll();
}

bootstrap();
