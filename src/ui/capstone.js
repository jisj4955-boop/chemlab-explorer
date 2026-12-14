import { escapeHTML, icon, renderChart } from './components.js';
import { renderTitrationWorkbench } from './titrationWorkbench.js';
import { renderMonolayerWorkbench } from './monolayerWorkbench.js';
import { renderLabBench } from './labBench.js';

const text = (value) => escapeHTML(value ?? '');
const optionList = (options = [], selected) => options.map((option) => {
  const value = typeof option === 'object' ? option.value : option;
  const label = typeof option === 'object' ? option.label : option;
  return `<option value="${text(value)}" ${String(value) === String(selected ?? '') ? 'selected' : ''}>${text(label)}</option>`;
}).join('');

export function moduleRoute(moduleId, view = 'summary') {
  return `/module/${moduleId}/${view}`;
}

function lessonLink(lesson, routeForLesson) {
  return `<button class="summary-lesson" data-route="${routeForLesson(lesson.id)}"><span>${text(lesson.subtitle)}</span><strong>${text(lesson.title)}</strong>${icon('arrow', 15)}</button>`;
}

export function renderCapstoneSummary(lab, module, lessons, state, routeForLesson) {
  const submitted = state.attempts > 0;
  const completed = state.completedStages.length;
  const firstLesson = lessons[0] ?? null;
  return `<div class="module-view module-summary-view" style="--module-accent:${module.accent}">
    <section class="module-summary-hero">
      <div class="module-summary-copy"><span class="eyebrow">CHAPTER ${module.index} · ${text(module.english)}</span><h1>${text(module.title)}<small>本章总结与综合实验</small></h1><p>${text(module.description)}</p>
        <div class="module-summary-actions"><button class="primary-button" data-route="${moduleRoute(module.id, 'lab')}">${icon('flask', 18)}${submitted ? '继续查看实验报告' : completed ? '继续综合实验' : '开始综合实验'}</button>${firstLesson ? `<button class="secondary-button" data-route="${routeForLesson(firstLesson.id)}">回到本章第一课</button>` : ''}</div>
      </div>
      <div class="chapter-progress-card"><span>综合实验进度</span><strong>${completed}<small> / ${lab.stages.length} 阶段</small></strong><div class="progress-track"><i style="width:${completed / lab.stages.length * 100}%"></i></div><p>${submitted ? `最近报告 ${state.reportResults?.score ?? '已提交'} 分 · 提交 ${state.attempts} 次` : '先梳理知识，再进入实验台。阶段完成不等于操作一定正确。'}</p></div>
    </section>

    <section class="summary-question"><span class="eyebrow">本章要解决的问题</span><h2>${text(lab.summary.question)}</h2><p>综合实验要求你把本章的概念、守恒关系和仪器数据放进同一条证据链，而不是重复每节的选择题。</p></section>

    <div class="summary-layout">
      <div class="summary-main">
        <section class="summary-section"><div class="section-heading"><div><span class="eyebrow">知识网络</span><h2>这些知识怎样一起工作</h2></div><span>${lab.summary.connections.length} 条联系</span></div>
          <div class="knowledge-network">${lab.summary.connections.map((connection, index) => `<article><span>${String(index + 1).padStart(2, '0')}</span><h3>${text(connection.title)}</h3><p>${text(connection.text)}</p><div>${(connection.lessonIds ?? []).map((id) => {
            const lesson = lessons.find((item) => item.id === id);
            return lesson ? `<button data-route="${routeForLesson(id, 'advanced')}">${text(lesson.title)}${icon('chevron', 13)}</button>` : '';
          }).join('')}</div></article>`).join('')}</div>
        </section>
        <section class="summary-section"><div class="section-heading"><div><span class="eyebrow">公式与边界</span><h2>先确认适用条件，再代入数据</h2></div></div>
          <div class="formula-review">${lab.summary.formulas.map((formula) => `<article><strong>${text(formula.expression)}</strong><p>${text(formula.condition)}</p></article>`).join('')}</div>
        </section>
        ${lessons.length ? `<section class="summary-section chapter-lessons"><div class="section-heading"><div><span class="eyebrow">本章课程</span><h2>需要时回到对应小节</h2></div><span>${lessons.length} 个学习单元</span></div><div class="summary-lesson-grid">${lessons.map((lesson) => lessonLink(lesson, routeForLesson)).join('')}</div></section>` : `<section class="summary-section"><div class="section-heading"><div><span class="eyebrow">本章学习</span><h2>用四组实验读懂相变与液态</h2></div></div><p>本章知识补记已放在相关课程中；这里直接从表面张力、蒸气压、沸腾和凝固的操作与数据入手。</p></section>`}
      </div>
      <aside class="summary-aside">
        <section><span class="eyebrow">实验前自查</span><h3>带着这些问题上台</h3><ol class="summary-checkpoints">${lab.summary.checkpoints.map((item, index) => `<li><span>${index + 1}</span><p>${text(item)}</p></li>`).join('')}</ol></section>
        <section class="summary-lab-card"><span class="eyebrow">本章综合实验</span><h3>${text(lab.title)}</h3><p>${text(lab.subtitle)}</p><div><span>${icon('kinetics', 15)}约 ${lab.estimatedMinutes} 分钟</span><span>${icon('notebook', 15)}保留原始数据</span></div><button class="primary-button" data-route="${moduleRoute(module.id, 'lab')}">进入实验台${icon('arrow', 16)}</button></section>
      </aside>
    </div>
  </div>`;
}

function renderRawData(instrument) {
  return `${instrument.table ? `<section class="capstone-data-card"><div class="card-title"><span>原始数据</span><span>不要先修约</span></div><div class="capstone-table-wrap"><table><thead><tr>${instrument.table.headers.map((header) => `<th>${text(header)}</th>`).join('')}</tr></thead><tbody>${instrument.table.rows.map((row) => `<tr>${row.map((cell) => `<td>${text(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : ''}${instrument.curve ? `<div class="capstone-chart">${renderChart(instrument.curve)}</div>` : ''}`;
}

function renderReportField(field, state) {
  const answer = state.reports[field.id] ?? '';
  const result = state.reportResults?.fields?.[field.id];
  const explanation = typeof field.explanation === 'function' ? field.explanation(state.values) : field.explanation;
  return `<div class="report-field ${result ? result.correct ? 'is-correct' : 'is-wrong' : ''}"><label for="report-${text(field.id)}"><strong>${text(field.label)}</strong><small>${field.category === 'calculation' ? '数据计算' : '证据解释'}</small></label><div class="report-input">${field.type === 'select' ? `<select id="report-${text(field.id)}" data-capstone-report="${text(field.id)}"><option value="">请选择</option>${optionList(field.options, answer)}</select>` : `<input id="report-${text(field.id)}" data-capstone-report="${text(field.id)}" type="number" step="${field.step ?? 'any'}" value="${text(answer)}" placeholder="填写计算结果" />`}${field.unit ? `<span>${text(field.unit)}</span>` : ''}</div>${result ? `<div class="report-feedback" role="status"><strong>${result.correct ? `${icon('check', 14)} 回答与本次数据一致` : '需要按本次原始数据重新核算'}</strong>${!result.correct ? `<span>本次参考结果：${text(result.expected)} ${text(field.unit)}</span>` : ''}<p>${text(explanation)}</p></div>` : ''}</div>`;
}

// 三路 Nₐ 彩蛋：01 单分子膜、10 电解、13 XRD—密度，三个实验各自留下一条完全不相干的 Nₐ。
const AVOGADRO_ROUTES = [
  { module: 'stoichiometry', label: '01 章 · 单分子膜', detail: '用面积数分子', read: (saved) => (saved?.attempts > 0 ? Number(saved?.reports?.['mono-report-na']) : NaN) },
  { module: 'redox', label: '10 章 · 电解', detail: '用电量数电子', read: (saved) => Number(saved?.values?.rdNaComputed23) },
  { module: 'crystals', label: '13 章 · XRD—密度', detail: '用晶胞数原子', read: (saved) => (saved?.attempts > 0 ? Number(saved?.reports?.['avogadro-xrd-density']) : NaN) },
];

function renderAvogadroTriad(lab, state, readSavedState) {
  if (!AVOGADRO_ROUTES.some((route) => route.module === lab.module)) return '';
  const routes = AVOGADRO_ROUTES.map((route) => {
    const source = route.module === lab.module ? state : readSavedState?.(route.module);
    const value = route.read(source);
    return { ...route, value: Number.isFinite(value) && value > 1 ? value : null };
  });
  const done = routes.filter((route) => route.value !== null);
  if (!done.length) return '';
  if (done.length < AVOGADRO_ROUTES.length) {
    return `<section class="avogadro-triad is-partial"><div class="triad-heading">${icon('flask', 16)}<div><span>彩蛋 · 三路 Nₐ 会师</span><strong>已经测出 ${done.length} / 3 条路线</strong></div></div>
      <ul class="triad-routes">${routes.map((route) => `<li class="${route.value === null ? 'is-missing' : ''}"><span>${text(route.label)}</span><small>${text(route.detail)}</small>${route.value === null ? `<a data-route="${moduleRoute(route.module, 'lab')}">去测这一路</a>` : `<strong>${route.value.toFixed(3)}<i>×10²³</i></strong>`}</li>`).join('')}</ul></section>`;
  }
  const deviations = routes.map((route) => Math.abs(route.value / 6.022 - 1) * 100);
  const spread = (Math.max(...routes.map((route) => route.value)) - Math.min(...routes.map((route) => route.value))) / 6.022 * 100;
  return `<section class="avogadro-triad is-complete" role="status"><div class="triad-heading">${icon('check', 16)}<div><span>成就 · 三路 Nₐ 会师</span><strong>三条完全不相干的路线指向了同一个数</strong></div><em>3 / 3</em></div>
    <ul class="triad-routes">${routes.map((route, index) => `<li><span>${text(route.label)}</span><small>${text(route.detail)}</small><strong>${route.value.toFixed(3)}<i>×10²³</i></strong><small>偏离公认值 ${deviations[index].toFixed(1)}%</small></li>`).join('')}</ul>
    <p class="triad-note">三路结果最大相差 ${spread.toFixed(1)}%。用面积数分子、用电量数电子、用晶胞数原子，方法之间没有任何共享假设，却都落在 6×10²³ 附近——这是"分子和原子真实存在"的最硬证据。</p></section>`;
}

function renderReport(lab, state, readSavedState) {
  const unlocked = state.completedStages.length === lab.stages.length;
  const results = state.reportResults;
  return `<section class="capstone-report" id="capstone-report"><div class="section-heading"><div><span class="eyebrow">实验报告</span><h2>用你自己的原始数据完成报告</h2></div><span>${unlocked ? '数据已齐备' : '完成全部阶段后开放'}</span></div>
    ${unlocked ? `<div class="report-notice">${icon('info', 17)}<p>评分同时考察规范操作、数据质量、计算和解释。阶段完成只说明取得了数据，并不保证数据可靠。</p></div><div class="report-fields">${lab.report.map((field) => renderReportField(field, state)).join('')}</div>
      <div class="report-submit"><button class="primary-button" data-action="capstone-submit">${icon('check', 17)}${results ? '重新提交报告' : '提交实验报告'}</button><span>已提交 ${state.attempts} 次${state.submittedAt ? ` · ${new Date(state.submittedAt).toLocaleString('zh-CN')}` : ''}</span></div>
      ${results ? `<div class="capstone-scorecard" role="status"><div class="score-total"><span>综合得分</span><strong>${results.score}<small>/100</small></strong><p>总分是四项表现的平均值，不用一次回答掩盖操作或数据问题。</p></div><div class="score-parts">${[['规范操作', results.operation], ['数据质量', results.data], ['数据计算', results.calculation], ['证据解释', results.interpretation]].map(([label, score]) => `<div><span>${label}</span><strong>${score}</strong><div class="progress-track"><i style="width:${score}%"></i></div></div>`).join('')}</div></div>` : ''}` : `<div class="report-locked">${icon('notebook', 30)}<h3>报告尚未开放</h3><p>先完成 ${lab.stages.length - state.completedStages.length} 个实验阶段。即使操作出现偏差，也可以继续取得数据，最后在误差分析中说明。</p></div>`}
    ${renderAvogadroTriad(lab, state, readSavedState)}
  </section>`;
}

export function benchFor(lab, state) {
  if (lab.module === 'acids' && state.activeStage === 0) return 'titration';
  if (lab.module === 'stoichiometry' && state.activeStage <= 3) return 'monolayer';
  return 'lab';
}

export function renderCapstoneLab(lab, module, state, readSavedState) {
  const stage = lab.stages[state.activeStage];
  const instrument = lab.instrument(state.values, state);
  const stageDone = stage.done(state.values);
  const bench = benchFor(lab, state);
  return `<div class="module-view capstone-lab-view" style="--module-accent:${module.accent}">
    <section class="capstone-lab-heading"><div><button class="back-link" data-route="${moduleRoute(module.id, 'summary')}">← 返回本章总结</button><span class="eyebrow">CHAPTER ${module.index} · CAPSTONE LAB</span><h1>${text(lab.title)}<small>${text(lab.subtitle)}</small></h1><p>${text(lab.task)}</p></div><div class="capstone-lab-actions"><button class="secondary-button compact" data-action="lab-guide">${icon('info', 16)}实验台怎么用</button><button class="secondary-button compact" data-action="capstone-reset">${icon('reset', 16)}重做本实验</button></div></section>
    <section class="lab-briefing"><details open><summary>${icon('flask', 17)}任务材料与仪器<span>${lab.materials.length} 项</span></summary><div class="material-grid">${lab.materials.map((item) => `<div><strong>${text(item.name)}</strong><p>${text(item.detail)}</p></div>`).join('')}</div></details><details><summary>${icon('info', 17)}安全与规范<span>${lab.safety.length} 条</span></summary><ul>${lab.safety.map((item) => `<li>${text(item)}</li>`).join('')}</ul></details></section>
    <nav class="capstone-stage-nav" aria-label="综合实验阶段">${lab.stages.map((item, index) => {
      const unlocked = index <= state.completedStages.length;
      const completed = state.completedStages.includes(item.id);
      return `<button class="${state.activeStage === index ? 'active' : ''} ${completed ? 'completed' : ''}" data-action="capstone-goto-stage" data-index="${index}" ${unlocked ? '' : 'disabled'}><span>${completed ? icon('check', 14) : index + 1}</span><div><strong>${text(item.title)}</strong><small>${completed ? '已取得数据，可返回重做' : unlocked ? '当前可操作' : '完成上一阶段后解锁'}</small></div></button>`;
    }).join('')}</nav>
    <div class="capstone-workbench">
      <div class="capstone-instrument-column">
        ${bench === 'titration' ? renderTitrationWorkbench(state.values.titration) : bench === 'monolayer' ? renderMonolayerWorkbench(state.values.mono) : renderLabBench(lab, module, stage, state, instrument)}
        ${renderRawData(instrument)}
        <section class="capstone-log"><div class="card-title"><span>操作日志 · ${state.log.length} 条</span><span>自动保存在本机</span></div>${state.log.length ? `<ol>${[...state.log].reverse().slice(0, 10).map((entry) => `<li><span>${text(entry.label)}</span><p>${text(entry.message)}</p><time>${new Date(entry.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</time></li>`).join('')}</ol>` : '<p>从右侧选择器材或执行第一步操作。每次操作都会留下记录。</p>'}</section>
      </div>
      <aside class="capstone-controls"><div class="stage-counter">阶段 ${state.activeStage + 1} / ${lab.stages.length}</div><h2>${text(stage.title)}</h2><p class="stage-brief">${text(stage.brief)}</p><div class="stage-help">${icon('info', 16)}<p>${text(stage.help)}</p></div>${bench === 'titration' ? `<div class="free-lab-guide"><h3>这次不规定你的点击顺序</h3><ol><li>自己选择并摆放滴定管、移液管和锥形瓶。</li><li>决定如何润洗、量取 25.00 mL 未知酸并加入指示剂。</li><li>用旋塞控制实际加入量，根据颜色自行判断终点。</li><li>分别记录初始和终点读数，再保存本阶段数据。</li></ol><p>提示只在需要时查看：规范做法是用 NaOH 最终润洗、排尽气泡，用移液管量酸并选择酚酞。系统不会阻止你留下误差。</p></div>` : bench === 'monolayer' ? `<div class="free-lab-guide"><h3>这次不规定你的点击顺序</h3><ol><li>自己把水槽、量筒、滴管摆上台面。</li><li>滴管吸硬脂酸溶液，向量筒数着滴约 1 mL，校准每滴体积。</li><li>量水槽内径；水槽加蒸馏水约 250 mL 以上，轻撒一层滑石粉。</li><li>向水面逐滴滴加，膜恰好铺满时停手，点"记录铺膜数据"。</li><li>记录后"换水重铺"，把加水、撒粉、铺膜再做一遍平行测定。</li></ol><p>系统不会阻止你多滴、不撒粉或水量不足——数据会如实记录，报告里要自己分析后果。</p></div>` : `<div class="free-lab-guide"><h3>器材自己摆，步骤自己排</h3><ol><li>台面一开始是空的：从左侧器材架把本阶段要用的器材拖到台面（轻点也会放上）。</li><li>点台面上的器材，右侧是它的操作说明：倾倒要先把源器材拖到目标上建立连接再按住放液；取固体用药匙，溶解把玻璃棒拖进去再画圈搅拌，加热先用火柴点灯，摇匀拿住瓶子上下倒。</li><li>顶部读数条和下方原始数据会随操作实时更新，做过的步骤在左侧打勾。</li><li>数据齐全后保存本阶段，再进入下一阶段。</li></ol><p>系统不会拦你跳过规范步骤或留下误差——操作记录会如实保存，报告里要用自己的数据说明后果。</p></div>`}<div class="stage-complete-box"><p>${stageDone ? '本阶段所需数据已经取得。你仍可返回检查操作，或在继续前补充平行测量。' : '按任务顺序完成操作。阶段完成只代表取得数据，不会提前判定操作是否正确。'}</p>${state.completedStages.includes(stage.id) ? `<button class="secondary-button" data-action="${state.activeStage === lab.stages.length - 1 ? 'capstone-scroll-report' : 'capstone-goto-stage'}" data-index="${Math.min(state.activeStage + 1, lab.stages.length - 1)}">${state.activeStage === lab.stages.length - 1 ? '填写实验报告' : '进入下一阶段'}${icon('arrow', 16)}</button>` : `<button class="primary-button" data-action="capstone-complete-stage">${icon('check', 17)}完成本阶段并保存数据</button>`}</div></aside>
    </div>
    ${renderReport(lab, state, readSavedState)}
  </div>`;
}
