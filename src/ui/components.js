export function escapeHTML(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

const paths = {
  atom: '<circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(35 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-35 12 12)"/>',
  flask: '<path d="M9 3h6M10 3v6l-5.5 9.2A1.8 1.8 0 0 0 6 21h12a1.8 1.8 0 0 0 1.5-2.8L14 9V3"/><path d="M7.2 16h9.6"/>',
  play: '<path d="m8 5 11 7-11 7Z"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H11v18H6.5A2.5 2.5 0 0 0 4 22Z"/><path d="M20 4.5A2.5 2.5 0 0 0 17.5 2H13v18h4.5A2.5 2.5 0 0 1 20 22Z"/>',
  notebook: '<path d="M5 3h14v18H5zM8 3v18M11 8h5M11 12h5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  route: '<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h8a4 4 0 0 1 4 4v8M5 7v10"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  home: '<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3Z"/>',
  energy: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12Z"/>',
  kinetics: '<path d="M4 20V4M4 20h16"/><path d="m7 16 4-6 3 3 5-8"/><path d="M16 5h3v3"/>',
  equilibrium: '<path d="M4 7h14m-4-4 4 4-4 4M20 17H6m4-4-4 4 4 4"/>',
};

export function icon(name, size = 20) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.atom}</svg>`;
}

export function renderControl(control, value) {
  const id = `control-${control.key}`;
  if (control.type === 'select') {
    return `<label class="control-field select-field" for="${id}">
      <span class="control-label">${escapeHTML(control.label)}</span>
      <span class="select-wrap"><select id="${id}" data-control="${control.key}">${control.options.map((option) =>
        `<option value="${escapeHTML(option.value)}" ${option.value === value ? 'selected' : ''}>${escapeHTML(option.label)}</option>`,
      ).join('')}</select>${icon('chevron', 16)}</span>
    </label>`;
  }
  if (control.type === 'toggle') {
    return `<div class="control-field toggle-field"><span class="control-label">${escapeHTML(control.label)}</span>
      <button class="toggle ${value ? 'is-on' : ''}" type="button" role="switch" aria-checked="${value}" data-toggle-control="${control.key}" aria-label="${escapeHTML(control.label)}"><span></span></button>
    </div>`;
  }
  return `<label class="control-field range-field" for="${id}">
    <span class="control-head"><span class="control-label">${escapeHTML(control.label)}</span><output id="output-${control.key}" for="${id}">${escapeHTML(value)} <small>${escapeHTML(control.unit)}</small></output></span>
    <input id="${id}" data-control="${control.key}" type="range" min="${control.min}" max="${control.max}" step="${control.step}" value="${value}" style="--range-progress:${((value - control.min) / (control.max - control.min)) * 100}%" />
    <span class="range-bounds"><span>${control.min}</span><span>${control.max} ${escapeHTML(control.unit)}</span></span>
  </label>`;
}

export function renderMetrics(metrics) {
  return metrics.map((metric) => `<div class="metric ${metric.tone ? `metric-${metric.tone}` : ''}">
    <span>${escapeHTML(metric.label)}</span><strong>${escapeHTML(metric.value)}</strong>
  </div>`).join('');
}

export function renderPrediction(lesson, state) {
  const answered = state.prediction !== null;
  return `<div class="prediction-head"><span class="eyebrow">先预测，再实验</span><span class="step-count">实验前</span></div>
    <h3>${escapeHTML(lesson.prediction.prompt)}</h3>
    <div class="prediction-options">${lesson.prediction.options.map((option, index) => {
      const selected = state.prediction === index;
      const correct = answered && index === lesson.prediction.answer;
      const wrong = answered && selected && !state.predictionCorrect;
      return `<button type="button" data-prediction="${index}" class="prediction-option ${selected ? 'selected' : ''} ${correct ? 'correct' : ''} ${wrong ? 'wrong' : ''}" ${answered ? 'disabled' : ''}>
        <span class="option-letter">${String.fromCharCode(65 + index)}</span><span>${escapeHTML(option)}</span>${correct ? icon('check', 17) : ''}
      </button>`;
    }).join('')}</div>
    ${answered ? `<div class="prediction-feedback ${state.predictionCorrect ? 'is-correct' : ''}" role="status">
      <strong>${state.predictionCorrect ? '预测正确' : '再看一下实验证据'}</strong><p>${escapeHTML(lesson.prediction.why)}</p>
    </div>` : '<p class="muted small">作答后开放实验记录；预测错误也可以继续探索。</p>'}`;
}

export function renderChart(curve) {
  if (!curve) return '';
  const compact = typeof window !== 'undefined' && window.innerWidth <= 680;
  const width = compact ? 360 : 720;
  const height = compact ? 320 : 340;
  const margin = compact
    ? { left: 54, right: 16, top: 26, bottom: 50 }
    : { left: 62, right: 28, top: 32, bottom: 52 };
  const allPoints = curve.series.flatMap((series) => series.points).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (!allPoints.length) return '';
  const xValues = allPoints.map((point) => point.x);
  const yValues = allPoints.map((point) => point.y);
  let xMin = Math.min(...xValues);
  let xMax = Math.max(...xValues);
  let yMin = Math.min(...yValues);
  let yMax = Math.max(...yValues);
  const nonNegativeData = yMin >= 0;
  if (xMax === xMin) { xMin -= 1; xMax += 1; }
  if (yMax === yMin) { yMin -= 1; yMax += 1; }
  const yPadding = (yMax - yMin) * 0.1;
  yMin = nonNegativeData ? Math.max(0, yMin - yPadding) : yMin - yPadding;
  yMax += yPadding;
  const sx = (x) => margin.left + ((x - xMin) / (xMax - xMin)) * (width - margin.left - margin.right);
  const sy = (y) => height - margin.bottom - ((y - yMin) / (yMax - yMin)) * (height - margin.top - margin.bottom);
  const ticks = (min, max, count = 5) => Array.from({ length: count }, (_, index) => min + ((max - min) * index) / (count - 1));
  const short = (number) => {
    if (Math.abs(number) < 0.001 && number !== 0) return number.toExponential(0);
    if (Math.abs(number) >= 1000) return number.toExponential(1);
    return Number(number.toFixed(2)).toString();
  };
  const grid = ticks(yMin, yMax).map((tick) => `<g><line x1="${margin.left}" x2="${width - margin.right}" y1="${sy(tick)}" y2="${sy(tick)}" class="chart-grid"/><text x="${margin.left - 10}" y="${sy(tick) + 4}" class="chart-tick" text-anchor="end">${short(tick)}</text></g>`).join('');
  const xTicks = ticks(xMin, xMax).map((tick) => `<text x="${sx(tick)}" y="${height - 19}" class="chart-tick" text-anchor="middle">${short(tick)}</text>`).join('');
  const lines = curve.series.map((series) => {
    const points = series.points.filter((point) => Number.isFinite(point.y));
    const d = points.map((point, index) => `${index ? 'L' : 'M'}${sx(point.x).toFixed(2)},${sy(point.y).toFixed(2)}`).join(' ');
    return `<path d="${d}" fill="none" stroke="${series.color}" stroke-width="2.4" vector-effect="non-scaling-stroke" class="chart-line"><title>${escapeHTML(series.name)}</title></path>`;
  }).join('');
  const markers = (curve.markers ?? []).filter((marker) => Number.isFinite(marker.y)).map((marker) => `<g class="chart-marker">
    ${marker.dashed ? `<line x1="${sx(marker.x)}" x2="${sx(marker.x)}" y1="${margin.top}" y2="${height - margin.bottom}" stroke="${'#91aaff'}" stroke-dasharray="4 5" opacity=".55"/>` : ''}
    <circle cx="${sx(marker.x)}" cy="${sy(marker.y)}" r="5" fill="#ffffff" stroke="#355f5a" stroke-width="2.4"><title>${escapeHTML(marker.label)}</title></circle>
  </g>`).join('');
  const legend = curve.series.map((series) => `<span><i style="background:${series.color}"></i>${escapeHTML(series.name)}</span>`).join('');
  return `<figure class="chart-card"><figcaption><strong>${escapeHTML(curve.title)}</strong><div class="chart-legend">${legend}</div></figcaption>
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHTML(curve.title)}">
      ${grid}${xTicks}<line x1="${margin.left}" x2="${margin.left}" y1="${margin.top}" y2="${height - margin.bottom}" class="chart-axis"/>
      <line x1="${margin.left}" x2="${width - margin.right}" y1="${height - margin.bottom}" y2="${height - margin.bottom}" class="chart-axis"/>
      ${lines}${markers}
      <text x="${width / 2}" y="${height - 2}" class="chart-label" text-anchor="middle">${escapeHTML(curve.xLabel)}</text>
      <text x="14" y="${height / 2}" class="chart-label" text-anchor="middle" transform="rotate(-90 14 ${height / 2})">${escapeHTML(curve.yLabel)}</text>
    </svg></figure>`;
}

export function modalShell(title, content, className = '') {
  return `<div class="modal-backdrop" data-modal-close="backdrop">
    <section class="modal ${className}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <header><div><span class="eyebrow">CHEMLAB</span><h2 id="modal-title">${escapeHTML(title)}</h2></div><button class="icon-button" data-modal-close="button" aria-label="关闭">${icon('close')}</button></header>
      <div class="modal-content">${content}</div>
    </section>
  </div>`;
}
