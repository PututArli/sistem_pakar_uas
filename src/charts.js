import {
  fuzzifyTemp,
  fuzzifyNoise,
  fuzzifyLight,
  membershipOutput,
  aggregatedMembershipAt
} from './fuzzyEngine.js';

function getPalette() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (isDark) {
    return {
      text: '#F4EDE2', muted: '#C4B3A3', grid: 'rgba(196, 179, 163, 0.16)',
      accent: '#ED7D55', accentFill: 'rgba(237, 125, 85, 0.26)',
      low: '#F78E8F', mid: '#F5BE58', high: '#74DA9E', badgeFg: '#17120F'
    };
  }
  return {
    text: '#211813', muted: '#5C473B', grid: 'rgba(92, 71, 59, 0.14)',
    accent: '#A63A1B', accentFill: 'rgba(166, 58, 27, 0.22)',
    low: '#962627', mid: '#7A4A00', high: '#1B5334', badgeFg: '#FFFDF8'
  };
}

// Draws the vertical marker for the crisp input value or the Z* centroid.
const verticalMarkerPlugin = {
  id: 'verticalMarker',
  afterDatasetsDraw(chart, _args, options) {
    if (!options || typeof options.value !== 'number') return;
    const xScale = chart.scales.x;
    const yScale = chart.scales.y;
    if (!xScale || !yScale) return;

    const xPos = xScale.getPixelForValue(options.value);
    if (xPos < xScale.left || xPos > xScale.right) return;

    const ctx = chart.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash(options.dash || [5, 4]);
    ctx.lineWidth = options.lineWidth || 2;
    ctx.strokeStyle = options.color || '#A63A1B';
    ctx.moveTo(xPos, yScale.top);
    ctx.lineTo(xPos, yScale.bottom);
    ctx.stroke();

    if (options.label) {
      ctx.setLineDash([]);
      ctx.font = '700 12px "Cascadia Mono", Consolas, monospace';
      const boxW = ctx.measureText(options.label).width + 14;
      const boxH = 22;
      let boxX = xPos - boxW / 2;
      if (boxX < xScale.left + 2) boxX = xScale.left + 2;
      if (boxX + boxW > xScale.right - 2) boxX = xScale.right - boxW - 2;
      const boxY = yScale.top + 4;

      ctx.fillStyle = options.badgeBg || options.color || '#A63A1B';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 5);
      ctx.fill();

      ctx.fillStyle = options.badgeFg || '#FFFDF8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(options.label, boxX + boxW / 2, boxY + boxH / 2);
    }
    ctx.restore();
  }
};

// Draws the exact Z* score label at the right end of each horizontal comparison bar.
const barValueLabelPlugin = {
  id: 'barValueLabel',
  afterDatasetsDraw(chart, _args, options) {
    if (!options || !options.enabled) return;
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data) return;
    const ctx = chart.ctx;
    const dataset = chart.data.datasets[0];
    ctx.save();
    ctx.font = '700 12px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = options.color || '#211813';
    ctx.textBaseline = 'middle';
    meta.data.forEach((bar, i) => {
      const val = dataset.data[i];
      if (typeof val !== 'number') return;
      const text = val.toFixed(2).replace('.', ',');
      const xRight = chart.chartArea.right;
      const textW = ctx.measureText(text).width;
      const placeInside = bar.x + textW + 12 > xRight;
      ctx.textAlign = placeInside ? 'right' : 'left';
      ctx.fillStyle = placeInside ? (options.insideColor || '#FFFDF8') : (options.color || '#211813');
      ctx.fillText(text, placeInside ? bar.x - 8 : bar.x + 8, bar.y);
    });
    ctx.restore();
  }
};

function generateRange(min, max, step = 1) {
  const pts = [];
  for (let v = min; v <= max + 1e-9; v += step) pts.push(Math.round(v * 100) / 100);
  return pts;
}

export class FuzzyChartsManager {
  constructor() {
    this.charts = {};
    this.ready = false;
  }

  init() {
    const ChartGlobal = window.Chart;
    if (!ChartGlobal) return false;
    ChartGlobal.register(verticalMarkerPlugin, barValueLabelPlugin);
    this.ready = true;
    this.createLineCharts();
    return true;
  }

  baseOptions(minX, maxX, xTitle, palette, markerOpts) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: palette.text, boxWidth: 12, boxHeight: 12, padding: 12, font: { size: 11, weight: '600' } }
        },
        tooltip: {
          callbacks: { label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(2).replace('.', ',')}` }
        },
        verticalMarker: markerOpts,
        barValueLabel: { enabled: false }
      },
      scales: {
        x: {
          type: 'linear', min: minX, max: maxX,
          title: { display: true, text: xTitle, color: palette.muted, font: { size: 12, weight: '600' } },
          ticks: { color: palette.muted, font: { size: 11 } },
          grid: { color: palette.grid }
        },
        y: {
          min: 0, max: 1.08,
          ticks: {
            stepSize: 0.25, color: palette.muted, font: { size: 11 },
            callback: (val) => (val <= 1 ? val.toFixed(2).replace('.', ',') : '')
          },
          grid: { color: palette.grid }
        }
      }
    };
  }

  marker(palette, value, label, solid = false) {
    return {
      value, label,
      color: palette.accent, badgeBg: palette.accent, badgeFg: palette.badgeFg,
      dash: solid ? [] : undefined, lineWidth: solid ? 2.5 : 2
    };
  }

  inputChart(canvasId, key, range, sets, fuzzify, title, markerVal, markerPrefix) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const palette = getPalette();
    const colors = [sets[0][1], sets[1][1], sets[2][1]].map((c) => palette[c]);
    this.charts[key] = new window.Chart(canvas, {
      type: 'line',
      data: {
        datasets: sets.map(([name], i) => ({
          label: name,
          data: range.map((x) => ({ x, y: fuzzify(x)[name] })),
          borderColor: colors[i],
          borderWidth: 2,
          borderDash: i === 1 ? [6, 3] : [],
          pointRadius: 0,
          tension: 0
        }))
      },
      options: this.baseOptions(range[0], range[range.length - 1], title, palette, this.marker(palette, markerVal, `${markerPrefix} = ${markerVal}`))
    });
  }

  createLineCharts() {
    this.inputChart('temp-chart', 'temp', generateRange(16, 36, 0.5), [['Dingin', 'mid'], ['Nyaman', 'high'], ['Panas', 'low']], fuzzifyTemp, 'Suhu Ruangan (°C)', 25, 'x');
    this.inputChart('noise-chart', 'noise', generateRange(30, 100, 1), [['Tenang', 'high'], ['Sedang', 'mid'], ['Bising', 'low']], fuzzifyNoise, 'Kebisingan (dB)', 60, 'y');
    this.inputChart('light-chart', 'light', generateRange(0, 600, 5), [['Redup', 'low'], ['Cukup', 'mid'], ['Terang', 'high']], fuzzifyLight, 'Pencahayaan (Lux)', 300, 'z');

    const outCanvas = document.getElementById('output-chart');
    if (!outCanvas) return;
    const palette = getPalette();
    const ws = generateRange(0, 100, 1);
    const outSet = (label, color, order) => ({
      label,
      data: ws.map((w) => ({ x: w, y: membershipOutput(w)[label] })),
      borderColor: palette[color], borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, fill: false, tension: 0, order
    });
    this.charts.output = new window.Chart(outCanvas, {
      type: 'line',
      data: {
        datasets: [
          {
            label: 'Area Agregasi Centroid', data: ws.map((w) => ({ x: w, y: 0 })),
            borderColor: palette.accent, backgroundColor: palette.accentFill, borderWidth: 2.5, fill: true, pointRadius: 0, tension: 0, order: 1
          },
          outSet('Tidak Nyaman', 'low', 2),
          outSet('Cukup Nyaman', 'mid', 3),
          outSet('Sangat Ideal', 'high', 4)
        ]
      },
      options: this.baseOptions(0, 100, 'Skor Kenyamanan Ruang Kerja (w)', palette, this.marker(palette, 72.77, 'Z* = 72,77', true))
    });
  }

  updateAll(evalResult) {
    if (!this.ready || !evalResult) return;
    const palette = getPalette();
    const { temp, noise, light } = evalResult.inputs;
    const pairs = [['temp', temp, 'x'], ['noise', noise, 'y'], ['light', light, 'z']];
    for (const [key, val, prefix] of pairs) {
      const chart = this.charts[key];
      if (!chart) continue;
      chart.options.plugins.verticalMarker = this.marker(palette, val, `${prefix} = ${String(val).replace('.', ',')}`);
      chart.update('none');
    }

    const out = this.charts.output;
    if (out) {
      const zStar = evalResult.centroid.zStar;
      out.data.datasets[0].data = generateRange(0, 100, 1).map((w) => ({ x: w, y: aggregatedMembershipAt(w, evalResult.aggregation).mu }));
      out.options.plugins.verticalMarker = this.marker(palette, zStar, `Z* = ${zStar.toFixed(2).replace('.', ',')}`, true);
      out.update('none');
    }
  }

  renderComparisonChart(rankedItems) {
    const ChartGlobal = window.Chart;
    const canvas = document.getElementById('compare-bar-chart');
    if (!ChartGlobal || !canvas) return false;
    ChartGlobal.register(verticalMarkerPlugin, barValueLabelPlugin);
    if (this.charts.compare) {
      this.charts.compare.destroy();
      delete this.charts.compare;
    }
    const palette = getPalette();
    const colorFor = (key) => (key === 'ideal' ? palette.high : key === 'cukup' ? palette.mid : palette.low);

    this.charts.compare = new ChartGlobal(canvas, {
      type: 'bar',
      data: {
        labels: rankedItems.map((item) => item.name),
        datasets: [{
          label: 'Skor Kenyamanan Z* (0-100)',
          data: rankedItems.map((item) => Number(item.calc.centroid.zStar.toFixed(2))),
          backgroundColor: rankedItems.map((item) => colorFor(item.calc.classification.key)),
          borderRadius: 6,
          barThickness: 32
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => `Skor Z*: ${Number(c.parsed.x).toFixed(2).replace('.', ',')} / 100` } },
          verticalMarker: false,
          barValueLabel: { enabled: true, color: palette.text, insideColor: palette.badgeFg }
        },
        scales: {
          x: {
            min: 0,
            max: 100,
            title: { display: true, text: 'Skor Kenyamanan Z* (0-100)', color: palette.muted, font: { size: 12, weight: '600' } },
            ticks: { stepSize: 20, color: palette.muted, font: { size: 11 } },
            grid: { color: palette.grid }
          },
          y: {
            ticks: { color: palette.text, font: { size: 12, weight: '600' } },
            grid: { display: false }
          }
        }
      }
    });
    return true;
  }

  refreshTheme(evalResult, rankedItems) {
    Object.values(this.charts).forEach((ch) => ch.destroy());
    this.charts = {};
    if (this.ready) {
      this.createLineCharts();
      if (evalResult) this.updateAll(evalResult);
    }
    if (rankedItems && rankedItems.length >= 2) this.renderComparisonChart(rankedItems);
  }
}

export function renderCharts(chartsManager, evalResult) {
  return chartsManager.updateAll(evalResult);
}
