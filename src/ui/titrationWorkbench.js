import { escapeHTML, icon } from './components.js';
import {
  flaskAppearance,
  flaskPH,
  sanitizeTitration,
  TITRATION_INSTRUMENTS,
  TITRATION_REAGENTS,
} from '../core/titrationWorkbench.js';

const text = (value) => escapeHTML(value ?? '');
const format = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const definitionOf = (object) => object?.type === 'bottle'
  ? { ...TITRATION_INSTRUMENTS.bottle, name: TITRATION_REAGENTS[object.reagent]?.name ?? '试剂瓶', short: `${TITRATION_REAGENTS[object.reagent]?.short ?? '试剂'}瓶` }
  : TITRATION_INSTRUMENTS[object?.type];

function instrumentIcon(type) {
  const drawings = {
    buret: '<path d="M12 2v16M8 4h8M8 8h4M8 12h4M8 16h4M10 18h4l-2 4Z"/>',
    pipette: '<path d="m15 2-6 17-2 3-2-2 2-3L13 2ZM8 12l3 1"/>',
    cylinder: '<path d="M9 2h6M10 2v17a2 2 0 0 0 4 0V2M10 7h3M10 11h3M10 15h3"/>',
    flask: '<path d="M9 2h6M10 2v7l-6 10c-.6 1.2.2 3 1.7 3h12.6c1.5 0 2.3-1.8 1.7-3L14 9V2M7 16h10"/>',
    beaker: '<path d="M5 3h14l-2 18H7ZM7 14h10M9 7h3M8 10h3"/>',
    dropper: '<path d="M10 2h4M12 2v2M9 4h6l-1 5h-4ZM11 9v8a1 1 0 0 0 2 0V9"/>',
    bottle: '<path d="M9 2h6v5l3 4v11H6V11l3-4ZM9 5h6M7 14h10"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings[type]}</svg>`;
}

function reagentIcon(reagent) {
  const color = TITRATION_REAGENTS[reagent].color;
  return `<svg viewBox="0 0 38 48" aria-hidden="true"><path d="M13 3h12v8l5 6v27H8V17l5-6Z" fill="rgba(255,255,255,.82)" stroke="#72928d" stroke-width="1.5"/><path d="M10 26h18v16H10Z" fill="${color}" opacity=".75"/><path d="M12 2h14v7H12Z" fill="#52736e"/><path d="M12 20h14" stroke="#72928d"/></svg>`;
}

function buretGraphic(object) {
  const ratio = Math.max(0, Math.min(1, object.contents.ml / object.capacity));
  const liquidHeight = 166 * ratio;
  const liquidY = 43 + (166 - liquidHeight);
  const reading = Math.max(0, object.capacity - object.contents.ml);
  return `<svg viewBox="0 0 150 290" role="img" aria-label="滴定管，当前读数 ${format(reading)} 毫升">
    <path d="M36 12v254M10 270h58M36 42h46" fill="none" stroke="#637a76" stroke-width="5" stroke-linecap="round"/>
    <path d="M80 24h26v194H80Z" fill="rgba(255,255,255,.66)" stroke="#668e89" stroke-width="2"/>
    <rect x="83" y="${liquidY}" width="20" height="${liquidHeight}" fill="#75bdb6" opacity=".72"/>
    ${Array.from({ length: 11 }, (_, index) => `<path d="M94 ${43 + index * 16}h${index % 5 === 0 ? 16 : 9}" stroke="#65827d" stroke-width="1.3"/><text x="114" y="${47 + index * 16}" font-size="8" fill="#617873">${index * 5}</text>`).join('')}
    <path d="M85 218v16h16v-16M93 234v19" fill="none" stroke="#668e89" stroke-width="3"/>
    <path d="M73 225h40" stroke="#486d68" stroke-width="6" stroke-linecap="round"/>
    ${object.bubble ? '<circle cx="93" cy="244" r="4" fill="#fff" stroke="#6b918b"/><text x="105" y="248" font-size="9" fill="#b76e57">气泡</text>' : ''}
    <text x="68" y="282" font-size="11" fill="#526d68">读数 ${format(reading)} mL</text>
  </svg>`;
}

function flaskGraphic(object) {
  const appearance = flaskAppearance(object);
  const ratio = Math.min(1, object.contents.ml / 100);
  const liquidY = 119 - ratio * 55;
  const id = `flask-${object.id}`;
  return `<svg viewBox="0 0 170 160" role="img" aria-label="锥形瓶，${text(appearance.label)}">
    <defs><clipPath id="${id}"><path d="M66 15h38v45l34 66c6 13-3 25-17 25H49c-14 0-23-12-17-25l34-66Z"/></clipPath></defs>
    <path d="M66 15h38v45l34 66c6 13-3 25-17 25H49c-14 0-23-12-17-25l34-66Z" fill="rgba(255,255,255,.6)" stroke="#668e89" stroke-width="2.3"/>
    ${object.contents.ml > 0 ? `<rect x="25" y="${liquidY}" width="120" height="${150 - liquidY}" fill="${appearance.color}" opacity=".82" clip-path="url(#${id})"/>` : ''}
    <path d="M62 15h46M54 101h62" stroke="#668e89" stroke-width="2" stroke-linecap="round"/>
    <text x="42" y="149" font-size="10" fill="#526d68">${format(object.contents.ml, 2)} mL</text>
  </svg>`;
}

function pipetteGraphic(object) {
  const ratio = Math.min(1, object.contents.ml / 30);
  const topY = 150 - ratio * 89;
  return `<svg viewBox="0 0 100 210" role="img" aria-label="移液管，装有 ${format(object.contents.ml)} 毫升液体">
    <path d="M49 8h12l-4 145-6 35-7-35Z" fill="rgba(255,255,255,.65)" stroke="#668e89" stroke-width="2"/>
    <circle class="pour-spout" data-vbw="100" data-vbh="210" cx="50" cy="186" r="2" fill="transparent"/>
    ${object.contents.ml > 0.01 ? `<path d="M48 ${topY}h9l-3 ${150 - topY}h-5Z" fill="#a9d5ce" opacity=".8"/>` : ''}
    <path d="M43 78h17M43 36h12M42 48h12" stroke="#668e89" stroke-width="1.4"/>
    <text x="62" y="81" font-size="9" fill="#b76e57">25.00${object.adjusted ? ' ✓' : ''}</text>
    <text x="26" y="204" font-size="10" fill="#526d68">25.00 mL</text>
  </svg>`;
}

function cylinderGraphic(object) {
  const ratio = Math.min(1, object.contents.ml / object.capacity);
  const liquidY = 168 - ratio * 150;
  const acid = object.contents.ml > 0 && object.contents.acidMmol > 0;
  const base = object.contents.baseMmol > 0;
  const color = acid ? '#b9dcd4' : base ? '#76bdb7' : object.contents.ml > 0 ? '#a8d4e4' : '#a8d4e4';
  return `<svg viewBox="0 0 90 200" role="img" aria-label="量筒，装有 ${format(object.contents.ml, 1)} 毫升液体">
    <path d="M30 8h30M34 8v160a11 11 0 0 0 22 0V8" fill="rgba(255,255,255,.62)" stroke="#668e89" stroke-width="2"/>
    <path d="M24 176h42" stroke="#668e89" stroke-width="2.4" stroke-linecap="round"/>
    <circle class="pour-spout" data-vbw="90" data-vbh="200" cx="45" cy="9" r="2" fill="transparent"/>
    ${object.contents.ml > 0 ? `<path d="M36 ${liquidY}h18v${168 - liquidY}a9 9 0 0 1-18 0Z" fill="${color}" opacity=".8"/>` : ''}
    ${Array.from({ length: 11 }, (_, index) => `<path d="M52 ${168 - index * 15}h${index % 5 === 0 ? 12 : 7}" stroke="#65827d" stroke-width="1.2"/><text x="66" y="${171 - index * 15}" font-size="7.5" fill="#617873">${index * 5}</text>`).join('')}
    <text x="18" y="194" font-size="9.5" fill="#526d68">${format(object.contents.ml, 1)} mL</text>
  </svg>`;
}

function dropperGraphic(object) {
  const filled = object.contents.ml > 0;
  return `<svg viewBox="0 0 60 130" role="img" aria-label="胶头滴管，${filled ? '已吸液' : '空'}">
    <path d="M24 6h12a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5V11a5 5 0 0 1 5-5Z" fill="#8a9994" opacity=".8"/>
    <path d="M26 26h8v60l-4 34-4-34Z" fill="rgba(255,255,255,.7)" stroke="#668e89" stroke-width="1.8"/>
    <circle class="pour-spout" data-vbw="60" data-vbh="130" cx="30" cy="119" r="2" fill="transparent"/>
    ${filled ? '<path d="M27 60h6l-3 56Z" fill="#b9dcd4" opacity=".9"/>' : ''}
    <text x="14" y="126" font-size="9" fill="#526d68">${format(object.contents.ml, 2)} mL</text>
  </svg>`;
}

function beakerGraphic(object) {
  const ratio = Math.min(1, object.contents.ml / object.capacity);
  const y = 128 - ratio * 80;
  return `<svg viewBox="0 0 150 150" role="img" aria-label="烧杯，装有 ${format(object.contents.ml)} 毫升液体">
    <path d="M28 20h100l-11 112H39Z" fill="rgba(255,255,255,.62)" stroke="#668e89" stroke-width="2.2"/>
    <circle class="pour-spout pour-spout-right" data-vbw="150" data-vbh="150" cx="126" cy="22" r="2" fill="transparent"/>
    <circle class="pour-spout pour-spout-left" data-vbw="150" data-vbh="150" cx="29" cy="22" r="2" fill="transparent"/>
    ${object.contents.ml > 0 ? `<path d="M37 ${y}h82l-6 ${132 - y}H43Z" fill="#afd8df" opacity=".75"/>` : ''}
    <path d="M27 20h101M46 52h17M43 75h18M41 99h17" stroke="#668e89" stroke-width="1.5"/>
  </svg>`;
}

function bottleGraphic(object) {
  const ratio = Math.min(1, object.contents.ml / object.capacity);
  const liquidY = 150 - ratio * 96;
  const color = TITRATION_REAGENTS[object.reagent]?.color ?? '#a8d4e4';
  return `<svg viewBox="0 0 90 170" role="img" aria-label="${text(definitionOf(object).name)}，剩 ${format(object.contents.ml, 0)} 毫升">
    <path d="M33 4h24v22l9 14v118a10 10 0 0 1-10 10H34a10 10 0 0 1-10-10V40l9-14Z" fill="rgba(255,255,255,.78)" stroke="#72928d" stroke-width="2"/>
    ${object.contents.ml > 0 ? `<path d="M26 ${liquidY}h38v${146 - liquidY}a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8Z" fill="${color}" opacity=".82"/>` : ''}
    <rect x="31" y="2" width="28" height="14" rx="3" fill="#52736e"/>
    <circle class="pour-spout" data-vbw="90" data-vbh="170" cx="45" cy="9" r="2" fill="transparent"/>
    <rect x="30" y="72" width="30" height="40" rx="4" fill="#f7f4ea" stroke="#b8c4b0"/>
    <text x="45" y="88" font-size="8" text-anchor="middle" fill="#4a605b">${text(TITRATION_REAGENTS[object.reagent]?.short)}</text>
    <text x="45" y="102" font-size="8" text-anchor="middle" fill="#7d8f86">${format(object.contents.ml, 0)} mL</text>
  </svg>`;
}

function objectGraphic(object) {
  if (object.type === 'bottle') return bottleGraphic(object);
  if (object.type === 'buret') return buretGraphic(object);
  if (object.type === 'flask') return flaskGraphic(object);
  if (object.type === 'pipette') return pipetteGraphic(object);
  if (object.type === 'cylinder') return cylinderGraphic(object);
  if (object.type === 'dropper') return dropperGraphic(object);
  return beakerGraphic(object);
}

function renderBenchObject(object, selected) {
  const definition = definitionOf(object);
  const appearance = object.type === 'flask' ? flaskAppearance(object) : null;
  return `<div class="titration-object object-${object.type} ${selected ? 'is-selected' : ''}" style="left:${object.x}%;top:${object.y}%" tabindex="0" role="button" aria-label="选中并拖动${text(definition.name)}" data-titration-object="${text(object.id)}">
    <span class="object-selection-label">${text(definition.short)}</span>
    ${objectGraphic(object)}
    ${appearance ? `<span class="object-observation">${text(appearance.label)}</span>` : ''}
  </div>`;
}

/** 台面内容单独导出：长按滴加时只重绘台面，不打断侧边栏里按住的按钮。 */
export function renderBenchObjects(state) {
  return state.objects.length
    ? state.objects.map((object) => renderBenchObject(object, object.id === state.selectedId)).join('')
    : `<div class="empty-bench"><span>${instrumentIcon('flask')}</span><h3>实验台还是空的</h3><p>从左侧仪器架把滴定管、移液管、锥形瓶拖到台面（点一下也会放上）。量取靠你自己：配好倾倒对、按住倒液、用滴管调液面。</p></div>`;
}

export function renderStatusValues(state) {
  const buret = state.objects.find((item) => item.type === 'buret');
  const flask = state.objects.find((item) => item.type === 'flask');
  const delivered = Number.isFinite(state.initialReading) && buret
    ? Math.max(0, Math.max(0, buret.capacity - buret.contents.ml) - state.initialReading) : 0;
  return `<span>初始读数<strong data-live-initial>${format(state.initialReading)} mL</strong></span><span>终点读数<strong data-live-final>${format(state.finalReading)} mL</strong></span><span>本次旋塞放出<strong data-live-delivery>${format(delivered)} mL</strong></span><span>锥形瓶液量<strong data-live-flask>${format(flask?.contents.ml)} mL</strong></span>`;
}

function pairName(state, key) {
  if (!key) return '—';
  if (TITRATION_REAGENTS[key]) return TITRATION_REAGENTS[key].short;
  const object = state.objects.find((item) => item.id === key);
  return object ? definitionOf(object).short : '—';
}

/** 倾倒控制卡：配好"从哪倒到哪"后，按住倒液、点按钮微调，读数实时变化。 */
export function renderPourControl(state) {
  const pair = state.pair;
  if (!pair || !pair.target) {
    return `<section class="titration-control">
      <h3>倾倒控制</h3>
      <p class="selected-tip">${pair ? `手里拿着${text(pairName(state, pair.source))}：点一下台面上的目标容器完成配对。` : '把试剂瓶拖到目标容器上（或点试剂瓶再点容器）配好倾倒对，这里就会出现按住倒液的按钮。试剂不能一键定量加入，体积由你控制。'}</p>
    </section>`;
  }
  const source = state.objects.find((item) => item.id === pair.source);
  const target = state.objects.find((item) => item.id === pair.target);
  const fine = Boolean(source?.type === 'dropper' || target?.type === 'dropper' || target?.type === 'pipette');
  return `<section class="titration-control">
    <h3>倾倒控制</h3>
    <p class="pour-pair">${text(pairName(state, pair.source))} → ${text(pairName(state, pair.target))}<span data-live-pair>${text(target ? `${target.contents.ml.toFixed(target.type === 'cylinder' ? 1 : 2)} / ${target.capacity} mL` : '')}</span></p>
    <button class="stopcock-hold" data-titration-pour="1" title="按住连续倾倒，体积实时变化；松开才计入记录">
      <span class="stopcock-hold-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z"/></svg></span>
      <strong>${source?.type === 'dropper' ? '按住挤滴管' : '按住倾倒'}</strong>
      <small>${fine ? '细流：约 0.05 mL 一滴' : '快倒：松手停'}</small>
    </button>
    <div class="pour-actions">
      <button data-titration-command="wb-pour" data-ml="1">+1 mL</button>
      <button data-titration-command="wb-pour" data-ml="0.05">+1 滴 0.05</button>
      <button data-titration-command="wb-pair" data-pair-clear="1">放下／取消</button>
    </div>
  </section>`;
}

/** 滴定控制卡：旋塞按钮和反应方程都放在侧边栏，滴加时台面和这里的读数同步变化。 */
export function renderTitrationControl(state) {
  const buret = state.objects.find((item) => item.type === 'buret');
  const flask = state.objects.find((item) => item.type === 'flask');
  if (!buret) return '';
  const acidMmol = flask?.contents.acidMmol ?? 0;
  const baseMmol = flask?.contents.baseMmol ?? 0;
  const remaining = Math.max(0, acidMmol - baseMmol);
  const appearance = flask ? flaskAppearance(flask) : null;
  return `<section class="titration-control">
    <h3>滴定控制</h3>
    <button class="stopcock-hold" data-titration-stopcock="${text(buret.id)}" data-id="${text(buret.id)}" data-target-id="${text(flask?.id ?? '')}" title="轻点加约 0.05 mL；按住连续滴加，液面与颜色实时变化">
      <span class="stopcock-hold-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z"/></svg></span>
      <strong>按住旋塞滴加</strong>
      <small>轻点＝1 滴（约 0.05 mL）</small>
    </button>
    <div class="control-readout">
      <span>管内剩余<strong data-live-remain>${format(buret.contents.ml)} mL</strong></span>
      <span>已滴入碱<strong data-live-base>${format(baseMmol, 3)} mmol</strong></span>
    </div>
    <div class="equation-card">
      <h4>反应方程</h4>
      <p class="equation-main">CH₃COOH + NaOH → CH₃COONa + H₂O</p>
      <p class="equation-ionic">CH₃COOH + OH⁻ → CH₃COO⁻ + H₂O</p>
      <p class="equation-progress">${acidMmol > 0
        ? `待中和酸 ${format(acidMmol, 3)} mmol，剩余 ${format(remaining, 3)} mmol${remaining <= 0 ? '，酸已完全中和，再滴即过量' : ''}。`
        : '锥形瓶里还没有量取未知酸。'}${appearance ? ` ${text(appearance.label)}。` : ''}</p>
    </div>
  </section>`;
}

function rinseButtons(object) {
  const solutionName = object.type === 'buret' ? '用 NaOH 润洗' : '用待取酸润洗';
  return `<button data-object-id="${object.id}" data-titration-command="wb-rinse" data-kind="solution">${solutionName}</button><button data-object-id="${object.id}" data-titration-command="wb-rinse" data-kind="water">只用水润洗</button>`;
}

function renderSelectedControls(state) {
  const selected = state.objects.find((item) => item.id === state.selectedId);
  if (!selected) return `<div class="selected-empty">${icon('flask', 28)}<h3>先选择一件仪器</h3><p>从左侧仪器架把仪器拖到台面。点选仪器后，这里会显示它真正能执行的操作：润洗、调液面、放液、读数。</p></div>`;
  const definition = definitionOf(selected);
  const controls = [];
  const rinseState = selected.rinse === 'none' ? '未润洗' : selected.rinse === 'water' ? '水膜（会稀释待装液）' : '已用待装液润洗';
  if (selected.type === 'buret') {
    controls.push(`<p class="selected-tip">润洗状态：${rinseState}。装 NaOH 前必须用 NaOH 润洗，否则残留水稀释滴定剂。</p><div class="selected-action-grid">${rinseButtons(selected)}<button data-object-id="${selected.id}" data-titration-command="wb-remove-bubble">排尖端气泡</button><button data-object-id="${selected.id}" data-titration-command="wb-read-initial">读初始体积</button><button data-object-id="${selected.id}" data-titration-command="wb-read-final">记录终点读数</button></div>`);
  } else if (selected.type === 'pipette') {
    const flask = state.objects.find((item) => item.type === 'flask');
    controls.push(`<p class="selected-tip">润洗状态：${rinseState}。移液管要用待取酸润洗；吸液过标线后用"调液面"放掉多余部分，再放液才记 25.00 mL。当前 ${selected.contents.ml.toFixed(2)} mL${selected.adjusted ? '，已在标线' : ''}。</p><div class="selected-action-grid">${rinseButtons(selected)}<button data-object-id="${selected.id}" data-titration-command="wb-adjust-mark">调液面到 25.00 标线</button>${flask ? `<button data-object-id="${selected.id}" data-target-id="${flask.id}" data-titration-command="wb-transfer">放液入锥形瓶</button>` : ''}</div>`);
  } else if (selected.type === 'cylinder') {
    controls.push(`<p class="selected-tip">润洗状态：${rinseState}。注意：量筒按规定不润洗——用待量液润洗会多带进溶质使结果偏高。读数估到 0.1 mL，当前 ${selected.contents.ml.toFixed(1)} mL。</p><div class="selected-action-grid">${rinseButtons(selected)}</div>`);
  } else if (selected.type === 'flask') {
    const ph = flaskPH(selected);
    const buret = state.objects.find((item) => item.type === 'buret');
    controls.push(`<p class="selected-tip">锥形瓶只能水洗、不能用待测液润洗（润洗＝凭空加酸，结果偏高）。${selected.contents.indicator ? `当前指示剂：${TITRATION_REAGENTS[selected.contents.indicator].short}。${flaskAppearance(selected).label}。` : '把酚酞或甲基橙拖到瓶中加入指示剂。'}${ph === null ? '' : ' 不直接显示 pH，需根据颜色决定何时停止。'}</p>${buret ? `<div class="selected-action-grid"><button data-object-id="${selected.id}" data-titration-command="wb-rinse" data-kind="water">用水洗净</button><button data-object-id="${selected.id}" data-titration-command="wb-move" data-x="${buret.x}" data-y="${Math.min(70, buret.y + 42)}">放到滴定管尖端正下方</button></div>` : ''}`);
  } else if (selected.type === 'dropper') {
    controls.push(`<p class="selected-tip">滴管用来补加最后几滴、调凹液面。先把试剂瓶或烧杯拖到滴管上吸液（约 1 mL），再拖到目标容器上配对，按住"挤滴管"逐滴加。</p><div class="selected-action-grid"><button data-object-id="${selected.id}" data-titration-command="wb-rinse" data-kind="water">用水涮洗</button></div>`);
  } else {
    controls.push(`<p class="selected-tip">烧杯可暂存或接液；润洗状态：${rinseState}。用它存待取酸时也要先润洗，直接倾倒只能得到近似体积。</p><div class="selected-action-grid">${rinseButtons(selected)}</div>`);
  }
  controls.push(`<button class="return-instrument" data-object-id="${selected.id}" data-titration-command="wb-remove">${icon('reset', 14)}收回这件仪器</button>`);
  return `<div class="selected-heading"><span>当前选中</span><strong>${text(definition.name)}</strong></div>${controls.join('')}`;
}

export function renderTitrationWorkbench(titration) {
  const state = sanitizeTitration(titration);
  return `<section class="titration-simulator" aria-label="可自由操作的酸碱滴定实验台">
    <div class="simulator-heading"><div><span class="live-dot"></span><strong>自由滴定实验台</strong></div><span>自己量取 · 鼠标拖动器材 · 侧边栏按住倒液</span></div>
    <div class="titration-statusbar" data-titration-statusbar>${renderStatusValues(state)}</div>
    <div class="titration-playground">
      <aside class="titration-shelf" aria-label="仪器与试剂侧边栏">
        <section><h3>仪器架</h3><p>拖到台面，或轻点添加</p><div class="shelf-tools">${Object.entries(TITRATION_INSTRUMENTS).filter(([type]) => type !== 'bottle').map(([type, definition]) => `<button data-titration-tool="${type}"><span>${instrumentIcon(type)}</span><strong>${text(definition.short)}</strong><small>${text(definition.name)}</small></button>`).join('')}</div></section>
        <section><h3>试剂架</h3><p>拖到目标容器上配对倾倒</p><div class="shelf-reagents">${Object.entries(TITRATION_REAGENTS).map(([id, reagent]) => `<button data-titration-reagent="${id}">${reagentIcon(id)}<span><strong>${text(reagent.short)}</strong><small>${id === 'naoh' ? '配到滴定管，按住装液' : id === 'acid' ? '配到移液管自己量 25.00' : id === 'water' ? '润洗／洗净用' : '点瓶再点锥形瓶加 2 滴'}</small></span></button>`).join('')}</div></section>
      </aside>
      <div class="titration-bench" data-titration-dropzone>
        <div class="bench-wall"><span>CHEMLAB · TITRATION BENCH</span><i></i></div>
        ${renderBenchObjects(state)}
        <div class="bench-surface"></div>
      </div>
      <aside class="selected-instrument-panel" aria-label="倾倒与滴定控制、选中仪器">
        ${renderPourControl(state)}
        ${renderTitrationControl(state)}
        ${renderSelectedControls(state)}
        <div class="bench-gesture-note"><strong>怎样量取与滴定</strong><p>器材用鼠标拖动摆放。量取：把试剂瓶拖到量器上配好倾倒对，在右侧按住倒液，接近刻度改用"+1 滴"或滴管；移液管过标线后调液面再放液。滴加：锥形瓶放到滴定管下方，按住旋塞，管内液面和瓶内颜色实时变化。</p></div>
      </aside>
    </div>
    <div class="titration-mobile-hint">手机端可轻点仪器架添加器材；轻点试剂瓶拿起，再轻点目标容器完成配对。</div>
  </section>`;
}
