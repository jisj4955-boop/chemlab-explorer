import { escapeHTML, icon } from './components.js';
import {
  filmVisible,
  instrumentDefinition,
  MONOLAYER_INSTRUMENTS,
  MONOLAYER_REAGENTS,
  monolayerResults,
  sanitizeMono,
  TRAY_MIN_WATER_ML,
} from '../core/monolayerWorkbench.js';

const text = (value) => escapeHTML(value ?? '');
const format = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits) : '—';

function instrumentIcon(type) {
  const drawings = {
    tray: '<ellipse cx="12" cy="9" rx="9" ry="3.5"/><path d="M3 9v8a9 3.5 0 0 0 18 0V9"/><path d="M3 9v0M6.5 16c1.6.8 3.6 1.2 5.5 1.2s3.9-.4 5.5-1.2"/>',
    cylinder: '<path d="M9 2h6M10 2v17a2 2 0 0 0 4 0V2M10 7h3M10 11h3M10 15h3"/>',
    beaker: '<path d="M5 4h14M6 4v13a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V4M5 4 3 7M8 9h4M8 13h4"/>',
    waste: '<path d="M5 4h14M6 4v13a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V4M5 4 3 7M8 9h4M8 13h4"/>',
    dropper: '<path d="M10 2h4M12 2v2M9 4h6l-1 5h-4ZM11 9v8a1 1 0 0 0 2 0V9"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings[type]}</svg>`;
}

function reagentIcon(reagent) {
  const color = MONOLAYER_REAGENTS[reagent].color;
  return `<svg viewBox="0 0 38 48" aria-hidden="true"><path d="M13 3h12v8l5 6v27H8V17l5-6Z" fill="rgba(255,255,255,.82)" stroke="#72928d" stroke-width="1.5"/><path d="M10 26h18v16H10Z" fill="${color}" opacity=".75"/><path d="M12 2h14v7H12Z" fill="#52736e"/><path d="M12 20h14" stroke="#72928d"/></svg>`;
}

function liquidColor(reagentKey) {
  if (reagentKey && MONOLAYER_REAGENTS[reagentKey]) return MONOLAYER_REAGENTS[reagentKey].color;
  return '#a8d4e4';
}

function trayGraphic(object, state) {
  const waterRatio = Math.min(1, object.contents.ml / object.capacity);
  const coverage = state.coverage;
  const visible = filmVisible(state);
  const filmR = visible ? 74 * Math.sqrt(Math.min(1, coverage)) : 0;
  const enoughWater = object.contents.ml >= TRAY_MIN_WATER_ML;
  const surfaceY = 86 - waterRatio * 26;
  return `<svg viewBox="0 0 220 130" role="img" aria-label="圆形水槽，水量 ${Math.round(object.contents.ml)} 毫升，膜覆盖 ${Math.round(coverage * 100)}%">
    ${waterRatio > 0 ? `<path d="M16 ${surfaceY}V86a94 25 0 0 0 188 0V${surfaceY}Z" fill="${enoughWater ? '#a8d4e4' : '#d8c9a8'}" opacity=".72"/>` : ''}
    ${waterRatio > 0 ? `<ellipse cx="110" cy="${surfaceY}" rx="94" ry="25" fill="${enoughWater ? '#bfe0ec' : '#e2d6b6'}" opacity=".9"/>` : ''}
    ${visible && coverage > 0 ? `<ellipse cx="110" cy="${surfaceY}" rx="${filmR}" ry="${filmR * 0.266}" fill="url(#mono-film-${object.id})" stroke="#9db8a0" stroke-width="1"/>` : ''}
    <defs><radialGradient id="mono-film-${object.id}"><stop offset="0" stop-color="#e8f0d8" stop-opacity=".9"/><stop offset=".75" stop-color="#cfe0b8" stop-opacity=".8"/><stop offset="1" stop-color="#b7cfa0" stop-opacity=".95"/></radialGradient></defs>
    ${visible && state.powderDoses >= 1 ? `<ellipse cx="110" cy="${surfaceY}" rx="${Math.max(filmR + 5, 12)}" ry="${Math.max(filmR * 0.266 + 3, 6)}" fill="none" stroke="#ece7db" stroke-width="${state.powderBlock ? 4 : 2}" stroke-dasharray="3 3" opacity=".9"/>` : ''}
    ${state.overshootDrops > 0 ? Array.from({ length: Math.min(state.overshootDrops, 5) }, (_, index) => `<ellipse cx="${70 + index * 22}" cy="${surfaceY + (index % 2) * 6 - 3}" rx="5" ry="2.4" fill="#e4e9c8" stroke="#b8c49a"/>`).join('') : ''}
    <path d="M16 52v34a94 25 0 0 0 188 0V52" fill="none" stroke="#668e89" stroke-width="2.4"/>
    <ellipse cx="110" cy="52" rx="94" ry="25" fill="none" stroke="#668e89" stroke-width="2.4"/>
    <text x="26" y="124" font-size="10" fill="#526d68">水 ${Math.round(object.contents.ml)} mL${state.diameterCm ? ` · 内径 ${state.diameterCm.toFixed(1)} cm` : ''}</text>
    ${visible ? `<text x="128" y="124" font-size="10" fill="#526d68">膜 ${(coverage * 100).toFixed(0)}%${state.overshootDrops > 0 ? ` · 多滴 ${state.overshootDrops}` : ''}</text>` : ''}
  </svg>`;
}

function cylinderGraphic(object, state) {
  const ratio = Math.min(1, object.contents.ml / object.capacity);
  const liquidY = 158 - ratio * 140;
  return `<svg viewBox="0 0 90 200" role="img" aria-label="量筒，装有 ${format(object.contents.ml)} 毫升液体">
    <path d="M30 8h30M34 8v150a11 11 0 0 0 22 0V8" fill="rgba(255,255,255,.62)" stroke="#668e89" stroke-width="2"/>
    <path d="M24 166h42" stroke="#668e89" stroke-width="2.4" stroke-linecap="round"/>
    <circle class="pour-spout" data-vbw="90" data-vbh="200" cx="45" cy="9" r="2" fill="transparent"/>
    ${object.contents.ml > 0 ? `<path d="M36 ${liquidY}h18v${158 - liquidY}a9 9 0 0 1-18 0Z" fill="#dce8c6" opacity=".9"/>` : ''}
    ${Array.from({ length: 11 }, (_, index) => `<path d="M52 ${158 - index * 14}h${index % 5 === 0 ? 12 : 7}" stroke="#65827d" stroke-width="1.2"/><text x="66" y="${161 - index * 14}" font-size="7.5" fill="#617873">${index}</text>`).join('')}
    <text x="12" y="186" font-size="9" fill="#526d68">${format(object.contents.ml, 2)} mL · ${state.calibDrops} 滴</text>
  </svg>`;
}

/** 按真实容量生成刻度：刻度数字永远等于这件仪器的容量，不会出现"1000 mL 的缸却标到 150"。 */
function capacityTicks(capacity, { x = 24, top = 20, bottom = 116, tickLength = 10, labelX = 37, digits = 0 } = {}) {
  const steps = 5;
  const step = capacity / steps;
  const span = bottom - top;
  return Array.from({ length: steps }, (_, index) => {
    const value = step * (index + 1);
    const y = bottom - (span / steps) * (index + 1);
    return `<path d="M${x} ${y}h${tickLength}" stroke="#65827d" stroke-width="1.3"/><text x="${labelX}" y="${y + 3}" font-size="8" fill="#617873">${value.toFixed(digits)}</text>`;
  }).join('');
}

function beakerGraphic(object) {
  const ratio = Math.min(1, object.contents.ml / object.capacity);
  const liquidY = 118 - ratio * 86;
  const color = liquidColor(object.contents.reagent);
  return `<svg viewBox="0 0 110 140" role="img" aria-label="烧杯，容量 ${object.capacity} 毫升，装有 ${format(object.contents.ml, 1)} 毫升液体">
    <path d="M18 12h74M22 12v104a14 14 0 0 0 14 14h38a14 14 0 0 0 14-14V12M18 12 8 26" fill="rgba(255,255,255,.6)" stroke="#668e89" stroke-width="2.2" stroke-linecap="round"/>
    <circle class="pour-spout pour-spout-right" data-vbw="110" data-vbh="140" cx="90" cy="14" r="2" fill="transparent"/>
    <circle class="pour-spout pour-spout-left" data-vbw="110" data-vbh="140" cx="20" cy="14" r="2" fill="transparent"/>
    ${object.contents.ml > 0 ? `<path d="M24 ${liquidY}h62v${116 - liquidY}a12 12 0 0 1-12 12H36a12 12 0 0 1-12-12Z" fill="${color}" opacity=".8"/>` : ''}
    ${capacityTicks(object.capacity)}
    <text x="16" y="138" font-size="9.5" fill="#526d68">${format(object.contents.ml, 1)} mL</text>
  </svg>`;
}

/** 废液缸是宽口矮缸，不能复用烧杯的画法：单独的器形 + 按真实容量（1000 mL）标刻度。 */
function wasteGraphic(object) {
  const ratio = Math.min(1, object.contents.ml / Math.max(1, object.capacity));
  const liquidY = 124 - ratio * 74;
  const color = object.contents.reagent ? liquidColor(object.contents.reagent) : '#b9c9ab';
  return `<svg viewBox="0 0 150 150" role="img" aria-label="废液缸，容量 ${object.capacity} 毫升，已有 ${format(object.contents.ml, 0)} 毫升废液">
    <path d="M16 30h118l-9 94a12 12 0 0 1-12 11H37a12 12 0 0 1-12-11Z" fill="rgba(226,236,231,.72)" stroke="#668e89" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M14 26h122a4 4 0 0 1 0 8H14a4 4 0 0 1 0-8Z" fill="#d7e4df" stroke="#668e89" stroke-width="2"/>
    <path d="M22 34h106" stroke="#9fb8b2" stroke-width="1.4" stroke-dasharray="4 4"/>
    ${object.contents.ml > 0 ? `<path d="M25 ${liquidY}h100l-6 ${138 - liquidY}H31Z" fill="${color}" opacity=".78"/>` : ''}
    ${capacityTicks(object.capacity, { x: 30, top: 44, bottom: 122, tickLength: 11, labelX: 45 })}
    <text x="75" y="146" text-anchor="middle" font-size="9.5" fill="#526d68">${format(object.contents.ml, 0)} / ${object.capacity} mL</text>
  </svg>`;
}

function bottleGraphic(object) {
  const ratio = Math.min(1, object.contents.ml / object.capacity);
  const liquidY = 150 - ratio * 96;
  const color = liquidColor(object.reagent);
  const short = MONOLAYER_REAGENTS[object.reagent]?.short ?? '试剂';
  return `<svg viewBox="0 0 90 170" role="img" aria-label="${text(short)}试剂瓶，剩 ${format(object.contents.ml, 0)} 毫升">
    <path d="M33 4h24v22l9 14v118a10 10 0 0 1-10 10H34a10 10 0 0 1-10-10V40l9-14Z" fill="rgba(255,255,255,.78)" stroke="#72928d" stroke-width="2"/>
    ${object.contents.ml > 0 ? `<path d="M26 ${liquidY}h38v${146 - liquidY}a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8Z" fill="${color}" opacity=".82"/>` : ''}
    <rect x="31" y="2" width="28" height="14" rx="3" fill="#52736e"/>
    <circle class="pour-spout" data-vbw="90" data-vbh="170" cx="45" cy="9" r="2" fill="transparent"/>
    <rect x="30" y="72" width="30" height="40" rx="4" fill="#f7f4ea" stroke="#b8c4b0"/>
    <text x="45" y="88" font-size="9" text-anchor="middle" fill="#4a605b">${text(short)}</text>
    <text x="45" y="102" font-size="8" text-anchor="middle" fill="#7d8f86">${format(object.contents.ml, 0)} mL</text>
  </svg>`;
}

function dropperGraphic(object) {
  const filled = object.contents.ml > 0;
  const ratio = Math.min(1, object.contents.ml / object.capacity);
  const liquidTop = 62 - ratio * 34;
  const color = liquidColor(object.contents.reagent);
  return `<svg viewBox="0 0 60 130" role="img" aria-label="胶头滴管，${filled ? `装有 ${format(object.contents.ml)} 毫升` : '空'}">
    <path d="M24 6h12a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5V11a5 5 0 0 1 5-5Z" fill="#8a9994" opacity=".8"/>
    <path d="M26 26h8v60l-4 34-4-34Z" fill="rgba(255,255,255,.7)" stroke="#668e89" stroke-width="1.8"/>
    <circle class="pour-spout" data-vbw="60" data-vbh="130" cx="30" cy="119" r="2" fill="transparent"/>
    ${filled ? `<path d="M27 ${liquidTop}h6L30 116Z" fill="${color}" opacity=".9"/>` : ''}
    <text x="14" y="126" font-size="9" fill="#526d68">${format(object.contents.ml, 2)} mL</text>
  </svg>`;
}

function objectGraphic(object, state) {
  if (object.type === 'tray') return trayGraphic(object, state);
  if (object.type === 'cylinder') return cylinderGraphic(object, state);
  if (object.type === 'waste') return wasteGraphic(object);
  if (object.type === 'beaker') return beakerGraphic(object);
  if (object.type === 'bottle') return bottleGraphic(object);
  return dropperGraphic(object);
}

function renderBenchObject(object, state, selected) {
  const definition = instrumentDefinition(object);
  return `<div class="titration-object object-${object.type} ${selected ? 'is-selected' : ''}" style="left:${object.x}%;top:${object.y}%" tabindex="0" role="button" aria-label="选中并拖动${text(definition.name)}" data-titration-object="${text(object.id)}">
    <span class="object-selection-label">${text(definition.short)}</span>
    ${objectGraphic(object, state)}
  </div>`;
}

/** 台面内容单独导出：长按滴加时只重绘台面，不打断侧边栏里按住的按钮。 */
export function renderMonoBenchObjects(state) {
  return state.objects.length
    ? state.objects.map((object) => renderBenchObject(object, state, object.id === state.selectedId)).join('')
    : `<div class="empty-bench"><span>${instrumentIcon('tray')}</span><h3>实验台还是空的</h3><p>从左侧仪器架把水槽、量筒、烧杯、滴管拖到台面（点一下也会放上），试剂整瓶搬出来。先校准滴管，再往水面逐滴铺膜。</p></div>`;
}

export function renderMonoStatusValues(state) {
  const tray = state.objects.find((item) => item.type === 'tray');
  const results = monolayerResults(state);
  const coverageText = filmVisible(state) ? `${(state.coverage * 100).toFixed(0)}%` : '看不见膜边界';
  return `<span>每滴体积<strong data-live-dropvolume>${state.calibrated ? `${(state.dropVolume * 1000).toFixed(1)} μL` : '未校准'}</strong></span><span>水槽直径<strong data-live-diameter>${state.diameterCm ? `${state.diameterCm.toFixed(1)} cm` : '未量'}</strong></span><span>累计滴数<strong data-live-drops>${state.totalDrops}${state.overshootDrops ? `（多滴 ${state.overshootDrops}）` : ''}</strong></span><span>膜覆盖<strong data-live-coverage>${tray ? coverageText : '—'}</strong></span><span>按你的数据 Nₐ<strong data-live-na>${results.avogadro ? `${(results.avogadro / 1e23).toFixed(2)}×10²³` : '—'}</strong></span>`;
}

function pairName(state, key) {
  if (!key) return '—';
  if (MONOLAYER_REAGENTS[key]) return MONOLAYER_REAGENTS[key].short;
  const object = state.objects.find((item) => item.id === key);
  return object ? instrumentDefinition(object).short : '—';
}

export function renderMonoPourControl(state) {
  const pair = state.pair;
  if (!pair || !pair.target) {
    return `<section class="titration-control">
      <h3>倾倒控制</h3>
      <p class="selected-tip">${pair ? `手里拿着${text(pairName(state, pair.source))}：点一下台面上的目标容器完成配对，再点它一次就放下。` : '把试剂瓶拖到台面上（或轻点试剂架），整瓶搬出来；再点瓶子、点目标容器配好倾倒对。瓶里的液体会越倒越少。滴管里的溶液只能一滴滴数着加。'}</p>
      ${pair ? `<div class="pour-actions"><button data-titration-command="ml-pair" data-pair-clear="1">放下／取消</button></div>` : ''}
    </section>`;
  }
  const source = state.objects.find((item) => item.id === pair.source);
  const target = state.objects.find((item) => item.id === pair.target);
  const drops = source?.type === 'dropper';
  const sourceRemain = source ? `${instrumentDefinition(source).short}剩 ${source.contents.ml.toFixed(0)} mL · ` : '';
  return `<section class="titration-control">
    <h3>倾倒控制</h3>
    <p class="pour-pair">${text(pairName(state, pair.source))} → ${text(pairName(state, pair.target))}<span data-live-pair>${text(target ? (drops ? `${target.contents.ml.toFixed(2)} mL · ${state.calibDrops + (target.type === 'tray' ? state.totalDrops : 0)} 滴` : `${sourceRemain}${Math.round(target.contents.ml)} / ${target.capacity} mL`) : '')}</span></p>
    <button class="stopcock-hold" data-titration-pour="1" title="${drops ? '按住逐滴滴加，滴数实时累计；松开才计入记录' : '按住连续倾倒，源瓶会跟着变少；松开才计入记录'}">
      <span class="stopcock-hold-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z"/></svg></span>
      <strong>${drops ? '按住逐滴滴加' : '按住倾倒'}</strong>
      <small>${drops ? '一滴约 20 μL，滴数自动累计' : '源容器会倾斜，瓶里的液体跟着变少'}</small>
    </button>
    <div class="pour-actions">
      ${drops ? '<button data-titration-command="ml-drops" data-count="1">只滴 1 滴</button>' : ''}
      <button data-titration-command="ml-pair" data-pair-clear="1">放下／取消</button>
    </div>
  </section>`;
}

function renderSelectedControls(state) {
  const selected = state.objects.find((item) => item.id === state.selectedId);
  if (!selected) return `<div class="selected-empty">${icon('flask', 28)}<h3>先选择一件仪器</h3><p>从左侧仪器架把仪器拖到台面，试剂瓶也从试剂架整瓶搬出来。点选后这里会显示它能执行的操作：量直径、撒粉、校准、记录。</p></div>`;
  const definition = instrumentDefinition(selected);
  const controls = [];
  if (selected.type === 'tray') {
    const enough = selected.contents.ml >= TRAY_MIN_WATER_ML;
    controls.push(`<p class="selected-tip">水量 ${Math.round(selected.contents.ml)} mL${enough ? '，够铺膜。' : `，还没到铺膜所需的约 ${TRAY_MIN_WATER_ML} mL。`}把滑石粉盒拖到水面薄撒；粉撒多了会挡住铺展。${state.totalDrops ? `已滴 ${state.totalDrops} 滴，覆盖 ${filmVisible(state) ? `${(state.coverage * 100).toFixed(0)}%` : '未知（没撒粉）'}。` : ''}</p><div class="mono-reading"><span>直尺沿内径：0 到 20.0 cm</span><label>你读到的内径 / cm<input data-mono-reading="diameter" type="number" min="10" max="30" step="0.1" value="${state.diameterCm ?? ''}" /></label><button data-object-id="${selected.id}" data-titration-command="ml-measure-diameter" data-reading-field="diameter">记录内径读数</button></div><div class="selected-action-grid"><button data-object-id="${selected.id}" data-titration-command="ml-record" ${state.recorded ? 'disabled' : ''}>${state.recorded ? '本槽已记录' : '记录铺膜数据'}</button></div><p class="selected-tip">平行组不用一键清空：点水槽，再点废液缸配对，按住倾倒直到水槽倒空，再重新加水、撒粉。膜铺满（覆盖 100%）才能记录；记录过的这一槽要先倒空才能接新一组。</p>`);
  } else if (selected.type === 'cylinder') {
    controls.push(`<p class="selected-tip">量筒接滴管滴下的溶液做校准：累计 ${state.calibDrops} 滴。${state.calibrated ? `你已记录 ${state.calibrationVolume?.toFixed(2)} mL，每滴 ${(state.dropVolume * 1000).toFixed(1)} μL。` : '滴到约 1 mL 后，平视弯月面自己读体积。'}</p><div class="mono-reading"><label>你读到的总体积 / mL<input data-mono-reading="calibration" type="number" min="0.1" max="10" step="0.01" value="${state.calibrationVolume ?? ''}" /></label><button data-object-id="${selected.id}" data-titration-command="ml-calibrate" data-reading-field="calibration">记录体积并计算每滴体积</button></div>`);
  } else if (selected.type === 'beaker') {
    controls.push(`<p class="selected-tip">烧杯是中转站：先从试剂瓶倒进烧杯，再从烧杯向量筒或水槽倒，倒出多少烧杯里就少多少。当前 ${selected.contents.ml.toFixed(1)} / ${selected.capacity} mL${selected.contents.reagent ? `（${MONOLAYER_REAGENTS[selected.contents.reagent]?.short ?? '液体'}）` : ''}。</p>`);
  } else if (selected.type === 'bottle') {
    controls.push(`<p class="selected-tip">整瓶${text(definition.name)}：剩 ${selected.contents.ml.toFixed(0)} / ${selected.capacity} mL。点它再点烧杯或滴管完成配对，按住倾倒——瓶里的液体会真的变少，倒空就倒不出来了。</p>`);
  } else if (selected.type === 'waste') {
    const liquid = selected.contents.ml;
    controls.push(`<p class="selected-tip">废液缸当前 ${liquid.toFixed(1)} / ${selected.capacity} mL。两槽实验废水约 800 mL，装满前请先倒空回收，别把废液倒在地上了。把旧水槽里的水亲手倒进来，才能开始下一次平行铺膜。</p><div class="selected-action-grid"><button data-object-id="${selected.id}" data-titration-command="ml-empty" ${liquid < 0.01 ? 'disabled' : ''}>${liquid < 0.01 ? '废液缸是空的' : '倒空废液缸（回收）'}</button></div>`);
  } else {
    controls.push(`<p class="selected-tip">滴管当前 ${selected.contents.ml.toFixed(2)} / ${selected.capacity} mL${selected.contents.reagent ? `（${MONOLAYER_REAGENTS[selected.contents.reagent]?.short ?? '液体'}）` : ''}。先和硬脂酸溶液瓶（或盛着溶液的烧杯）配对按住吸液；再分别配对到量筒（校准滴体积）和水槽（铺膜）。滴加只能走"逐滴滴加"，不能整管倒，装水也滴不出膜。</p>`);
  }
  controls.push(`<button class="return-instrument" data-object-id="${selected.id}" data-titration-command="ml-remove">${icon('reset', 14)}收回这件仪器</button>`);
  return `<div class="selected-heading"><span>当前选中</span><strong>${text(definition.name)}</strong></div>${controls.join('')}`;
}

export function renderMonolayerWorkbench(mono) {
  const state = sanitizeMono(mono);
  const results = monolayerResults(state);
  return `<section class="titration-simulator" aria-label="可自由操作的单分子膜实验台">
    <div class="simulator-heading"><div><span class="live-dot"></span><strong>单分子膜实验台</strong></div><span>校准滴管 · 量水槽 · 逐滴铺膜数滴数</span></div>
    <div class="titration-statusbar" data-titration-statusbar>${renderMonoStatusValues(state)}</div>
    <div class="titration-playground">
      <aside class="titration-shelf" aria-label="仪器与试剂侧边栏">
        <section><h3>仪器架</h3><p>拖到台面，或轻点添加</p><div class="shelf-tools">${Object.entries(MONOLAYER_INSTRUMENTS).map(([type, definition]) => `<button data-titration-tool="${type}"><span>${instrumentIcon(type)}</span><strong>${text(definition.short)}</strong><small>${text(definition.name)}</small></button>`).join('')}</div></section>
        <section><h3>试剂架</h3><p>整瓶搬上台面再用</p><div class="shelf-reagents">${Object.entries(MONOLAYER_REAGENTS).map(([id, reagent]) => `<button data-titration-reagent="${id}">${reagentIcon(id)}<span><strong>${text(reagent.short)}</strong><small>${id === 'stearic' ? '整瓶搬上台，配到滴管吸液' : id === 'water' ? '整瓶搬上台，倒进水槽' : '点选水槽后撒粉'}</small></span></button>`).join('')}</div></section>
      </aside>
      <div class="titration-bench mono-bench" data-titration-dropzone>
        <div class="bench-wall"><span>CHEMLAB · MONOLAYER BENCH</span><i></i></div>
        ${renderMonoBenchObjects(state)}
        <div class="bench-surface"></div>
      </div>
      <aside class="selected-instrument-panel" aria-label="倾倒控制、选中仪器与实时计算">
        ${renderMonoPourControl(state)}
        <section class="titration-control">
          <h3>实时计算</h3>
          <div class="control-readout">
            <span>水面面积 A<strong>${results.area ? `${results.area.toFixed(1)} cm²` : '未量直径'}</strong></span>
            <span>膜厚 d<strong>${results.thicknessNm ? `${results.thicknessNm.toFixed(3)} nm` : '—'}</strong></span>
          </div>
          <div class="equation-card">
            <h4>怎样从滴数得到 Nₐ</h4>
            <p class="equation-main">V(酸) = 滴数 × V(滴) × c ÷ ρ　d = V(酸) ÷ A</p>
            <p class="equation-ionic">Nₐ = M ÷ (ρ × S × d)，S ≈ 0.22 nm²</p>
            <p class="equation-progress">${results.avogadro
              ? `按你当前的数据：Nₐ ≈ ${(results.avogadro / 1e23).toFixed(3)}×10²³ mol⁻¹（教科书值 6.022×10²³）。`
              : '完成校准、量直径并铺膜后，这里会实时给出你测的 Nₐ。'}</p>
          </div>
        </section>
        ${renderSelectedControls(state)}
        <div class="bench-gesture-note"><strong>实验怎么做</strong><p>①把蒸馏水瓶整瓶搬上台，先倒进烧杯再倒进水槽（约 250 mL 以上），轻撒一层滑石粉；②把硬脂酸溶液瓶搬上台，配到滴管按住吸液，先向量筒数着滴约 1 mL 校准每滴体积；③量水槽内径；④往水面逐滴滴加，膜一铺满立刻停手并记录总滴数。倒出去的液体从源容器里扣，倒空就没了；多滴的会缩成油珠浮在膜上，系统不会拦你，但报告里要自己分析后果。</p></div>
      </aside>
    </div>
    <div class="titration-mobile-hint">手机端可轻点仪器架添加器材；轻点试剂瓶拿起，再轻点目标容器完成配对。</div>
  </section>`;
}
