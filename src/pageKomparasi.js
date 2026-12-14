import { evaluateMamdani, getCentroidSamples } from './fuzzyEngine.js';
import { FuzzyChartsManager } from './charts.js';
import {
  PRESET_SPOTS, fmtNum, fmtVal, statusMeta, createEl, announce,
  loadActiveSpot, saveActiveSpot, loadComparisonList, saveComparisonList
} from './store.js';
import { initShell, updateNavCompareBadge } from './shell.js';

const active = loadActiveSpot();
const samplePts = getCentroidSamples(active.sampleMode);
const charts = new FuzzyChartsManager();

let list = [];
let ranked = [];

function persist(message) {
  if (!saveComparisonList(list)) {
    const banner = document.getElementById('storage-error-banner');
    if (banner) banner.hidden = false;
  }
  render();
  if (message) announce(message);
}

function openSpotIn(item, page) {
  saveActiveSpot({ name: item.name, temp: item.temp, noise: item.noise, light: item.light, sampleMode: active.sampleMode });
  window.location.href = page;
}

function textColorVar(statusKey) {
  if (statusKey === 'ideal') return 'var(--status-ideal)';
  if (statusKey === 'cukup') return 'var(--status-santai)';
  return 'var(--status-tidak)';
}

function buildCard(item, idx) {
  const isTop = idx === 0 && ranked.length >= 2;
  const card = createEl('article', `${isTop ? 'surface-elevated' : 'surface-card'} p-6 flex flex-col justify-between gap-5`);
  if (isTop) {
    card.style.borderColor = 'var(--accent)';
    card.style.borderWidth = '2px';
  }

  const top = createEl('div', 'space-y-4');
  const rankRow = createEl('div', 'flex items-center justify-between gap-2');
  rankRow.appendChild(createEl('span', 'rank-badge', isTop ? 'Peringkat 1 · Pilihan Terbaik' : `Peringkat ${idx + 1}`));
  if (item.isSampleNote) rankRow.appendChild(createEl('span', 'text-xs text-muted-custom', item.isSampleNote));
  top.appendChild(rankRow);

  top.appendChild(createEl('h2', 'text-xl font-bold leading-snug break-words', item.name));

  const scoreRow = createEl('div', 'flex flex-wrap items-center justify-between gap-3');
  const scoreWrap = createEl('div', 'flex items-baseline gap-1.5');
  const score = createEl('span', 'font-editorial text-4xl font-bold tabular-nums leading-none', fmtNum(item.calc.centroid.zStar));
  score.style.color = 'var(--accent)';
  scoreWrap.append(score, createEl('span', 'text-sm text-muted-custom font-semibold', '/ 100'));
  scoreRow.appendChild(scoreWrap);
  const meta = statusMeta(item.calc.classification.key);
  scoreRow.appendChild(createEl('span', `status-tag ${meta.cls}`, `${meta.symbol} ${item.calc.classification.shortLabel}`));
  top.appendChild(scoreRow);

  const metrics = createEl('dl', 'grid grid-cols-3 gap-2 surface-subtle p-3.5 text-center');
  for (const [label, val] of [['Suhu', `${fmtVal(item.temp)} °C`], ['Bising', `${fmtVal(item.noise)} dB`], ['Cahaya', `${fmtVal(item.light)} Lux`]]) {
    const cell = createEl('div', 'space-y-0.5');
    cell.appendChild(createEl('dt', 'text-xs text-muted-custom', label));
    cell.appendChild(createEl('dd', 'font-formula font-bold text-sm truncate', val));
    metrics.appendChild(cell);
  }
  top.appendChild(metrics);

  const k3 = createEl('ul', 'divide-y text-sm');
  k3.style.borderColor = 'var(--border-soft)';
  for (const rec of item.calc.recommendations) {
    const rMeta = statusMeta(rec.statusKey);
    const li = createEl('li', 'py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3');
    li.style.borderColor = 'var(--border-soft)';
    li.appendChild(createEl('span', 'text-muted-custom', rec.param));
    const statusText = createEl('span', 'font-semibold text-xs sm:text-sm shrink-0', `${rMeta.symbol} ${rec.statusLabel}`);
    statusText.style.color = textColorVar(rec.statusKey);
    li.appendChild(statusText);
    k3.appendChild(li);
  }
  top.appendChild(k3);
  card.appendChild(top);

  const actions = createEl('div', 'pt-4 border-t flex flex-wrap items-center gap-2');
  actions.style.borderColor = 'var(--border-soft)';
  const editBtn = createEl('button', 'btn-secondary flex-1', 'Ubah');
  editBtn.type = 'button';
  editBtn.setAttribute('aria-label', `Ubah parameter ${item.name} di halaman Evaluasi`);
  editBtn.addEventListener('click', () => openSpotIn(item, './index.html'));

  const calcBtn = createEl('button', 'btn-secondary flex-1', 'Hitungan');
  calcBtn.type = 'button';
  calcBtn.setAttribute('aria-label', `Lihat detail perhitungan ${item.name}`);
  calcBtn.addEventListener('click', () => openSpotIn(item, './perhitungan.html'));

  const removeBtn = createEl('button', 'btn-danger-quiet shrink-0', 'Hapus');
  removeBtn.type = 'button';
  removeBtn.setAttribute('aria-label', `Hapus ${item.name} dari komparasi`);
  removeBtn.addEventListener('click', () => {
    list = list.filter((c) => c.id !== item.id);
    persist(`${item.name} dihapus dari komparasi.`);
  });
  actions.append(editBtn, calcBtn, removeBtn);
  card.appendChild(actions);
  return card;
}

function render() {
  const count = list.length;
  updateNavCompareBadge(count);
  const clearBtn = document.getElementById('clear-comparison-btn');
  if (clearBtn) clearBtn.disabled = count === 0;

  const empty = document.getElementById('comparison-empty-state');
  const single = document.getElementById('comparison-single-notice');
  const grid = document.getElementById('comparison-cards-grid');
  const chartSection = document.getElementById('compare-chart-section');

  ranked = list
    .map((spot) => ({ ...spot, calc: evaluateMamdani(spot.temp, spot.noise, spot.light, samplePts) }))
    .sort((a, b) => b.calc.centroid.zStar - a.calc.centroid.zStar);

  empty.hidden = count !== 0;
  single.hidden = count !== 1;
  grid.hidden = count === 0;
  grid.replaceChildren(...ranked.map(buildCard));

  const showChart = count >= 2;
  chartSection.hidden = !showChart;
  if (showChart) {
    charts.renderComparisonChart(ranked);
    const best = ranked[0];
    const worst = ranked[ranked.length - 1];
    const gap = best.calc.centroid.zStar - worst.calc.centroid.zStar;
    document.getElementById('compare-chart-summary').textContent =
      `${best.name} menempati peringkat pertama dengan skor ${fmtNum(best.calc.centroid.zStar)}, unggul ${fmtNum(gap)} poin dari ${worst.name}.`;
  }
}

function loadPresets() {
  list = PRESET_SPOTS.map((item) => ({ ...item }));
  persist('Tiga sampel uji dimuat.');
}

function bootstrap() {
  initShell(() => charts.refreshTheme(null, ranked));
  const loaded = loadComparisonList();
  list = loaded.list;
  document.getElementById('storage-error-banner').hidden = !loaded.error;

  document.getElementById('load-preset-comparison-btn')?.addEventListener('click', loadPresets);
  document.getElementById('empty-load-preset-btn')?.addEventListener('click', loadPresets);
  document.getElementById('clear-comparison-btn')?.addEventListener('click', () => {
    list = [];
    persist('Papan komparasi dikosongkan.');
  });
  document.getElementById('reset-storage-btn')?.addEventListener('click', () => {
    list = [{ ...PRESET_SPOTS[0] }, { ...PRESET_SPOTS[1] }];
    document.getElementById('storage-error-banner').hidden = true;
    persist('Data komparasi dipulihkan.');
  });

  render();
}

bootstrap();
