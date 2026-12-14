import './style.css';
import './capstone.css';
import './titration.css';
import './reading.css';
import './achievements.css';
import { ACHIEVEMENTS, allChapterAchievementsUnlocked, chapterAchievementIds, evaluateAchievements } from './core/achievements.js';
import { EXAM_SECONDS, buildPaper, createExamSession, examRemainingSeconds, submitExamSession } from './core/finalExam.js';
import { FINAL_EXAM_BANK } from './data/final-exam-bank.js';
import {
  LESSONS,
  MODULES,
  MODULE_MAP,
  getLesson,
  getPracticeQuestions,
} from './data/curriculum.js';
import { simulateLesson } from './core/models.js';
import { diagnoseLearning, recommendLearningRoutes } from './core/learning.js';
import { createExperimentState, experimentReducer, EXPERIMENT_PHASES, hasPendingChanges } from './core/experimentMachine.js';
import { createPracticeState, practiceReducer } from './core/practiceMachine.js';
import { loadProgress, saveProgress, resetTestProgress, TEST_MODE } from './core/storage.js';
import { searchLessons } from './core/search.js';import { CAPSTONE_LABS, getCapstoneLab } from './data/capstones.js';
import { getChapterQuiz } from './data/quizzes.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from './core/capstoneMachine.js';
import { moduleRoute, renderCapstoneLab, renderCapstoneSummary } from './ui/capstone.js';
import { connectLabPour, dropLabGesture, ensureLabBench, finishLabGesture, gestureReadout, gestureRunState, labDetach, labMotionTarget, labPhysicalDrop, labPhysicsActive, moveLabObject, placeLabTool, releaseLabGesture, removeLabTool, renderLabBenchObjects, renderLabStatusValues, resetLabBench, resetLabStageGestures, rubLabMotion, selectLabTool, shakeLabMotion, shakeLabOp, snapshotLabBench, startLabMeasure, stirLabMotion, tareLab, tickLabGesture, tickLabPhysics } from './ui/labBench.js';
import { getGesture } from './data/labApparatus.js';
import { renderBenchObjects, renderStatusValues } from './ui/titrationWorkbench.js';
import { applyTitrationOperation } from './core/titrationWorkbench.js';
import { renderMonoBenchObjects, renderMonoStatusValues } from './ui/monolayerWorkbench.js';
import { applyMonolayerOperation } from './core/monolayerWorkbench.js';
import { LabScene } from './scene/LabScene.js';
import { ChemicalParticleField } from './scene/ChemicalParticleField.js';
import { CarbonJourneyField } from './scene/CarbonJourneyField.js';
import {
  escapeHTML,
  icon,
  modalShell,
  renderChart,
  renderControl,
  renderMetrics,
  renderPrediction,
} from './ui/components.js';

const root = document.querySelector('#app');
const progress = loadProgress();
const experimentStates = new Map();
const practiceStates = new Map();
const capstoneStates = new Map();
const quizStates = new Map();
const comparisonBaselines = new Map();
const stepCounts = new Map();
let pendingScrollTarget = null;
const viewNames = { learn: '知识学习', experiment: '模型探究', practice: '巩固练习' };
let labScene = null;
let homeJourney = null;
let modalParticles = null;
let sceneFrame = null;
const achievementQueue = [];
const seenLabGuides = new Set();
let currentLesson = null;
let currentModule = null;
let currentView = 'learn';
let lastRenderedHash = null;

function pageFromHash() {
  const lessonMatch = window.location.hash.match(/^#\/lesson\/([\w-]+)(?:\/(learn|experiment|practice))?$/);
  if (lessonMatch) return { name: 'lesson', lessonId: lessonMatch[1], view: lessonMatch[2] ?? 'learn' };
  const moduleMatch = window.location.hash.match(/^#\/module\/([\w-]+)(?:\/(summary|lab|quiz))?$/);
  if (moduleMatch) {
    const view = moduleMatch[2] ?? 'summary';
    // 章末小测只挂在确有题库的章上；总结与综合实验需要已配置的实验。
    if ((view === 'quiz' && getChapterQuiz(moduleMatch[1]).length) || (view !== 'quiz' && getCapstoneLab(moduleMatch[1]))) return { name: 'module', moduleId: moduleMatch[1], view };
  }
  if (window.location.hash === '#/achievements') return { name: 'achievements' };
  if (window.location.hash === '#/exam') return { name: 'exam' };
  return { name: 'home' };
}

function lessonRoute(id, view = 'learn') {
  return `/lesson/${id}/${view}`;
}

function go(route) {
  const next = route.startsWith('#') ? route : `#${route}`;
  if (window.location.hash === next) renderApp();
  else window.location.hash = next;
}

function getExperimentState(lesson) {
  if (!experimentStates.has(lesson.id)) experimentStates.set(lesson.id, createExperimentState(lesson));
  return experimentStates.get(lesson.id);
}

function getPracticeState(lesson) {
  if (!practiceStates.has(lesson.id)) practiceStates.set(lesson.id, createPracticeState(lesson));
  return practiceStates.get(lesson.id);
}

function getLessonPracticeQuestions(lesson) {
  return getPracticeQuestions(lesson, getPracticeState(lesson));
}

function getCapstoneState(lab) {
  if (!capstoneStates.has(lab.module)) {
    capstoneStates.set(lab.module, hydrateCapstoneState(lab, progress.capstoneLabs[lab.module]));
  }
  return capstoneStates.get(lab.module);
}

function updateCapstoneState(lab, next) {
  capstoneStates.set(lab.module, next);
  progress.capstoneLabs[lab.module] = next;
  saveProgress(progress);
  announceAchievements(syncAchievements());
  return next;
}

/** 各章自由实验台的调度表：state 里的键、可操作阶段和核心 apply 函数。 */
const BENCH_CONTEXTS = {
  acids: { kind: 'titration', key: 'titration', stages: ['eq-titration'], apply: applyTitrationOperation, wall: 'CHEMLAB · TITRATION BENCH' },
  stoichiometry: { kind: 'monolayer', key: 'mono', stages: ['mono-calibrate', 'mono-prepare', 'mono-film', 'mono-repeat'], apply: applyMonolayerOperation, wall: 'CHEMLAB · MONOLAYER BENCH' },
};

function getBenchContext() {
  const lab = getCapstoneLab(currentModule?.id);
  const bench = lab && BENCH_CONTEXTS[lab.module];
  if (!bench) return null;
  const state = getCapstoneState(lab);
  if (!bench.stages.includes(lab.stages[state.activeStage].id)) return null;
  return { lab, bench, state };
}

function runTitrationOperation(operationId, payload = {}) {
  const context = getBenchContext();
  if (!context) return false;
  const { lab, state } = context;
  const next = capstoneReducer(state, {
    type: 'OPERATE', stageId: lab.stages[state.activeStage].id, operationId, payload,
  }, lab);
  if (next === state) return false;
  updateCapstoneState(lab, next);
  renderApp({ preserveScroll: true });
  showToast(next.log.at(-1)?.message ?? '操作已记录。');
  return true;
}

function placeTitrationReagent(reagent, targetId = null, position = null) {
  const context = getBenchContext();
  if (!context) return;
  const benchState = context.state.values.titration;
  const target = benchState.objects.find((item) => item.id === targetId);
  const count = benchState.objects.filter((item) => item.type === 'bottle').length;
  runTitrationOperation('wb-add', {
    type: 'bottle', reagent,
    x: position?.x ?? (target ? target.x - 18 : 8 + count * 16),
    y: position?.y ?? (target ? Math.max(2, target.y - 8) : 5),
  });
  const bottleId = getBenchContext()?.state.values.titration.selectedId;
  runTitrationOperation('wb-pair', { source: bottleId, target: targetId });
}

function titrationDropPosition(event, target) {
  const bounds = target.getBoundingClientRect();
  return {
    x: Math.max(4, Math.min(92, ((event.clientX - bounds.left) / bounds.width) * 100)),
    y: Math.max(2, Math.min(64, ((event.clientY - bounds.top) / bounds.height) * 100)),
  };
}

/** 通用实验台上下文：专用台（滴定、单分子膜）优先，其余阶段都走器材架自己组装的台面。 */
function getLabBenchContext() {
  if (!currentModule || currentView !== 'lab') return null;
  const lab = getCapstoneLab(currentModule.id);
  if (!lab || getBenchContext()) return null;
  const state = getCapstoneState(lab);
  return { lab, state, stage: lab.stages[state.activeStage] };
}

function withLabBenchSnapshot(lab, stage, state) {
  return {
    ...state,
    values: {
      ...state.values,
      labBenches: { ...state.values.labBenches, [stage.id]: snapshotLabBench(lab, stage) },
    },
  };
}

function persistLabBench(lab, stage, state = getCapstoneState(lab)) {
  return updateCapstoneState(lab, withLabBenchSnapshot(lab, stage, state));
}

let stopcockSession = null;
let pourSession = null;
let suppressStopcockClick = false;

function finishStopcock() {
  if (!stopcockSession) return;
  clearInterval(stopcockSession.timer);
  clearTimeout(stopcockSession.delay);
  const session = stopcockSession;
  stopcockSession = null;
  clearPourVisuals();
  session.button.removeAttribute('data-flowing');
  suppressStopcockClick = true;
  window.setTimeout(() => { suppressStopcockClick = false; }, 0);
  if (session.ml > 0) {
    runTitrationOperation('wb-dispense', {
      id: session.id, targetId: session.targetId, ml: Number(session.ml.toFixed(2)),
    });
  }
}

/** 按住倒液时的动画：源容器先移到目标口上方，再倾斜倒出；paintLiveTitration 每帧重写台面，动画要在重绘后重新施加。 */
function clearPourVisuals() {
  const zone = document.querySelector('[data-titration-dropzone], [data-lab-dropzone]');
  if (!zone) return;
  zone.querySelector('.pour-stream')?.remove();
  zone.querySelectorAll('.is-pouring-left, .is-pouring-right').forEach((element) => element.classList.remove('is-pouring-left', 'is-pouring-right'));
  zone.querySelectorAll('[data-titration-object], [data-lab-object]').forEach((element) => element.style.removeProperty('transform'));
  zone.classList.remove('is-pouring-bench');
}

function pourStreamColor(context, benchState, sourceId) {
  const source = benchState?.objects.find((item) => item.id === sourceId);
  if (context.bench.kind === 'monolayer' && source) {
    const key = source.contents.reagent ?? source.reagent;
    if (key === 'stearic') return '#cfe0b8';
    if (key === 'water') return '#a8d4e4';
  }
  return '#7ec8c0';
}

function positionPourSource(sourceEl, targetEl) {
  const dir = targetEl.offsetLeft + targetEl.offsetWidth / 2 >= sourceEl.offsetLeft + sourceEl.offsetWidth / 2 ? 1 : -1;
  sourceEl.classList.add(dir > 0 ? 'is-pouring-right' : 'is-pouring-left');
  // 让源容器的真实瓶口（旋转后）落在目标口正上方：布局值 + 瓶口坐标解析计算，重绘后不漂移。
  const w = sourceEl.offsetWidth;
  const h = sourceEl.offsetHeight;
  const targetCenter = targetEl.offsetLeft + targetEl.offsetWidth * 0.4;
  const rim = targetEl.offsetTop + targetEl.offsetHeight * 0.2;
  const spout = sourceEl.querySelector(`.pour-spout-${dir > 0 ? 'right' : 'left'}`)
    ?? sourceEl.querySelector('.pour-spout:not(.pour-spout-left):not(.pour-spout-right)');
  let spoutX = w * 0.5;
  let spoutY = h;
  if (spout) {
    const vbw = Number(spout.dataset.vbw) || w;
    const vbh = Number(spout.dataset.vbh) || h;
    const px = Number(spout.getAttribute('cx')) / vbw * w;
    const py = Number(spout.getAttribute('cy')) / vbh * h;
    const ox = w * 0.5;
    const oy = h * 0.92;
    const theta = dir * 38 * Math.PI / 180;
    spoutX = ox + (px - ox) * Math.cos(theta) - (py - oy) * Math.sin(theta);
    spoutY = oy + (px - ox) * Math.sin(theta) + (py - oy) * Math.cos(theta);
  }
  // 瓶口要抬到目标口上方一段距离，液柱才有可见的落差；贴着杯口会变成一小截"贴片"。
  const clearance = Math.max(34, Math.min(64, h * 0.34));
  const dx = targetCenter - (sourceEl.offsetLeft - w * 0.1 + spoutX);
  const dy = rim - clearance - (sourceEl.offsetTop + spoutY);
  sourceEl.style.transform = `translate(-10%, 0) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  return { x: targetCenter, y: rim - clearance };
}

/**
 * 倾倒水流的画法：从壶嘴沿倾倒方向出来、被重力拉成弧线落进目标口，而不是一条直线。
 * 用一次贝塞尔采样出中轴线，再按"上粗下细"给左右两侧留宽度，得到有锥度的液柱。
 */
function drawPourStream(zone, sourceEl, targetEl, spoutPoint, color) {
  const zoneRect = zone.getBoundingClientRect();
  const t = targetEl.getBoundingClientRect();
  const s = sourceEl?.getBoundingClientRect();
  const x1 = spoutPoint?.x ?? (s ? s.left + s.width / 2 - zoneRect.left : t.left + t.width / 2 - zoneRect.left);
  const y1 = spoutPoint?.y ?? (s ? s.top + s.height * 0.34 - zoneRect.top : t.top - zoneRect.top - 30);
  const x2 = t.left + t.width / 2 - zoneRect.left;
  const y2 = Math.max(y1 + 16, t.top + t.height * 0.22 - zoneRect.top);
  const span = Math.max(18, y2 - y1);
  const c1x = x1 + (x2 - x1) * 0.28 + Math.sign(x2 - x1 || 1) * Math.min(14, span * 0.12);
  const c1y = y1 + span * 0.3;
  const c2x = x2 - (x2 - x1) * 0.1;
  const c2y = y2 - span * 0.34;
  const nodes = Array.from({ length: 15 }, (_, index) => {
    const u = index / 14;
    const mu = 1 - u;
    const x = mu ** 3 * x1 + 3 * mu * mu * u * c1x + 3 * mu * u * u * c2x + u ** 3 * x2;
    const y = mu ** 3 * y1 + 3 * mu * mu * u * c1y + 3 * mu * u * u * c2y + u ** 3 * y2;
    return { x, y, w: 9.2 - 4.4 * u };
  });
  const left = nodes.map((p) => `${(p.x - p.w / 2).toFixed(1)} ${p.y.toFixed(1)}`);
  const right = [...nodes].reverse().map((p) => `${(p.x + p.w / 2).toFixed(1)} ${p.y.toFixed(1)}`);
  let stream = zone.querySelector('svg.pour-stream');
  if (!stream) {
    stream = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    stream.setAttribute('class', 'pour-stream');
    zone.appendChild(stream);
  }
  stream.setAttribute('width', Math.ceil(zoneRect.width));
  stream.setAttribute('height', Math.ceil(zoneRect.height));
  stream.setAttribute('viewBox', `0 0 ${Math.ceil(zoneRect.width)} ${Math.ceil(zoneRect.height)}`);
  stream.innerHTML = `
    <defs><linearGradient id="pour-stream-sheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".55"/><stop offset="1" stop-color="#ffffff" stop-opacity=".05"/>
    </linearGradient></defs>
    <path d="M${left.join('L')}L${right.join('L')}Z" fill="${color}" opacity=".82"/>
    <path d="M${left.join('L')}L${right.join('L')}Z" fill="url(#pour-stream-sheen)"/>
    <ellipse cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" rx="11" ry="3.2" fill="${color}" opacity=".45"/>
    <ellipse cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" rx="5" ry="1.6" fill="#ffffff" opacity=".5"/>`;
}

function applyLabPourVisuals() {
  const context = getLabBenchContext();
  const zone = document.querySelector('[data-lab-dropzone]');
  if (!context || !zone || !labHold) return;
  const { lab, stage } = context;
  const spec = getGesture(lab, stage, labHold.opId);
  if (!['pour', 'fill'].includes(spec.gesture)) return;
  const sourceEl = zone.querySelector(`[data-lab-object="${spec.from ?? 'wash'}"]`);
  const targetEl = zone.querySelector(`[data-lab-object="${spec.to}"]`);
  if (!targetEl) return;
  const tiltKinds = ['bottle', 'beaker', 'cylinder', 'dropper', 'pipette', 'volumetric', 'tube', 'flask'];
  const spoutPoint = sourceEl && tiltKinds.includes(sourceEl.dataset.labKind)
    ? positionPourSource(sourceEl, targetEl) : null;
  if (performance.now() - labHold.startedAt < 230) {
    zone.querySelector('.pour-stream')?.remove();
    return;
  }
  drawPourStream(zone, sourceEl, targetEl, spoutPoint, '#7ec8c0');
}

function applyPourVisuals() {
  if (labHold) {
    applyLabPourVisuals();
    return;
  }
  const context = getBenchContext();
  const zone = document.querySelector('[data-titration-dropzone]');
  const session = pourSession ?? stopcockSession;
  if (!context || !zone || !session) return;
  const benchState = context.state.values[context.bench.key];
  const sourceId = session.sourceId ?? session.id;
  const targetId = session.targetId;
  const sourceEl = zone.querySelector(`[data-titration-object="${sourceId}"]`);
  const targetEl = zone.querySelector(`[data-titration-object="${targetId}"]`);
  const source = benchState?.objects.find((item) => item.id === sourceId);
  const tiltTypes = ['bottle', 'beaker', 'cylinder', 'dropper'];
  const inFlight = Boolean(session.startedAt) && performance.now() - session.startedAt < 230;
  let spoutPoint = null;
  if (sourceEl && targetEl && source && tiltTypes.includes(source.type)) {
    spoutPoint = session === pourSession ? positionPourSource(sourceEl, targetEl) : null;
    if (session !== pourSession) {
      const dir = targetEl.offsetLeft + targetEl.offsetWidth / 2 >= sourceEl.offsetLeft + sourceEl.offsetWidth / 2 ? 1 : -1;
      sourceEl.classList.add(dir > 0 ? 'is-pouring-right' : 'is-pouring-left');
    }
  }
  if (!sourceEl || !targetEl) return;
  if (inFlight) {
    zone.querySelector('.pour-stream')?.remove();
    return;
  }
  drawPourStream(zone, sourceEl, targetEl, spoutPoint, pourStreamColor(context, benchState, sourceId));
}

/** 按住旋塞／按住倾倒时用预览状态只重绘台面和读数，侧边栏里按住的按钮不被打断。 */
function paintLiveTitration() {
  const context = getBenchContext();
  if (!context || (!stopcockSession && !pourSession)) return;
  const { lab, bench, state } = context;
  const preview = bench.kind === 'monolayer'
    ? applyMonolayerOperation(state.values, pourSession?.drops ? 'ml-drops' : 'ml-pour', pourSession?.drops
      ? { count: pourSession.drops }
      : { ml: Number((pourSession?.ml ?? 0).toFixed(2)) })
    : stopcockSession
      ? applyTitrationOperation(state.values, 'wb-dispense', {
        id: stopcockSession.id,
        targetId: stopcockSession.targetId,
        ml: Number(stopcockSession.ml.toFixed(2)),
      })
      : applyTitrationOperation(state.values, 'wb-pour', { ml: Number(pourSession.ml.toFixed(2)) });
  if (preview.values === state.values) return;
  const activeSession = pourSession ?? stopcockSession;
  if (activeSession?.startedAt && performance.now() - activeSession.startedAt < 230) {
    applyPourVisuals();
    return;
  }
  const benchState = preview.values[bench.key];
  const benchZone = document.querySelector('[data-titration-dropzone]');
  const objectsHTML = bench.kind === 'monolayer' ? renderMonoBenchObjects(benchState) : renderBenchObjects(benchState);
  if (benchZone) {
    benchZone.classList.add('is-pouring-bench');
    benchZone.innerHTML = `<div class="bench-wall"><span>${bench.wall}</span><i></i></div>${objectsHTML}<div class="bench-surface"></div>`;
  }
  const statusbar = document.querySelector('[data-titration-statusbar]');
  if (statusbar) statusbar.innerHTML = bench.kind === 'monolayer' ? renderMonoStatusValues(benchState) : renderStatusValues(benchState);
  const pairSpan = document.querySelector('[data-live-pair]');
  const pairTarget = benchState.pair?.target ? benchState.objects.find((item) => item.id === benchState.pair.target) : null;
  if (pairSpan && pairTarget) {
    pairSpan.textContent = pairTarget.type === 'cylinder'
      ? `${pairTarget.contents.ml.toFixed(bench.kind === 'monolayer' ? 2 : 1)} / ${pairTarget.capacity} mL`
      : bench.kind === 'monolayer' && pairTarget.type === 'tray'
        ? `${Math.round(pairTarget.contents.ml)} / ${pairTarget.capacity} mL`
        : `${pairTarget.contents.ml.toFixed(2)} / ${pairTarget.capacity} mL`;
  }
  if (bench.kind === 'titration') {
    const buret = benchState.objects.find((item) => item.type === 'buret');
    const flask = benchState.objects.find((item) => item.type === 'flask');
    const remain = document.querySelector('[data-live-remain]');
    if (remain && buret) remain.textContent = `${buret.contents.ml.toFixed(2)} mL`;
    const base = document.querySelector('[data-live-base]');
    if (base && flask) base.textContent = `${flask.contents.baseMmol.toFixed(3)} mmol`;
  }
  applyPourVisuals();
}

/** 通用台按住时也只重画台面和读数，右侧按住的按钮保持原节点。 */
function paintLiveLabBench() {
  if (!labHold) return;
  const context = getLabBenchContext();
  const zone = document.querySelector('[data-lab-dropzone]');
  if (!context || !zone) return;
  const { lab, stage, state } = context;
  const operation = stage.operations.find((item) => item.id === labHold.opId);
  zone.classList.add('is-pouring-bench');
  const wall = zone.querySelector('.bench-wall')?.outerHTML ?? '';
  zone.innerHTML = `${wall}${renderLabBenchObjects(lab, stage, state)}<div class="bench-surface"></div>`;
  const statusbar = document.querySelector('[data-lab-statusbar]');
  if (statusbar) statusbar.innerHTML = renderLabStatusValues(
    lab.instrument(state.values, state),
    `${operation?.label ?? '操作'} · ${gestureReadout(lab, stage, labHold.opId)}`,
  );
  const readout = document.querySelector(`[data-lab-readout="${labHold.opId}"]`);
  if (readout) readout.textContent = gestureReadout(lab, stage, labHold.opId);
  applyPourVisuals();
}

function renderSidebar() {
  return `<aside class="sidebar" id="sidebar" aria-label="课程导航">
    <button class="brand" data-route="/home" aria-label="返回 ChemLab 首页">
      <span class="brand-symbol">${icon('atom', 26)}</span>
      <span><strong>ChemLab</strong><small>GENERAL CHEMISTRY</small></span>
    </button>
    <button class="home-link ${pageFromHash().name === 'home' ? 'active' : ''}" data-route="/home">${icon('home', 17)}<span>学习总览</span></button>
    <button class="home-link ${pageFromHash().name === 'achievements' || pageFromHash().name === 'exam' ? 'active' : ''}" data-route="/achievements">${icon('energy', 17)}<span>成就与终极考题</span>${Object.keys(progress.achievements.unlocked).length ? `<small>${Object.keys(progress.achievements.unlocked).length}</small>` : ''}</button>
    <div class="course-nav">${MODULES.map((module) => {
      const lessons = LESSONS.filter((lesson) => lesson.module === module.id);
      const complete = lessons.filter((lesson) => progress.completed.has(lesson.id)).length;
      return `<section class="nav-module" style="--module-accent:${module.accent}">
        <div class="nav-module-title"><span class="module-index">${module.index}</span><span>${module.title}</span><small>${lessons.length ? `${complete}/${lessons.length}` : '实验章'}</small></div>
        <div class="nav-lessons">${lessons.map((lesson) => {
          const needsReview = progress.assessments[lesson.id]?.correct === false;
          return `<button class="nav-lesson ${currentLesson?.id === lesson.id ? 'active' : ''}" data-route="${lessonRoute(lesson.id)}">
            <span class="lesson-status ${needsReview ? 'needs-review' : ''}">${needsReview ? '!' : progress.completed.has(lesson.id) ? icon('check', 12) : ''}</span>
            <span>${lesson.title}</span>
          </button>`;
        }).join('')}${getChapterQuiz(module.id).length ? `<button class="nav-module-quiz ${currentModule?.id === module.id && currentView === 'quiz' ? 'active' : ''}" data-route="${moduleRoute(module.id, 'quiz')}">${icon('check', 14)}<span>本章小测</span>${icon('chevron', 13)}</button>` : ''}${getCapstoneLab(module.id) ? `<button class="nav-module-capstone ${currentModule?.id === module.id && currentView !== 'quiz' ? 'active' : ''}" data-route="${moduleRoute(module.id)}">${icon('flask', 14)}<span>本章总结与综合实验</span>${progress.capstoneLabs[module.id]?.reportResults?.score != null ? `<strong>${progress.capstoneLabs[module.id].reportResults.score}</strong>` : icon('chevron', 13)}</button>` : ''}</div>
      </section>`;
    }).join('')}</div>
    <div class="sidebar-foot"><span class="local-dot"></span><span>${TEST_MODE ? '空白测试 · 独立记录' : '进度仅保存在本机'}</span><button data-action="notebook" aria-label="打开实验记录">${icon('notebook', 16)}</button></div>
  </aside><button class="sidebar-scrim" data-action="menu" aria-label="关闭课程导航"></button>`;
}

function experimentRecordCount() {
  const capstoneCount = Object.values(progress.capstoneLabs).filter((state) => state?.log?.length || state?.attempts).length;
  return progress.records.length + capstoneCount;
}

function renderTopbar() {
  const page = pageFromHash();
  const lesson = page.name === 'lesson' ? getLesson(page.lessonId) : null;
  const module = page.name === 'module' ? MODULE_MAP.get(page.moduleId) : null;
  return `<header class="topbar">
    <div class="topbar-left"><button class="icon-button mobile-menu" data-action="menu" aria-label="打开课程导航">${icon('menu')}</button>
      <div class="breadcrumb"><span>普通化学</span>${icon('chevron', 12)}<strong>${lesson ? lesson.title : module ? module.title : '学习总览'}</strong>${lesson ? `<span class="breadcrumb-view">${viewNames[page.view]}</span>` : module ? `<span class="breadcrumb-view">${page.view === 'lab' ? '综合实验' : page.view === 'quiz' ? '本章小测' : '本章总结'}</span>` : ''}</div>
    </div>
    <div class="topbar-actions">
      ${TEST_MODE ? `<button class="test-mode-button" data-action="test-reset" aria-label="空白测试模式，清零重测">${icon('reset', 16)}<span>空白测试 · 清零重测</span></button>` : ''}
      <button class="search-trigger" data-action="search" aria-label="全文检索">${icon('search', 16)}<span>全文检索</span><kbd>Ctrl K</kbd></button>
      <button class="text-button path-button" data-action="path" aria-label="查看学习路径">${icon('route', 17)}<span>学习路径</span></button>
      <button class="record-button" data-action="notebook" aria-label="实验记录">${icon('notebook', 18)}<span>${experimentRecordCount()}</span></button>
    </div>
  </header>`;
}

function renderRouteCards(routes) {
  return routes.map((route, index) => `<article class="route-card route-${route.kind}">
    <div class="route-card-top"><span>路线 ${String(index + 1).padStart(2, '0')}</span><span>${route.lessonIds.length} 步</span></div>
    <h3>${escapeHTML(route.title)}</h3><p>${escapeHTML(route.reason)}</p>
    <ol class="route-steps">${route.lessonIds.slice(0, 4).map((id) => {
      const lesson = getLesson(id);
      const needsReview = progress.assessments[id]?.correct === false;
      return `<li class="${progress.completed.has(id) ? 'done' : ''} ${needsReview ? 'needs-review' : ''}">${escapeHTML(lesson.title)}</li>`;
    }).join('')}${route.lessonIds.length > 4 ? `<li>… 共 ${route.lessonIds.length} 步</li>` : ''}</ol>
    <button class="text-button" data-route="${lessonRoute(route.lessonIds[0])}">${escapeHTML(route.action)}${icon('arrow', 15)}</button>
  </article>`).join('');
}

function renderLearningDiagnostics() {
  const diagnostics = diagnoseLearning(LESSONS, progress);
  const routes = recommendLearningRoutes(LESSONS, progress);
  return `<section class="diagnostic-section" aria-labelledby="diagnostic-title">
    <div class="section-heading"><div><span class="eyebrow">REFLECTION &amp; NEXT STEPS</span><h2 id="diagnostic-title">学过之后，知道下一步补什么</h2></div><button class="secondary-button compact" data-action="path">${icon('route', 15)}查看路线详情</button></div>
    <div class="diagnostic-layout">
      <div class="diagnostic-status">
        <div class="diagnostic-stats">
          <div><strong>${diagnostics.completedCount}</strong><span>实验已完成</span></div>
          <div><strong>${diagnostics.assessedCount}</strong><span>课后已检验</span></div>
          <div><strong>${diagnostics.reviewCount}</strong><span>当前待巩固</span></div>
          <div><strong>${diagnostics.passRate === null ? '—' : `${diagnostics.passRate}%`}</strong><span>最近检验通过率</span></div>
        </div>
        <div class="weakness-panel">
          <div class="weakness-title"><strong>${diagnostics.reviewCount ? '还需要加强的地方' : diagnostics.assessedCount ? '当前检验状态' : '还没有诊断数据'}</strong><span>最近一次作答</span></div>
          ${diagnostics.weakLessons.length ? `<div class="weakness-list">${diagnostics.weakLessons.slice(0, 3).map((lesson) => {
            const assessment = progress.assessments[lesson.id];
            return `<button class="weakness-item" data-route="${lessonRoute(lesson.id, 'practice')}"><span class="weakness-mark">!</span><span><strong>${escapeHTML(lesson.title)}</strong><small>${escapeHTML(lesson.pitfalls[0] ?? '巩固练习待加强')}</small></span><span>已尝试 ${assessment.attempts} 次${icon('chevron', 13)}</span></button>`;
          }).join('')}</div>` : diagnostics.assessedCount ? `<div class="diagnostic-empty is-clear">${icon('check', 19)}<p>当前已答检验均已通过。可以用下面的变式或跨模块路线继续巩固。</p></div>` : `<div class="diagnostic-empty">${icon('book', 19)}<p>完成任一节实验和课后检验，这里就会列出具体薄弱点，而不只显示完成百分比。</p></div>`}
        </div>
      </div>
      <div class="route-grid">${renderRouteCards(routes)}</div>
    </div>
  </section>`;
}

function renderHome() {
  const routes = recommendLearningRoutes(LESSONS, progress);
  const next = getLesson(routes[0]?.targetId);
  const nextStart = routes[0]?.lessonIds[0] ?? next.id;
  const percentage = Math.round((progress.completed.size / LESSONS.length) * 100);
  return `<div class="home-view">
    <section class="home-hero">
      <div id="home-model" class="home-canvas home-model-canvas" aria-label="跟随碳粒子的六幕化学循环动画"></div>
      <div class="hero-copy">
        <h1>普通化学<br /><span>虚拟实验台</span></h1>
        <p>从微观粒子到反应平衡，先建立清楚的概念，再选择合适的模型和图像。学习、实验与练习各有独立空间。</p>
        <div class="hero-actions">
          <button class="primary-button" data-route="${lessonRoute(nextStart)}">${progress.completed.size ? '继续学习' : '从第一章开始'}${icon('arrow', 18)}</button>
          <button class="secondary-button" data-action="path">查看学习路径</button>
        </div>
      </div>
      <div class="hero-stats">
        <div><strong>${LESSONS.length}</strong><span>个完整学习单元</span></div>
        <div><strong>${MODULES.length}</strong><span>章 · 与教材一致</span></div>
        <div><strong>${experimentRecordCount()}</strong><span>条本机实验记录</span></div>
      </div>
      <div class="hero-orbit-note"><span class="live-dot"></span>跟随一颗碳粒子 · 六幕连续变形</div>
    </section>

    <section class="home-content" id="modules">
      <div class="section-heading"><div><span class="eyebrow">课程框架</span><h2>概念、计算与实验相互印证</h2></div>
        <div class="progress-summary"><span>已完成 ${progress.completed.size} / ${LESSONS.length}</span><div class="progress-track"><i style="width:${percentage}%"></i></div></div>
      </div>
      <div class="module-grid">${MODULES.map((module) => {
        const lessons = LESSONS.filter((lesson) => lesson.module === module.id);
        const done = lessons.filter((lesson) => progress.completed.has(lesson.id)).length;
        const hasLab = Boolean(getCapstoneLab(module.id));
        return `<button class="module-card" data-action="chapter-open" data-module="${module.id}" style="--module-accent:${module.accent}">
          <span class="module-card-top"><span class="module-card-id"><span class="module-emblem">${icon(module.icon, 21)}</span><span class="module-number">${module.index}</span></span>${icon('arrow', 20)}</span>
          <span class="module-english">${module.english}</span>
          <strong>${module.title}</strong><span class="module-subtitle">${module.subtitle}</span>
          <p>${module.description}</p>
          <span class="module-card-foot"><span>${lessons.length} 节 · ${hasLab ? '1 个综合实验' : '综合实验暂缺'}</span><span>${done} 节已完成</span></span>
        </button>`;
      }).join('')}</div>
      ${renderLearningDiagnostics()}
      <div class="home-bottom-grid">
        <section class="next-lesson-card"><div><span class="eyebrow">当前优先建议</span><h3>${next.title}</h3><p>${next.question}</p></div><button class="round-arrow" data-route="${lessonRoute(nextStart)}" aria-label="进入 ${next.title}">${icon('arrow')}</button></section>
        <section class="principle-card">${icon('info', 21)}<div><strong>按认知任务选择模型</strong><p>空间结构使用可旋转模型，变量关系使用坐标图；每个模型都说明近似与边界。</p></div></section>
      </div>
    </section>
  </div>`;
}

function renderLessonHeader(lesson, view) {
  const module = MODULE_MAP.get(lesson.module);
  const lessonIndex = LESSONS.findIndex((item) => item.id === lesson.id);
  const state = getExperimentState(lesson);
  const assessment = progress.assessments[lesson.id];
  return `<div class="lesson-heading">
      <div><span class="eyebrow">${module.english} · ${String(lessonIndex + 1).padStart(2, '0')}</span><h1>${lesson.title}<span>${lesson.subtitle}</span></h1></div>
      <div class="lesson-heading-actions"><span class="duration">${lesson.tags.map(escapeHTML).join(' · ')}</span>${view === 'experiment' ? `<button class="secondary-button compact" data-action="model-note">${icon('info', 15)}模型说明</button>` : ''}</div>
    </div>
    <nav class="lesson-tabs" aria-label="本节学习空间">
      ${[
        ['learn', 'book', '知识学习', '概念、推导与例题'],
        ['experiment', 'flask', '模型探究', state.runCount ? `${state.runCount} 次观察` : '预测、操作与记录'],
        ['practice', 'check', '巩固练习', assessment ? assessment.correct ? '检验已通过' : '有待巩固项' : '20 题题库 · 每次抽 6 题'],
      ].map(([id, iconName, label, note]) => `<button class="${view === id ? 'active' : ''}" data-route="${lessonRoute(lesson.id, id)}" aria-current="${view === id ? 'page' : 'false'}">${icon(iconName, 18)}<span><strong>${label}</strong><small>${note}</small></span></button>`).join('')}
    </nav>`;
}

function renderLessonPagination(lesson) {
  const index = LESSONS.findIndex((item) => item.id === lesson.id);
  const previous = LESSONS[index - 1];
  const next = LESSONS[index + 1];
  const chapterEnd = !next || next.module !== lesson.module;
  // 章末：有综合实验的章先去章末总结；暂无实验的章直接去下一章的第一课。
  const nextButton = !chapterEnd ? `<button data-route="${lessonRoute(next.id)}">${next.title} →</button>`
    : getCapstoneLab(lesson.module) ? `<button data-route="${moduleRoute(lesson.module)}">本章总结与综合实验 →</button>`
      : next ? `<button data-route="${lessonRoute(next.id)}">下一章 · ${next.title} →</button>` : '<span></span>';
  return `<nav class="lesson-pagination" aria-label="前后课程">
    ${previous ? `<button data-route="${lessonRoute(previous.id)}">← ${previous.title}</button>` : '<span></span>'}
    ${nextButton}
  </nav>`;
}

function stepStateKey(lesson, key) {
  return `${lesson.id}:${key}`;
}

function renderStepwise(lesson, key, steps, answer, answerLabel = '结论') {
  const stateKey = stepStateKey(lesson, key);
  const visible = Math.min(stepCounts.get(stateKey) ?? 1, steps.length);
  const complete = visible === steps.length;
  return `<div class="stepwise" id="stepwise-${lesson.id}-${key}">
    <ol class="stepwise-list">${steps.slice(0, visible).map((step, index) => `<li><span>${index + 1}</span><p>${escapeHTML(step)}</p></li>`).join('')}</ol>
    ${complete ? `<div class="example-answer"><strong>${answerLabel}</strong><p>${escapeHTML(answer)}</p></div>` : `<button class="secondary-button compact step-next" data-action="reveal-step" data-step-owner="${lesson.id}" data-step-key="${key}">展开第 ${visible + 1} 步${icon('arrow', 14)}</button>`}
    <div class="stepwise-footer"><span>已展开 ${visible} / ${steps.length} 步</span>${visible > 1 ? `<button class="text-button" data-action="reset-steps" data-step-owner="${lesson.id}" data-step-key="${key}">收起重看</button>` : ''}</div>
  </div>`;
}

function renderOutlineSearch() {
  return `<label class="outline-search">${icon('search', 14)}<input type="search" data-outline-search placeholder="筛选本页内容" autocomplete="off" /></label><p class="outline-search-empty" hidden>本页没有匹配的小节。</p>`;
}

function outlineKeywords(...parts) {
  return escapeHTML(parts.filter(Boolean).join(' ').toLowerCase());
}

function renderLearnView(lesson) {
  const hardSkills = [...new Set(lesson.practice.filter((question) => question.hard).map((question) => question.skill))];
  return `<div class="learn-layout">
    <article class="lesson-article">
      <section class="article-intro" id="lesson-intro"><span class="eyebrow">核心问题</span><h2>${escapeHTML(lesson.question)}</h2><p>${escapeHTML(lesson.intro)}</p></section>
      ${lesson.sections.map((section, index) => `<details class="knowledge-card" id="knowledge-${index + 1}" ${index === 0 ? 'open' : ''}>
        <summary><span class="knowledge-number">${String(index + 1).padStart(2, '0')}</span><span class="knowledge-card-title"><strong>${escapeHTML(section.title)}</strong><small>${section.paragraphs.length} 段解释 · ${section.derivation.length} 步推导</small></span>${icon('chevron', 16)}</summary>
        <div class="knowledge-card-body">
          ${section.paragraphs.map((paragraph) => `<p>${escapeHTML(paragraph)}</p>`).join('')}
          <div class="article-formula">${escapeHTML(section.formula)}</div>
          <div class="derivation-block"><div class="example-label">推导 · 按需展开</div>${renderStepwise(lesson, `derivation-${section.id}`, section.derivation, section.note, '适用边界')}</div>
        </div>
      </details>`).join('')}
      <details class="knowledge-card example-card" id="worked-example">
        <summary><span class="knowledge-number">例</span><span class="knowledge-card-title"><strong>例题 · 分步演算</strong><small>${lesson.example.steps.length} 步</small></span>${icon('chevron', 16)}</summary>
        <div class="knowledge-card-body"><p class="example-problem">${escapeHTML(lesson.example.problem)}</p>${renderStepwise(lesson, 'example', lesson.example.steps, lesson.example.answer)}</div>
      </details>
      <details class="knowledge-card example-card" id="comprehensive-example">
        <summary><span class="knowledge-number">综</span><span class="knowledge-card-title"><strong>综合例题 · 多步计算</strong><small>${lesson.comprehensive.steps.length} 步</small></span>${icon('chevron', 16)}</summary>
        <div class="knowledge-card-body"><p class="example-problem">${escapeHTML(lesson.comprehensive.problem)}</p>${renderStepwise(lesson, 'comprehensive', lesson.comprehensive.steps, lesson.comprehensive.answer)}</div>
      </details>
      <section class="pitfalls-section"><span class="eyebrow">易错点与难点</span><h2>先自己判断，再对照</h2><div>${lesson.pitfalls.map((pitfall, index) => `<p><span>${index + 1}</span>${escapeHTML(pitfall)}</p>`).join('')}</div>
        ${hardSkills.length ? `<div class="hard-points"><strong>本节难点</strong><div>${hardSkills.map((skill) => `<span>${escapeHTML(skill)}</span>`).join('')}</div><button class="text-button" data-route="${lessonRoute(lesson.id, 'practice')}">去练习里检验${icon('arrow', 14)}</button></div>` : ''}
      </section>
      <div class="article-next"><div><span class="eyebrow">学完这一节</span><h2>用模型验证，或用小测检验全章</h2><p>模型探究比较条件与读数；本章小测在整章学完后做，难度高于本节练习。</p></div><div class="article-next-actions"><button class="secondary-button" data-route="${moduleRoute(lesson.module, 'quiz')}">本章小测</button><button class="primary-button" data-route="${lessonRoute(lesson.id, 'experiment')}">模型探究${icon('arrow', 17)}</button></div></div>
      ${renderLessonPagination(lesson)}
    </article>
    <aside class="lesson-outline">
      <section><span class="eyebrow">核心关系</span><div class="outline-formula">${escapeHTML(lesson.equation)}</div></section>
      <section><span class="eyebrow">本页目录与检索</span>${renderOutlineSearch()}<div class="outline-links">${lesson.sections.map((section, index) => `<button data-outline-item data-keywords="${outlineKeywords(section.title, ...section.paragraphs, section.formula, ...section.derivation, section.note)}" data-action="scroll-knowledge" data-target="knowledge-${index + 1}"><span>${index + 1}</span>${escapeHTML(section.title)}</button>`).join('')}<button data-outline-item data-keywords="${outlineKeywords('例题', lesson.example.problem)}" data-action="scroll-knowledge" data-target="worked-example"><span>例</span>例题</button><button data-outline-item data-keywords="${outlineKeywords('综合例题', lesson.comprehensive.problem)}" data-action="scroll-knowledge" data-target="comprehensive-example"><span>综</span>综合例题</button></div></section>
      <section class="outline-boundary"><span class="eyebrow">模型边界</span><p>${escapeHTML(lesson.modelNote)}</p></section>
    </aside>
  </div>`;
}

function renderObservationLog(state, lesson) {
  if (!state.observations.length) return `<section class="observation-log empty" id="observation-log"><span class="eyebrow">观察记录</span><p>还没有运行记录。先调参数，再点击“运行并记录”；运行前模型和读数不会改变。</p></section>`;
  const latest = state.observations.at(-1);
  const savedBaseline = comparisonBaselines.get(lesson.id);
  const baseline = state.observations.find((item) => item.id === savedBaseline) ?? state.observations[0];
  const changedControls = lesson.controls.filter((control) => baseline.values[control.key] !== latest.values[control.key]);
  return `<section class="observation-log" id="observation-log"><div class="card-title"><span>运行记录 · 共 ${state.runCount} 次</span><button class="text-button" data-action="notebook">查看全部${icon('arrow', 14)}</button></div>
    <div class="observation-table"><div class="observation-row observation-header"><span>次序</span><span>参数快照</span><span>主要读数</span></div>${[...state.observations].reverse().slice(0, 5).map((observation) => `<div class="observation-row"><span>#${observation.id}</span><span>${Object.entries(observation.values).map(([key, value]) => `${escapeHTML(key)}=${escapeHTML(value)}`).join(' · ')}</span><strong>${escapeHTML(observation.result.metrics?.[0]?.value ?? '已记录')}</strong></div>`).join('')}</div>
    ${state.observations.length > 1 ? `<div class="comparison-panel"><div class="comparison-heading"><div><span class="eyebrow">模型对照</span><strong>第 ${baseline.id} 次 → 第 ${latest.id} 次</strong></div><label>对照组<select data-compare-baseline aria-label="选择对照组">${state.observations.slice(0, -1).map((item) => `<option value="${item.id}" ${item.id === baseline.id ? 'selected' : ''}>第 ${item.id} 次运行</option>`).join('')}</select></label></div>
      <p class="comparison-variables">改变的条件：${changedControls.length ? changedControls.map((control) => `<strong>${escapeHTML(control.label)}</strong>`).join('、') : '无（这是重复运行）'}</p>
      <div class="comparison-metrics">${latest.result.metrics.map((metric, index) => `<div><span>${escapeHTML(metric.label)}</span><strong>${escapeHTML(baseline.result.metrics[index]?.value ?? '—')}</strong><i>→</i><strong>${escapeHTML(metric.value)}</strong></div>`).join('')}</div>
    </div>` : '<p class="comparison-tip">再用不同条件运行一次，就能在这里选择对照组并比较读数。</p>'}
  </section>`;
}

function renderExperimentView(lesson) {
  const state = getExperimentState(lesson);
  const result = simulateLesson(lesson, state.appliedValues);
  const canRun = state.phase !== EXPERIMENT_PHASES.PREDICT;
  const dirty = hasPendingChanges(state, lesson);
  const chartMode = lesson.visualMode === 'chart';
  return `<div class="experiment-view">
    <section class="experiment-brief" id="experiment-task"><div><span class="eyebrow">本节探究任务</span><h2>${escapeHTML(lesson.task)}</h2></div><span class="visual-choice">${chartMode ? icon('kinetics', 17) : icon('atom', 17)}${chartMode ? '二维坐标图更适合观察变量关系' : '三维模型用于观察空间与粒子关系'}</span></section>
    <section class="prediction-strip" id="prediction-panel">${renderPrediction(lesson, state)}</section>
    <div class="experiment-grid">
      <div class="experiment-main">
        <section class="stage-card ${chartMode ? 'chart-stage' : 'scene-stage'} ${dirty ? 'has-pending' : ''}">
          <div class="stage-top"><span class="stage-badge"><i></i><span id="stage-run-state">${state.runCount ? `第 ${state.runCount} 次运行结果` : '初始状态 · 尚未运行'}${dirty ? ' · 有待运行设置' : ''}</span></span><span class="stage-model-name">${lesson.model.toUpperCase()} / ${chartMode ? '2D PLOT' : '3D STRUCTURE'}</span></div>
          ${chartMode ? `<div id="chart-container" class="primary-chart">${renderChart(result.curve)}</div>` : `<div id="lab-canvas" class="lesson-canvas"></div><div class="stage-reading"><span id="stage-primary-label">${escapeHTML(result.metrics[0].label)}</span><strong id="stage-primary">${escapeHTML(result.metrics[0].value)}</strong></div>`}
          <div class="stage-equation" id="stage-equation">${escapeHTML(result.equation)}</div>
          ${chartMode ? '' : `<div class="stage-help">${window.matchMedia?.('(hover: none)').matches ? '单指拖拽旋转 · 双指缩放' : '拖拽旋转 · 滚轮缩放'}</div><div class="stage-toolbar"><button class="icon-button" data-action="play" aria-label="${state.playing ? '暂停动画' : '播放动画'}">${icon(state.playing ? 'pause' : 'play', 18)}</button><button class="icon-button" data-action="reset-camera" aria-label="复位观察视角">${icon('reset', 17)}</button><span></span><span class="toolbar-label">三维结构为可旋转示意模型</span></div>`}
        </section>
        ${renderObservationLog(state, lesson)}
      </div>
      <aside class="experiment-sidebar">
        <section class="control-deck ${dirty ? 'has-pending' : ''}"><div class="deck-heading"><div><span class="eyebrow">待运行参数</span><h2>先设置条件，再运行实验</h2></div><button class="icon-button" data-action="reset" title="重置本实验" aria-label="重置本实验">${icon('reset', 17)}</button></div>
          <div class="controls-grid">${lesson.controls.map((control) => renderControl(control, state.values[control.key])).join('')}</div>
          <div class="experiment-actions"><p>${canRun ? '点击运行后才应用参数，并保存本次快照。' : '先完成上方实验预测。'}</p><button class="primary-button" data-action="run" ${canRun ? '' : 'disabled'}>${icon('flask', 18)}<span id="run-button-label">${dirty ? '运行新设置并记录' : '运行并记录'}</span></button>
            ${state.runCount && state.phase !== EXPERIMENT_PHASES.COMPLETE ? `<button class="secondary-button" data-action="complete">${icon('check', 17)}完成模型探究，去练习</button>` : ''}
            ${state.phase === EXPERIMENT_PHASES.COMPLETE ? `<button class="secondary-button" data-route="${lessonRoute(lesson.id, 'practice')}">${icon('check', 17)}进入巩固练习</button>` : ''}
          </div>
        </section>
        <section class="readout-card"><div class="card-title"><span>已运行读数</span><span class="live-dot"></span></div><div class="metrics-grid" id="metrics">${renderMetrics(result.metrics)}</div></section>
        <button class="model-note-teaser" data-action="model-note">${icon('info', 17)}<span>这个模型忽略了什么？</span>${icon('chevron', 15)}</button>
      </aside>
    </div>
  </div>`;
}

function practiceAnswer(lesson, question) {
  return getPracticeState(lesson).answers[question.id] ?? null;
}

function practiceCategory(question) {
  if (question.hard) return '难点';
  if (question.difficulty === 'advanced') return '进阶计算';
  if (question.difficulty === 'foundation') return '概念与基础';
  return '应用与迁移';
}

/**
 * 6 题全部作答后记一次检验结果，供首页诊断使用。
 * 只有「实验做过 + 本次检验答对 4 题以上」两项都满足，才把这节课记为已完成。
 * 返回本次是否刚刚达标，供调用方决定提示文案。
 */
function recordAssessment(lesson) {
  const questions = getLessonPracticeQuestions(lesson);
  const answers = questions.map((question) => practiceAnswer(lesson, question));
  if (answers.some((answer) => !answer)) return { justCompleted: false, correct: false };
  const answered = getPracticeState(lesson).answers;
  const correctCount = answers.filter((answer) => answer.correct).length;
  const previous = progress.assessments[lesson.id];
  const attempts = (previous?.attempts ?? 0) + 1;
  const correct = correctCount >= 4;
  progress.assessments[lesson.id] = {
    correct,
    attempts,
    picks: questions.map((question) => answered[question.id]?.selected ?? -1)
      .filter((index) => Number.isInteger(index) && index >= 0),
    firstTryCorrect: previous?.firstTryCorrect ?? (attempts === 1 && correct),
    updatedAt: new Date().toISOString(),
  };
  let justCompleted = false;
  const labDone = progress.experiments.has(lesson.id);
  if (correct && !progress.completed.has(lesson.id) && labDone) {
    progress.completed.add(lesson.id);
    justCompleted = true;
  }
  saveProgress(progress);
  return { justCompleted, correct, labDone };
}

function renderPracticeView(lesson) {
  const state = getPracticeState(lesson);
  const questions = getLessonPracticeQuestions(lesson);
  const question = questions[state.index];
  const answer = practiceAnswer(lesson, question);
  const answeredQuestions = questions.filter((item) => practiceAnswer(lesson, item));
  const correctCount = answeredQuestions.filter((item) => practiceAnswer(lesson, item).correct).length;
  return `<div class="practice-layout">
    <section class="practice-main">
      <div class="practice-heading" id="practice-${question.id}"><div><span class="eyebrow">${practiceCategory(question)}</span><h2>${escapeHTML(question.skill)}</h2></div><span>第 ${state.index + 1} / ${questions.length} 题</span></div>
      <article class="practice-question"><h1>${escapeHTML(question.prompt)}</h1>
        <div class="practice-options">${question.options.map((option, index) => {
          const selected = answer?.selected === index;
          const correct = answer && index === question.answer;
          const wrong = selected && !answer.correct;
          return `<button data-practice-choice="${index}" data-question-id="${question.id}" class="${selected ? 'selected' : ''} ${correct ? 'correct' : ''} ${wrong ? 'wrong' : ''}" ${answer ? 'disabled' : ''}><span>${String.fromCharCode(65 + index)}</span><p>${escapeHTML(option)}</p>${correct ? icon('check', 18) : ''}</button>`;
        }).join('')}</div>
        ${answer ? `<div class="practice-feedback ${answer.correct ? 'is-correct' : ''}" role="status"><strong>${answer.correct ? '回答正确' : `需要加强：${escapeHTML(question.skill)}`}</strong><p>${escapeHTML(question.why)}</p><button class="text-button" data-action="practice-retry" data-question-id="${question.id}">重新作答</button></div>` : '<p class="practice-hint">先独立作出判断，再查看解析。答错不会阻止你继续。</p>'}
      </article>
      <div class="practice-navigation"><button class="secondary-button" data-action="practice-previous" ${state.index === 0 ? 'disabled' : ''}>上一题</button>${state.index < questions.length - 1 ? `<button class="primary-button" data-action="practice-next">下一题${icon('arrow', 16)}</button>` : `<button class="primary-button" data-route="${moduleRoute(lesson.module, 'quiz')}">去做本章小测${icon('check', 16)}</button>`}</div>
    </section>
    <aside class="practice-sidebar">
      <section class="practice-progress"><span class="eyebrow">本次练习</span><div><strong>${correctCount}</strong><span>/ ${questions.length} 题正确</span></div><div class="progress-track"><i style="width:${(answeredQuestions.length / questions.length) * 100}%"></i></div><p>本节题库 ${lesson.practice.length} 题，每次进入随机抽 ${questions.length} 题，同一次打开内不换题、不重排。作答结果计入首页诊断。</p></section>
      <section class="question-navigator"><span class="eyebrow">题目导航</span>${questions.map((item, index) => {
        const itemAnswer = practiceAnswer(lesson, item);
        return `<button class="${state.index === index ? 'active' : ''} ${itemAnswer ? itemAnswer.correct ? 'correct' : 'wrong' : ''}" data-action="practice-goto" data-index="${index}"><span>${index + 1}</span><div><strong>${practiceCategory(item)}</strong><small>${escapeHTML(item.skill)}</small></div></button>`;
      }).join('')}</section>
      <section class="practice-method"><span class="eyebrow">怎样使用练习</span><p>先解释自己为什么选它，再看解析。标“难点”的题对应本节最容易错的地方；错在同一知识点就回到学习页对应小节重读推导。</p><button class="text-button" data-route="${lessonRoute(lesson.id)}">返回知识讲解${icon('arrow', 14)}</button></section>
    </aside>
  </div>`;
}

function renderLesson(lesson, view) {
  const module = MODULE_MAP.get(lesson.module);
  return `<div class="lesson-view view-${view}" style="--module-accent:${module.accent}">${renderLessonHeader(lesson, view)}
    ${view === 'experiment' ? renderExperimentView(lesson) : view === 'practice' ? renderPracticeView(lesson) : renderLearnView(lesson)}
  </div>`;
}

function getQuizState(module) {
  if (!quizStates.has(module.id)) quizStates.set(module.id, { answers: {}, submitted: false });
  return quizStates.get(module.id);
}

function quizCorrect(question, selected) {
  if (question.type === 'multi') {
    return [...(selected ?? [])].sort((a, b) => a - b).join(',') === question.answer.join(',');
  }
  if (question.type === 'numeric') {
    const value = Number(selected);
    if (!Number.isFinite(value)) return false;
    return Math.abs(value - question.answer.value) <= Math.abs(question.answer.value) * (question.answer.tolerance ?? 0.02);
  }
  return selected === question.answer;
}

function quizAnswerText(question) {
  if (question.type === 'numeric') return `${question.answer.value}${question.answer.unit ? ` ${question.answer.unit}` : ''}`;
  return (Array.isArray(question.answer) ? question.answer : [question.answer]).map((index) => String.fromCharCode(65 + index)).join('、');
}

function renderChapterQuiz(module) {
  const questions = getChapterQuiz(module.id);
  const state = getQuizState(module);
  const lessons = LESSONS.filter((lesson) => lesson.module === module.id);
  const correctCount = questions.filter((question) => quizCorrect(question, state.answers[question.id])).length;
  return `<div class="quiz-view">
    <header class="quiz-header"><span class="eyebrow">第 ${module.index} 章 · ${escapeHTML(module.title)}</span><h1>本章小测</h1>
      <p>覆盖本章 ${lessons.length} 节，难度高于节内练习：多选概念辨析与多步计算混合。全部作答后提交，逐题给出解析。</p>
      <div class="quiz-meta"><span>${questions.length} 题</span><span>多选 ${questions.filter((question) => question.type === 'multi').length} 题</span><span>计算 ${questions.filter((question) => question.type === 'numeric').length} 题</span></div></header>
    ${questions.map((question, index) => {
      const selected = state.answers[question.id];
      const correct = state.submitted ? quizCorrect(question, selected) : null;
      return `<section class="quiz-question ${state.submitted ? (correct ? 'is-correct' : 'is-wrong') : ''}" id="quiz-${question.id}">
        <div class="quiz-question-head"><span>${index + 1}</span><strong>${question.type === 'multi' ? '多选' : question.type === 'numeric' ? '计算' : '单选'}</strong></div>
        <p class="quiz-stem">${escapeHTML(question.stem)}</p>
        ${question.options ? `<div class="quiz-options">${question.options.map((option, optionIndex) => {
          const isSelected = Array.isArray(selected) ? selected.includes(optionIndex) : selected === optionIndex;
          const isKey = state.submitted && (Array.isArray(question.answer) ? question.answer : [question.answer]).includes(optionIndex);
          return `<button class="${isSelected ? 'selected' : ''} ${isKey ? 'correct' : ''}" data-quiz-choice="${optionIndex}" data-question-id="${question.id}" ${state.submitted ? 'disabled' : ''}><span>${String.fromCharCode(65 + optionIndex)}</span><p>${escapeHTML(option)}</p></button>`;
        }).join('')}</div>` : `<label class="quiz-numeric"><input type="number" step="any" data-quiz-numeric="${question.id}" value="${selected ?? ''}" placeholder="填入数值${question.answer.unit ? `（${escapeHTML(question.answer.unit)}）` : ''}" ${state.submitted ? 'disabled' : ''} /></label>`}
        ${state.submitted ? `<div class="quiz-feedback ${correct ? 'is-correct' : ''}"><strong>${correct ? '正确' : `正确答案：${quizAnswerText(question)}`}</strong><p>${escapeHTML(question.why)}</p></div>` : ''}
      </section>`;
    }).join('')}
    <div class="quiz-actions">
      ${state.submitted ? `<div class="quiz-score"><strong>${correctCount} / ${questions.length}</strong><span>题正确</span></div><button class="secondary-button" data-action="quiz-retry">重做本测</button>` : `<button class="primary-button" data-action="quiz-submit">提交并查看解析${icon('check', 17)}</button>`}
      ${lessons.length ? `<button class="text-button" data-route="${lessonRoute(lessons[0].id)}">回到本章第一节</button>` : `<button class="text-button" data-route="${moduleRoute(module.id)}">回到本章实验</button>`}
    </div>
  </div>`;
}

function renderModulePage(module, view) {
  if (view === 'quiz') return renderChapterQuiz(module);
  const lab = getCapstoneLab(module.id);
  // 教材里只有部分章配了综合实验；地址栏直接输入其他章的实验地址时回到该章第一课。
  if (!lab) return renderLesson(LESSONS.find((lesson) => lesson.module === module.id), 'learn');
  const lessons = LESSONS.filter((lesson) => lesson.module === module.id);
  const state = getCapstoneState(lab);
  return view === 'lab'
    ? renderCapstoneLab(lab, module, state, (moduleId) => progress.capstoneLabs[moduleId] ?? null)
    : renderCapstoneSummary(lab, module, lessons, state, lessonRoute);
}

function disposeScene() {
  if (sceneFrame) cancelAnimationFrame(sceneFrame);
  sceneFrame = null;
  labScene?.dispose();
  labScene = null;
  homeJourney?.destroy();
  homeJourney = null;
  modalParticles?.destroy();
  modalParticles = null;
}

function mountScene() {
  const homeContainer = document.querySelector('#home-model');
  if (homeContainer) {
    homeJourney = new CarbonJourneyField(homeContainer);
    return;
  }
  const container = document.querySelector('#lab-canvas');
  if (!container || !currentLesson) return;
  try {
    labScene = new LabScene(container);
    const state = getExperimentState(currentLesson);
    labScene.setExperiment(currentLesson, simulateLesson(currentLesson, state.appliedValues), state);
  } catch (error) {
    console.error('WebGL 初始化失败：', error);
    container.innerHTML = `<div class="webgl-fallback">${icon('atom', 48)}<strong>当前设备未能启动 3D 场景</strong><p>课程、计算、曲线与实验记录仍可使用。请尝试启用浏览器硬件加速后刷新。</p></div>`;
  }
}

function syncAchievements() {
  const satisfied = evaluateAchievements(progress);
  const unlocked = progress.achievements.unlocked;
  const fresh = satisfied.filter((id) => !unlocked[id]);
  if (!fresh.length) return [];
  for (const id of fresh) unlocked[id] = new Date().toISOString();
  saveProgress(progress);
  return fresh;
}

function announceAchievements(ids) {
  for (const id of ids) {
    if (!achievementQueue.includes(id)) achievementQueue.push(id);
  }
}

function formatClock(seconds) {
  const mins = Math.floor(seconds / 60);
  return `${String(mins).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function examPaperFor(session) {
  return buildPaper(session.seed, FINAL_EXAM_BANK);
}

function finalizeExamSession() {
  const session = progress.exam.session;
  if (!session || session.submittedAt) return;
  const submitted = submitExamSession(session, examPaperFor(session));
  progress.exam.session = submitted;
  progress.exam.best = Math.max(progress.exam.best ?? 0, submitted.results.score);
  progress.exam.attempts = [...progress.exam.attempts, { score: submitted.results.score, at: submitted.submittedAt }];
  saveProgress(progress);
  announceAchievements(syncAchievements());
  renderApp();
}

function examResultFor(session, questionId) {
  return session.results?.perQuestion?.find((item) => item.id === questionId) ?? null;
}

function examAnswerText(entry) {
  if (entry.type === 'multi') return (Array.isArray(entry.answer) ? entry.answer : []).map((index) => String.fromCharCode(65 + index)).join('、');
  if (entry.type === 'single') return String.fromCharCode(65 + entry.answer);
  if (entry.type === 'order') return entry.answer.map((index) => entry.items[index]).join(' > ');
  return `${entry.answer}${entry.unit ? ` ${entry.unit}` : ''}`;
}

function renderExamQuestionBody(question, session) {
  const value = session.answers[question.id];
  const disabled = session.submittedAt ? 'disabled' : '';
  if (question.type === 'single' || question.type === 'multi') {
    return `<div class="quiz-options">${question.options.map((option, optionIndex) => {
      const isSelected = question.type === 'multi' ? Array.isArray(value) && value.includes(optionIndex) : value === optionIndex;
      return `<button class="${isSelected ? 'selected' : ''}" data-exam-choice="${optionIndex}" data-exam-question="${question.id}" data-exam-multi="${question.type === 'multi'}" ${disabled}><span>${String.fromCharCode(65 + optionIndex)}</span><p>${escapeHTML(option)}</p></button>`;
    }).join('')}</div>`;
  }
  if (question.type === 'order') {
    return `<div class="exam-order">${question.items.map((item, itemIndex) => {
      const rank = Array.isArray(value) ? value.indexOf(itemIndex) + 1 : 0;
      return `<label><span>${escapeHTML(item)}</span><select data-exam-order="${question.id}" data-exam-item="${itemIndex}" ${disabled}><option value="0">—</option>${question.items.map((_, slot) => `<option value="${slot + 1}" ${rank === slot + 1 ? 'selected' : ''}>第 ${slot + 1} 位</option>`).join('')}</select></label>`;
    }).join('')}</div>`;
  }
  return `<label class="quiz-numeric"><input type="number" step="any" data-exam-number="${question.id}" value="${escapeHTML(value ?? '')}" placeholder="填入数值${question.unit ? `（${escapeHTML(question.unit)}）` : ''}" ${disabled} /></label>`;
}

function renderExamFeedback(session, question) {
  if (!session.submittedAt) return '';
  if (question.type === 'calc') {
    return question.parts.map((part) => {
      const entry = examResultFor(session, part.id);
      return `<div class="quiz-feedback ${entry?.correct ? 'is-correct' : ''}"><strong>${entry?.correct ? `正确 +${part.points}` : `不得分 · 参考：${part.answer}${part.unit ? ` ${part.unit}` : ''}`}</strong>${entry?.correct ? '' : `<p>${escapeHTML(part.explanation)}</p>`}</div>`;
    }).join('');
  }
  const entry = examResultFor(session, question.id);
  if (entry?.correct) return `<div class="quiz-feedback is-correct"><strong>正确 +${question.points}</strong></div>`;
  return `<div class="quiz-feedback"><strong>不得分 · 参考：${escapeHTML(examAnswerText(entry))}</strong><p>${escapeHTML(question.explanation)}</p></div>`;
}

function renderExamPage() {
  const session = progress.exam.session;
  if (session && !session.submittedAt && examRemainingSeconds(session) <= 0) finalizeExamSession();
  const active = progress.exam.session;
  if (!active) {
    const unlockedChapters = ACHIEVEMENTS.filter((item) => item.category === 'chapter' && progress.achievements.unlocked[item.id]).length;
    const chapterTotal = chapterAchievementIds().length;
    const gateOpen = allChapterAchievementsUnlocked(progress);
    return `<div class="quiz-view exam-intro"><header class="quiz-header"><span class="eyebrow">FINAL EXAM</span><h1>终极考题</h1>
      <p>集齐全部章节成就后开放。两小时限时，交卷或超时自动判分；每次开卷从题库随机抽题，题型与难度照课堂测验真卷：选择（含多选）、填空、计算大题。错题为逐题解析。</p>
      <div class="quiz-meta"><span>题库 ${FINAL_EXAM_BANK.length} 题轮换</span><span>限时 120 分钟</span><span>历史最佳 ${progress.exam.best ?? '—'} 分</span></div></header>
      ${gateOpen ? `<div class="exam-gate is-open">${icon('check', 20)}<div><strong>入场资格已具备</strong><p>${chapterTotal} 枚章节成就全部点亮。开卷后计时立即开始，中途关页面计时不暂停。</p></div><button class="primary-button" data-action="exam-start">开卷${icon('arrow', 16)}</button></div>` : `<div class="exam-gate">${icon('notebook', 20)}<div><strong>还差 ${chapterTotal - unlockedChapters} 个章节成就</strong><p>每章读完全部课程并通过本章小测，点亮该章成就；${chapterTotal} 枚集齐后这里会开出考卷。</p></div><button class="secondary-button" data-route="/achievements">查看成就墙</button></div>`}
      ${progress.exam.attempts.length ? `<section class="exam-history"><div class="card-title"><span>历次成绩</span><span>最佳 ${progress.exam.best} 分</span></div><ol>${[...progress.exam.attempts].reverse().slice(0, 8).map((attempt) => `<li><strong>${attempt.score}</strong><time>${new Date(attempt.at).toLocaleString('zh-CN')}</time></li>`).join('')}</ol></section>` : ''}
    </div>`;
  }
  const paper = examPaperFor(active);
  if (active.submittedAt) {
    const results = active.results;
    return `<div class="quiz-view exam-result"><header class="quiz-header"><span class="eyebrow">FINAL EXAM · 已交卷</span><h1>总分 ${results.score} / 100</h1>
      <p>${results.score >= 90 ? '顶尖水平。这份卷子配得上你的分数。' : results.score >= 80 ? '优秀。错题解析里藏着最后那几分。' : results.score >= 60 ? '及格。把错题的解析读完，再开一场。' : '不及格不代表学完，代表还没学透。逐题看解析。'}</p>
      <div class="quiz-meta"><span>得分 ${results.earned} / ${results.total}</span><span>用时 ${formatClock(Math.min(EXAM_SECONDS, Math.round((new Date(active.submittedAt).getTime() - new Date(active.startedAt).getTime()) / 1000)))}</span><span>历史最佳 ${progress.exam.best} 分</span></div></header>
      ${paper.sections.map((section) => `<section class="exam-section"><h2>${section.title}</h2>${section.questions.map((question, index) => renderExamQuestionCard(question, active, index)).join('')}</section>`).join('')}
      <div class="quiz-actions"><button class="primary-button" data-action="exam-retry">再开一场（重新抽题）${icon('reset', 16)}</button><button class="secondary-button" data-route="/achievements">回成就墙</button></div>
    </div>`;
  }
  return `<div class="quiz-view exam-running"><header class="quiz-header"><span class="eyebrow">FINAL EXAM · 计时中</span><h1>终极考题</h1>
    <p>多选漏选错选均不得分；计算大题分小问给分。可以留空交卷。</p>
    <div class="quiz-meta"><span class="exam-countdown-wrap">${icon('pause', 15)}<strong id="exam-countdown">${formatClock(examRemainingSeconds(active))}</strong></span><span>卷号 #${active.seed % 100000}</span><span>超时自动交卷</span></div></header>
    ${paper.sections.map((section) => `<section class="exam-section"><h2>${section.title}</h2>${section.questions.map((question, index) => renderExamQuestionCard(question, active, index)).join('')}</section>`).join('')}
    <div class="quiz-actions"><button class="primary-button" data-action="exam-submit">交卷${icon('check', 17)}</button></div>
  </div>`;
}

function renderExamQuestionCard(question, session, index) {
  const number = `${index + 1}`;
  if (question.type === 'calc') {
    return `<section class="quiz-question exam-question"><div class="quiz-question-head"><span>${number}</span><strong>计算 · ${question.parts.reduce((sum, part) => sum + part.points, 0)} 分</strong></div>
      <p class="quiz-stem">${escapeHTML(question.prompt)}</p>
      ${question.parts.map((part) => {
        const entry = session.submittedAt ? examResultFor(session, part.id) : null;
        return `<div class="exam-part ${entry ? (entry.correct ? 'is-correct' : 'is-wrong') : ''}"><label>${escapeHTML(part.label)}</label><input type="number" step="any" data-exam-number="${part.id}" value="${escapeHTML(session.answers[part.id] ?? '')}" placeholder="${part.unit ? escapeHTML(part.unit) : '数值'}" ${session.submittedAt ? 'disabled' : ''} />${entry && !entry.correct ? `<div class="quiz-feedback"><strong>参考：${part.answer}${part.unit ? ` ${part.unit}` : ''}</strong><p>${escapeHTML(part.explanation)}</p></div>` : entry ? `<div class="quiz-feedback is-correct"><strong>正确 +${part.points}</strong></div>` : ''}</div>`;
      }).join('')}
    </section>`;
  }
  const entry = session.submittedAt ? examResultFor(session, question.id) : null;
  return `<section class="quiz-question exam-question ${entry ? (entry.correct ? 'is-correct' : 'is-wrong') : ''}"><div class="quiz-question-head"><span>${number}</span><strong>${question.type === 'multi' ? '多选' : question.type === 'order' ? '排序' : question.type === 'single' ? '单选' : '填空'} · ${question.points} 分</strong></div>
    <p class="quiz-stem">${escapeHTML(question.prompt)}</p>
    ${renderExamQuestionBody(question, session)}
    ${renderExamFeedback(session, question)}
  </section>`;
}

function renderAchievementsPage() {
  const unlocked = progress.achievements.unlocked;
  const groups = [
    ['chapter', '章节成就', `每章课程读完并通过本章小测，点亮一枚。${chapterAchievementIds().length} 枚集齐开放终极考题。`],
    ['quirk', '隐藏成就', '触发之前不会告诉你是什么——做实验时留意那些意想不到的时刻。'],
    ['exam', '终极考题成就', '按终极考题的总分解锁。'],
  ];
  return `<div class="achievements-view"><header class="quiz-header"><span class="eyebrow">ACHIEVEMENTS</span><h1>成就墙</h1>
    <p>已解锁 ${Object.keys(unlocked).length} / ${ACHIEVEMENTS.length}。进度只存在本机，清缓存会一起清掉。</p></header>
    ${groups.map(([category, title, note]) => `<section class="achievement-group"><div class="card-title"><span>${title}</span><span>${ACHIEVEMENTS.filter((item) => item.category === category && unlocked[item.id]).length} / ${ACHIEVEMENTS.filter((item) => item.category === category).length}</span></div><p class="achievement-note">${note}</p>
      <div class="achievement-grid">${ACHIEVEMENTS.filter((item) => item.category === category).map((item) => {
        const at = unlocked[item.id];
        if (category === 'quirk' && !at) {
          return `<button class="achievement-card achievement-hidden" data-action="achievement-open" data-achievement="${item.id}"><span class="achievement-q">？</span><strong>？？？</strong><p>点开看看线索</p><span class="achievement-locked">未解锁</span></button>`;
        }
        return `<button class="achievement-card ${at ? 'is-unlocked' : ''}" data-action="achievement-open" data-achievement="${item.id}">${icon(item.icon, 18)}<strong>${escapeHTML(item.name)}</strong><p>${escapeHTML(at ? item.detail : item.hint)}</p>${at ? `<time>${new Date(at).toLocaleDateString('zh-CN')}</time>` : '<span class="achievement-locked">未解锁</span>'}</button>`;
      }).join('')}</div></section>`).join('')}
    <section class="achievement-group"><div class="card-title"><span>终极考题</span><span>${allChapterAchievementsUnlocked(progress) ? '已开放' : '未开放'}</span></div>
      <div class="exam-gate ${allChapterAchievementsUnlocked(progress) ? 'is-open' : ''}">${icon('flask', 20)}<div><strong>${allChapterAchievementsUnlocked(progress) ? `随时可以开卷 · 历史最佳 ${progress.exam.best ?? '—'} 分` : '章节成就集齐后开放'}</strong><p>两小时限时、随机抽题、错题带解析。</p></div><button class="${allChapterAchievementsUnlocked(progress) ? 'primary-button' : 'secondary-button'}" data-route="/exam">${allChapterAchievementsUnlocked(progress) ? '进入考场' : '查看考场'}</button></div>
    </section>
  </div>`;
}

function renderApp(options = {}) {
  const previousScroll = options.preserveScroll ? document.querySelector('#main-content')?.scrollTop ?? 0 : 0;
  disposeScene();
  const page = pageFromHash();
  const routeChanged = lastRenderedHash !== window.location.hash;
  currentLesson = page.name === 'lesson' ? getLesson(page.lessonId) : null;
  currentModule = page.name === 'module' ? MODULE_MAP.get(page.moduleId) : null;
  currentView = currentLesson || currentModule ? page.view : 'learn';
  if (routeChanged && currentLesson && currentView === 'practice') {
    practiceStates.set(currentLesson.id, createPracticeState(currentLesson, practiceStates.get(currentLesson.id)));
  }
  lastRenderedHash = window.location.hash;
  const content = page.name === 'achievements' || page.name === 'exam'
    ? (page.name === 'achievements' ? renderAchievementsPage() : renderExamPage())
    : currentLesson
      ? renderLesson(currentLesson, currentView)
      : currentModule ? renderModulePage(currentModule, currentView) : renderHome();
  root.innerHTML = `<div class="app-shell">${renderSidebar()}<div class="app-body">${renderTopbar()}<main id="main-content">${content}</main></div><div id="overlay-root"></div><div id="toast" class="toast" role="status"></div></div>`;
  mountScene();
  document.querySelector('#main-content')?.scrollTo(0, options.preserveScroll ? previousScroll : 0);
  if (pendingScrollTarget) {
    const targetId = pendingScrollTarget;
    pendingScrollTarget = null;
    window.requestAnimationFrame(() => document.querySelector(`#${targetId}`)?.scrollIntoView({ block: 'start' }));
  }
  window.__chemlabBootReady?.();
  window.requestAnimationFrame(() => {
    if (routeChanged && currentModule && currentView === 'lab' && !seenLabGuides.has(currentModule.id)) openLabGuide();
    presentNextAchievement();
  });
}

function currentResult() {
  if (!currentLesson) return null;
  return simulateLesson(currentLesson, getExperimentState(currentLesson).values);
}

function updatePendingExperimentUI() {
  if (!currentLesson || currentView !== 'experiment') return;
  const state = getExperimentState(currentLesson);
  const dirty = hasPendingChanges(state, currentLesson);
  document.querySelector('.control-deck')?.classList.toggle('has-pending', dirty);
  document.querySelector('.stage-card')?.classList.toggle('has-pending', dirty);
  const label = document.querySelector('#run-button-label');
  if (label) label.textContent = dirty ? '运行新设置并记录' : '运行并记录';
  const stageState = document.querySelector('#stage-run-state');
  if (stageState) stageState.textContent = `${state.runCount ? `第 ${state.runCount} 次运行结果` : '初始状态 · 尚未运行'}${dirty ? ' · 有待运行设置' : ''}`;
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2600);
}

function closeModal() {
  modalParticles?.destroy();
  modalParticles = null;
  const overlay = document.querySelector('#overlay-root');
  if (overlay) overlay.innerHTML = '';
  window.requestAnimationFrame(presentNextAchievement);
}

function replaceModal(html) {
  modalParticles?.destroy();
  modalParticles = null;
  document.querySelector('#overlay-root').innerHTML = html;
}

function mountModalParticles(theme, achievementId = null) {
  const container = document.querySelector('[data-modal-particles]');
  if (container) modalParticles = new ChemicalParticleField(container, { theme, achievement: Boolean(achievementId), achievementId });
}

function chapterProgress(module) {
  const lessons = LESSONS.filter((lesson) => lesson.module === module.id);
  const lab = getCapstoneLab(module.id);
  const labState = lab ? getCapstoneState(lab) : null;
  const done = lessons.filter((lesson) => progress.completed.has(lesson.id)).length;
  const quizAvailable = getChapterQuiz(module.id).length > 0;
  const quizPassed = (progress.quizScores[module.id] ?? 0) >= 60;
  const total = lessons.length + (quizAvailable ? 1 : 0) + (lab?.stages.length ?? 0);
  const completed = done + (quizAvailable && quizPassed ? 1 : 0) + (labState?.completedStages.length ?? 0);
  return { lessons, lab, labState, done, quizAvailable, quizPassed, percentage: total ? Math.round(completed / total * 100) : 0 };
}

function chapterContinueRoute(module) {
  const { lessons, lab, quizAvailable, quizPassed } = chapterProgress(module);
  const nextLesson = lessons.find((lesson) => !progress.completed.has(lesson.id));
  if (nextLesson) return lessonRoute(nextLesson.id);
  if (quizAvailable && !quizPassed) return moduleRoute(module.id, 'quiz');
  if (lab) return moduleRoute(module.id, chapterProgress(module).percentage === 100 ? 'summary' : 'lab');
  return lessonRoute(lessons[0].id, 'practice');
}

function openChapterProgress(moduleId) {
  const module = MODULE_MAP.get(moduleId);
  if (!module) return;
  const { lessons, lab, labState, done, quizAvailable, quizPassed, percentage } = chapterProgress(module);
  const nextLesson = lessons.find((lesson) => !progress.completed.has(lesson.id));
  const status = percentage === 100 ? '本章已经完成，随时可以回来重做实验。'
    : nextLesson ? `下一课：${nextLesson.title}`
      : quizAvailable && !quizPassed ? '课程读完了，接下来通过本章小测。'
        : labState?.completedStages.length ? `实验已完成 ${labState.completedStages.length} 个阶段，接着上次的位置继续。`
          : lab ? `${lessons.length ? '课程' : '实验'}准备好了，接下来亲手完成本章实验。` : '从本章内容继续。';
  replaceModal(modalShell(`第 ${module.index} 章 · ${module.title}`, `
    <div class="chapter-particle-visual" data-modal-particles><span>${module.english}</span><strong>${module.subtitle}</strong></div>
    <div class="chapter-progress-body">
      <div class="chapter-progress-ring" style="--chapter-progress:${percentage * 3.6}deg"><div><strong>${percentage}<small>%</small></strong><span>本章进度</span></div></div>
      <div class="chapter-progress-copy"><span class="eyebrow">你的学习位置</span><h3>${escapeHTML(status)}</h3><p>${escapeHTML(module.description)}</p></div>
    </div>
    <div class="chapter-progress-stats">
      <div><span>课程</span><strong>${lessons.length ? `${done} / ${lessons.length}` : '实验专章'}</strong><small>${lessons.length ? '已读完 / 总课数' : '本章以实验学习为主'}</small></div>
      <div><span>本章小测</span><strong>${quizAvailable ? `${progress.quizScores[module.id] ?? '—'}${progress.quizScores[module.id] != null ? ' 分' : ''}` : '—'}</strong><small>${quizAvailable ? quizPassed ? '已经通过' : '60 分通过' : '无独立小测'}</small></div>
      <div><span>综合实验</span><strong>${labState?.completedStages.length ?? 0} / ${lab?.stages.length ?? 0}</strong><small>${labState?.reportResults ? `报告 ${labState.reportResults.score} 分` : '按实际完成阶段计算'}</small></div>
    </div>
    <div class="chapter-modal-actions">
      <button class="primary-button" data-route="${chapterContinueRoute(module)}">${!lessons.length && lab ? (percentage ? '继续实验' : '开始实验') : percentage ? '继续学习' : '开始学习'}${icon('arrow', 17)}</button>
      <button class="secondary-button" data-action="chapter-reset-confirm" data-module="${module.id}">${icon('reset', 16)}重新开始</button>
      ${lab ? `<button class="secondary-button" data-route="${moduleRoute(module.id, 'lab')}">${icon('flask', 16)}前往实验</button>` : ''}
    </div>`, 'chapter-progress-modal'));
  mountModalParticles(module.id);
}

function openChapterReset(moduleId) {
  const module = MODULE_MAP.get(moduleId);
  if (!module) return;
  replaceModal(modalShell('重新开始这一章？', `
    <div class="chapter-reset-warning">${icon('info', 25)}<div><h3>只清空「${escapeHTML(module.title)}」</h3><p>本章的课程完成记录、练习、小测、模型记录和综合实验报告都会重新开始。其他章节、已解锁成就和终极考题成绩不受影响。</p></div></div>
    <div class="chapter-modal-actions"><button class="danger-button" data-action="chapter-reset" data-module="${module.id}">确认清空并从本章开始</button><button class="secondary-button" data-action="chapter-open" data-module="${module.id}">保留进度，返回</button></div>`, 'chapter-progress-modal chapter-reset-modal'));
}

function resetChapter(moduleId) {
  const module = MODULE_MAP.get(moduleId);
  if (!module) return;
  const lessons = LESSONS.filter((lesson) => lesson.module === moduleId);
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  for (const id of lessonIds) {
    progress.completed.delete(id);
    delete progress.assessments[id];
    experimentStates.delete(id);
    practiceStates.delete(id);
  }
  progress.records = progress.records.filter((record) => !lessonIds.has(record.lessonId));
  delete progress.quizScores[moduleId];
  delete progress.capstoneLabs[moduleId];
  quizStates.delete(moduleId);
  capstoneStates.delete(moduleId);
  resetLabBench(moduleId);
  saveProgress(progress);
  const route = lessons.length ? lessonRoute(lessons[0].id) : moduleRoute(moduleId, 'lab');
  closeModal();
  go(route);
}

function openLabGuide() {
  if (!currentModule) return;
  seenLabGuides.add(currentModule.id);
  replaceModal(modalShell('第一次来这个实验台？', `
    <div class="lab-guide-intro"><span class="guide-flask">${icon('flask', 32)}</span><div><h3>器材不会替你做实验</h3><p>取什么、倒多少、什么时候停，都由你决定。数据、失误和偏差会照实留下。</p></div></div>
    <ol class="lab-guide-steps">
      <li><span>1</span><div><strong>把器材拿出来</strong><p>从器材架拖到台面；触屏也可以轻点器材。架上不是工序按钮，拿出来以后才会出现在台面。</p></div></li>
      <li><span>2</span><div><strong>让器材真正接触</strong><p>把源容器拖到目标容器上建立连接，再按住源容器倾倒，松手就停。药匙、玻璃棒、火柴等也要碰到对应器材。</p></div></li>
      <li><span>3</span><div><strong>自己看读数</strong><p>看台面顶部的读数条和下方原始数据。刻度、温度、质量和体积随操作变化，不会自动替你记录。</p></div></li>
      <li><span>4</span><div><strong>按任务完成每一步</strong><p>右侧说明本阶段要取得的数据。可以返回补做或重做；错误操作不会偷偷被改成正确结果。</p></div></li>
      <li><span>5</span><div><strong>保存数据，再写报告</strong><p>数据齐全后点“完成本阶段并保存数据”。全部阶段结束后，用自己的原始数据填写并提交实验报告。</p></div></li>
    </ol>
    <div class="modal-callout">${icon('info', 19)}<p>实验记录会自动保存在本机。忘记操作时，随时点实验标题右边的“实验台怎么用”再看。</p></div>
    <button class="primary-button guide-start" data-modal-close="button">知道了，开始动手${icon('arrow', 17)}</button>`, 'lab-guide-modal'));
}

function openTestReset() {
  replaceModal(modalShell('清零空白测试', `
    <div class="chapter-reset-warning">${icon('reset', 28)}<h3>把测试记录全部清空？</h3><p>只会清除空白测试模式里的课程、实验、成就和考题记录，不会碰正式学习进度。清空后从第一章重新开始。</p></div>
    <div class="modal-actions"><button class="secondary-button" data-modal-close="button">继续当前测试</button><button class="primary-button" data-action="test-reset-confirm">清空并重新开始</button></div>`, 'chapter-reset-modal'));
}

function openAchievement(achievementId, celebration = false) {
  const item = ACHIEVEMENTS.find((entry) => entry.id === achievementId);
  if (!item) return;
  const at = progress.achievements.unlocked[item.id];
  const concealed = item.category === 'quirk' && !at;
  replaceModal(modalShell(celebration ? '新成就解锁' : concealed ? '隐藏成就线索' : '成就详情', `
    <div class="achievement-particle-visual ${celebration ? 'is-celebration' : ''}" data-modal-particles>
      <span class="achievement-burst"></span><div class="achievement-medal">${concealed ? '<strong>?</strong>' : icon(item.icon, 36)}</div>
      <span class="achievement-visual-label">${celebration ? 'ACHIEVEMENT UNLOCKED' : at ? '已点亮' : '尚未点亮'}</span>
    </div>
    <div class="achievement-detail-copy"><span class="eyebrow">${item.category === 'chapter' ? '章节成就' : item.category === 'exam' ? '终极考题成就' : '隐藏成就'}</span><h3>${escapeHTML(concealed ? '？？？' : item.name)}</h3><p>${escapeHTML(concealed ? item.hint : at || celebration ? item.detail : item.hint)}</p>
      ${at ? `<time>${icon('check', 14)}解锁于 ${new Date(at).toLocaleString('zh-CN')}</time>` : '<span class="achievement-locked">继续学习和实验，满足条件后会自动点亮</span>'}
    </div>
    <button class="primary-button achievement-detail-close" data-modal-close="button">${celebration ? '收下这枚成就' : '知道了'}${icon('arrow', 16)}</button>`, `achievement-modal ${celebration ? 'is-new' : ''}`));
  mountModalParticles(item.id.startsWith('chapter-') ? item.id.slice(8) : 'achievement', item.id);
}

function presentNextAchievement() {
  const overlay = document.querySelector('#overlay-root');
  if (!achievementQueue.length || !overlay || overlay.children.length) return;
  openAchievement(achievementQueue.shift(), true);
}

function openModelNote() {
  if (!currentLesson) return;
  document.querySelector('#overlay-root').innerHTML = modalShell('模型说明与适用边界', `
    <div class="model-dialog-scene"><span class="eyebrow">当前实验</span><h3>${currentLesson.title}</h3><p>${currentLesson.subtitle}</p></div>
    <h3>这个模型做了什么？</h3><p>${currentLesson.modelNote}</p>
    <div class="modal-callout">${icon('info', 20)}<p>模型探究用于检验概念与设计对照，不代替真实实验的安全规范、仪器训练和误差分析。</p></div>
    <h3>本节约定的反应式或关系</h3><div class="formula-box">${escapeHTML(currentLesson.equation)}</div>`);
}

function openPathModal() {
  const routes = recommendLearningRoutes(LESSONS, progress);
  const content = `<p class="modal-lead">系统优先修复当前薄弱点，同时保留继续新课和变式巩固的选择。每条路线都按前置关系排序，你可以从任意一步进入。</p>
    <div class="path-route-list">${routes.map((route) => `<section class="path-route-option">
      <div class="path-route-heading"><div><span class="eyebrow">${route.kind.toUpperCase()}</span><h3>${escapeHTML(route.title)}</h3></div><span>${route.lessonIds.length} 步</span></div><p>${escapeHTML(route.reason)}</p>
      <ol class="learning-path">${route.lessonIds.map((id, index) => {
        const lesson = getLesson(id);
        const needsReview = progress.assessments[id]?.correct === false;
        return `<li class="${progress.completed.has(id) ? 'done' : ''} ${needsReview ? 'needs-review' : ''}"><span>${needsReview ? '!' : progress.completed.has(id) ? icon('check', 15) : index + 1}</span><button data-route="${lessonRoute(id)}"><strong>${lesson.title}</strong><small>${lesson.subtitle}</small></button></li>`;
      }).join('')}</ol><button class="text-button" data-route="${lessonRoute(route.lessonIds[0])}">${escapeHTML(route.action)}${icon('arrow', 15)}</button>
    </section>`).join('')}</div>`;
  document.querySelector('#overlay-root').innerHTML = modalShell('推荐学习路线', content, 'path-modal');
}

function openNotebook() {
  const records = [...progress.records].reverse();
  const capstones = CAPSTONE_LABS.map((lab) => ({ lab, state: getCapstoneState(lab) })).filter((item) => item.state.log.length || item.state.attempts);
  const content = `<div class="notebook-toolbar"><p>${records.length} 条模型记录 · ${capstones.length} 个综合实验存档</p><button class="secondary-button compact" data-action="export" ${records.length || capstones.length ? '' : 'disabled'}>${icon('download', 16)}导出 JSON</button></div>
    ${capstones.length ? `<div class="capstone-record-list">${capstones.map(({ lab, state }) => `<article class="record-item capstone-record-item"><div class="record-time">${state.submittedAt ? `报告提交于 ${new Date(state.submittedAt).toLocaleString('zh-CN')}` : '实验进行中'}</div><h3>${escapeHTML(lab.title)}</h3><div class="record-values"><span>阶段<strong>${state.completedStages.length} / ${lab.stages.length}</strong></span><span>操作日志<strong>${state.log.length} 条</strong></span><span>报告得分<strong>${state.reportResults?.score ?? '未提交'}</strong></span></div><button class="text-button" data-route="${moduleRoute(lab.module, 'lab')}">回到综合实验${icon('arrow', 15)}</button></article>`).join('')}</div>` : ''}
    ${records.length ? `<div class="record-list">${records.map((record) => {
      const lesson = getLesson(record.lessonId);
      return `<article class="record-item"><div class="record-time">${new Date(record.time).toLocaleString('zh-CN')}</div><h3>${escapeHTML(lesson.title)}</h3>
        <div class="record-values">${Object.entries(record.values).map(([key, value]) => {
          const control = lesson.controls.find((item) => item.key === key);
          const option = control?.options?.find((item) => item.value === value);
          return `<span>${escapeHTML(control?.label ?? key)}<strong>${escapeHTML(option?.label ?? value)} ${escapeHTML(control?.unit ?? '')}</strong></span>`;
        }).join('')}</div><button class="text-button" data-route="${lessonRoute(lesson.id, 'experiment')}">回到这个模型${icon('arrow', 15)}</button></article>`;
    }).join('')}</div>` : ''}
    ${!records.length && !capstones.length ? `<div class="empty-state">${icon('notebook', 40)}<h3>还没有实验记录</h3><p>可以运行小节的模型探究，或从六章导航进入综合实验。</p></div>` : ''}`;
  document.querySelector('#overlay-root').innerHTML = modalShell('实验记录与报告', content, 'notebook-modal');
}

function renderSearchResults(query) {
  const results = searchLessons(LESSONS, query);
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const capstones = CAPSTONE_LABS.filter((lab) => {
    const haystack = [lab.title, lab.subtitle, lab.task, lab.summary.question, ...lab.summary.checkpoints, ...lab.summary.formulas.map((item) => `${item.expression} ${item.condition}`)].join(' ').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  const capstoneHTML = capstones.map((lab) => `<button class="search-result" data-route="${moduleRoute(lab.module, 'lab')}"><span class="search-result-icon" style="color:${MODULE_MAP.get(lab.module).accent}">${icon('flask', 18)}</span><span><strong>${escapeHTML(lab.title)}</strong><small>${escapeHTML(lab.task)}</small></span><span class="search-result-module">章末综合实验</span></button>`).join('');
  const lessonHTML = results.map((result) => {
    const lesson = getLesson(result.lessonId);
    const route = result.view === 'quiz' ? moduleRoute(lesson.module, 'quiz') : lessonRoute(lesson.id, result.view);
    const iconName = result.view === 'experiment' ? 'flask' : result.view === 'practice' ? 'check' : result.view === 'quiz' ? 'notebook' : 'book';
    return `<button class="search-result" data-route="${route}" data-scroll-target="${result.targetId}"><span class="search-result-icon" style="color:${MODULE_MAP.get(lesson.module).accent}">${icon(iconName, 18)}</span><span><strong>${escapeHTML(lesson.title)} · ${escapeHTML(result.title)}</strong><small>${escapeHTML(result.snippet)}</small></span><span class="search-result-module">${escapeHTML(result.type)}</span></button>`;
  }).join('');
  return capstoneHTML || lessonHTML ? capstoneHTML + lessonHTML : '<div class="empty-state"><p>没有找到匹配内容。可尝试“5% 判据”“范特霍夫”“晶胞密度”或“浓差电池”。</p></div>';
}

function openSearch() {
  document.querySelector('#overlay-root').innerHTML = modalShell('全文检索', `<p class="search-scope">检索学习正文、推导、公式、例题、实验、练习与章末小测；多个关键词需同时匹配。</p><div class="search-input-wrap">${icon('search', 19)}<input id="lesson-search" type="search" placeholder="例如：缓冲容量、Slater、半衰期…" autocomplete="off" /></div><div class="search-results" id="search-results">${renderSearchResults('')}</div>`, 'search-modal');
  window.setTimeout(() => document.querySelector('#lesson-search')?.focus(), 30);
}

function exportRecords() {
  const blob = new Blob([JSON.stringify({
    product: 'ChemLab',
    version: 1,
    exportedAt: new Date().toISOString(),
    completed: [...progress.completed],
    assessments: progress.assessments,
    records: progress.records,
    capstoneLabs: progress.capstoneLabs,
  }, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `chemlab-records-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast('实验记录与检验结果已导出。');
}

let dragSession = null;
let labMotionSession = null;
let labPhysicsTimer = null;
let suppressDragClick = false;

root.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || stopcockSession) return;
  const source = event.target.closest('[data-titration-tool], [data-titration-reagent], [data-titration-object], [data-lab-tool], [data-lab-reagent], [data-lab-object]');
  if (!source) return;
  const kind = source.dataset.titrationTool || source.dataset.labTool ? 'tool'
    : source.dataset.titrationReagent || source.dataset.labReagent ? 'reagent' : 'object';
  if (kind === 'object' && source.dataset.labObject) {
    const context = getLabBenchContext();
    const motion = context ? labMotionTarget(context.lab, context.stage, source.dataset.labObject) : null;
    if (motion) {
      const rect = source.getBoundingClientRect();
      labMotionSession = {
        ...motion, lab: context.lab, stage: context.stage,
        cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2,
        lastAngle: null, lastX: event.clientX,
      };
      event.preventDefault();
      return;
    }
  }
  const bounds = kind === 'object' ? source.getBoundingClientRect() : null;
  // style.left 定位的是布局盒，CSS transform: translate(-10%) 会让视觉位置再偏一截，换算时要扣掉
  const shift = bounds && getComputedStyle(source).transform !== 'none'
    ? new DOMMatrix(getComputedStyle(source).transform) : { m41: 0, m42: 0 };
  dragSession = {
    source,
    kind,
    lab: Boolean(source.dataset.labTool || source.dataset.labReagent || source.dataset.labObject),
    id: source.dataset.titrationTool ?? source.dataset.titrationReagent ?? source.dataset.titrationObject
      ?? source.dataset.labTool ?? source.dataset.labReagent ?? source.dataset.labObject,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: bounds ? event.clientX - bounds.left + shift.m41 : 0,
    offsetY: bounds ? event.clientY - bounds.top + shift.m42 : 0,
    moved: false,
    ghost: null,
  };
});

window.addEventListener('pointermove', (event) => {
  if (labMotionSession) {
    const m = labMotionSession;
    let run;
    if (m.kind === 'stir') {
      const angle = Math.atan2(event.clientY - m.cy, event.clientX - m.cx);
      if (m.lastAngle === null) { m.lastAngle = angle; return; }
      let delta = angle - m.lastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      m.lastAngle = angle;
      run = stirLabMotion(m.lab, m.stage, m.opId, delta);
    } else {
      const dx = Math.abs(event.clientX - m.lastX);
      m.lastX = event.clientX;
      run = rubLabMotion(m.lab, m.stage, m.opId, dx);
    }
    const readout = document.querySelector(`[data-lab-readout="${m.opId}"]`);
    if (readout) readout.textContent = gestureReadout(m.lab, m.stage, m.opId);
    if (run.done) {
      labMotionSession = null;
      runLabOperation(m.opId);
      renderApp({ preserveScroll: true });
    }
    return;
  }
  if (!dragSession) return;
  if (!dragSession.moved) {
    if (Math.hypot(event.clientX - dragSession.startX, event.clientY - dragSession.startY) < 6) return;
    dragSession.moved = true;
    const ghost = document.createElement('div');
    ghost.className = `drag-ghost drag-${dragSession.kind}`;
    const ghostSvg = dragSession.source.querySelector('svg')?.cloneNode(true);
    if (ghostSvg) {
      ghostSvg.removeAttribute('style');
      ghostSvg.setAttribute('width', dragSession.kind === 'object' ? '34' : '20');
      ghostSvg.setAttribute('height', dragSession.kind === 'object' ? '40' : '26');
      ghost.appendChild(ghostSvg);
    }
    ghost.appendChild(document.createTextNode(
      dragSession.source.querySelector('strong')?.textContent ?? dragSession.source.getAttribute('aria-label') ?? '',
    ));
    document.body.appendChild(ghost);
    dragSession.ghost = ghost;
    if (dragSession.kind === 'object') dragSession.source.classList.add('is-dragging');
  }
  if (dragSession.ghost) {
    dragSession.ghost.style.left = `${event.clientX + 12}px`;
    dragSession.ghost.style.top = `${event.clientY + 10}px`;
  }
  if (dragSession.kind === 'object' && dragSession.lab && dragSession.moved) {
    const context = getLabBenchContext();
    const opId = context ? shakeLabOp(context.lab, context.stage, dragSession.id) : null;
    if (opId) {
      const s = dragSession;
      const dir = Math.sign(event.clientY - (s.shakeY ?? event.clientY));
      if (dir !== 0) {
        if (s.shakeDir && dir !== s.shakeDir && Math.abs(event.clientY - (s.shakeFrom ?? event.clientY)) > 25) {
          const run = shakeLabMotion(context.lab, context.stage, opId);
          const readout = document.querySelector(`[data-lab-readout="${opId}"]`);
          if (readout) readout.textContent = gestureReadout(context.lab, context.stage, opId);
          if (run.done) {
            runLabOperation(opId);
            showToast('摇匀完成，已记录。');
            finishDrag(null);
            renderApp({ preserveScroll: true });
            return;
          }
        }
        if (dir !== s.shakeDir) { s.shakeDir = dir; s.shakeFrom = event.clientY; }
      }
      s.shakeY = event.clientY;
    }
  }
  const zone = document.querySelector('[data-titration-dropzone], [data-lab-dropzone]');
  if (!zone) return;
  if (dragSession.kind === 'object') {
    const position = titrationDropPosition({
      clientX: event.clientX - dragSession.offsetX,
      clientY: event.clientY - dragSession.offsetY,
    }, zone);
    dragSession.source.style.left = `${position.x}%`;
    dragSession.source.style.top = `${position.y}%`;
  }
  dragSession.source.style.pointerEvents = 'none';
  const over = document.elementFromPoint(event.clientX, event.clientY);
  dragSession.source.style.pointerEvents = '';
  zone.classList.toggle('is-dragover', Boolean(over?.closest('[data-titration-dropzone], [data-lab-dropzone]')));
});

/** 通用实验台的拖放：架上器材拖到台面就取用，台面器材拖动就换位置。 */
function finishLabDrag(session, event, zone) {
  const context = getLabBenchContext();
  if (!context) return;
  const { lab, state, stage } = context;
  ensureLabBench(lab, stage, state);
  session.source.style.pointerEvents = 'none';
  const over = document.elementFromPoint(event.clientX, event.clientY);
  session.source.style.pointerEvents = '';
  const inZone = Boolean(over?.closest('[data-lab-dropzone]'));
  const targetObject = over?.closest('[data-lab-object]')?.dataset.labObject ?? null;
  if (session.kind === 'object') {
    if (targetObject && targetObject !== session.id) {
      const physical = labPhysicalDrop(lab, stage, session.id, targetObject);
      if (physical) {
        if (physical.opId) runLabOperation(physical.opId);
        else persistLabBench(lab, stage);
        showToast(physical.message);
        if (physical.started) ensureLabPhysicsTimer();
        renderApp({ preserveScroll: true });
        return;
      }
      const opId = connectLabPour(lab, stage, session.id, targetObject);
      if (opId) {
        selectLabTool(lab, stage.id, session.id);
        persistLabBench(lab, stage);
        showToast('连接已建立：按住源器材就能往目标里倒。');
        renderApp({ preserveScroll: true });
        return;
      }
    }
    if (!inZone) return;
    labDetach(lab, stage.id, session.id);
    moveLabObject(lab, stage.id, session.id, titrationDropPosition({
      clientX: event.clientX - session.offsetX,
      clientY: event.clientY - session.offsetY,
    }, zone));
    persistLabBench(lab, stage);
    renderApp({ preserveScroll: true });
    return;
  }
  if (!inZone) {
    showToast('把器材放到实验台上才会取用。');
    return;
  }
  placeLabTool(lab, stage, session.id, titrationDropPosition(event, zone));
  if (targetObject && targetObject !== session.id) selectLabTool(lab, stage.id, targetObject);
  persistLabBench(lab, stage);
  renderApp({ preserveScroll: true });
}

function finishDrag(event) {
  if (!dragSession) return;
  const session = dragSession;
  dragSession = null;
  session.ghost?.remove();
  session.source.classList.remove('is-dragging');
  document.querySelector('[data-titration-dropzone], [data-lab-dropzone]')?.classList.remove('is-dragover');
  if (!session.moved) return;
  suppressDragClick = true;
  window.setTimeout(() => { suppressDragClick = false; }, 0);
  if (!event) return;
  const zone = document.querySelector('[data-titration-dropzone], [data-lab-dropzone]');
  if (session.lab) {
    finishLabDrag(session, event, zone);
    return;
  }
  session.source.style.pointerEvents = 'none';
  const over = document.elementFromPoint(event.clientX, event.clientY);
  session.source.style.pointerEvents = '';
  const targetObject = over?.closest('[data-titration-object]')?.dataset.titrationObject ?? null;
  const inZone = Boolean(over?.closest('[data-titration-dropzone]'));
  const context = getBenchContext();
  const kind = context?.bench.kind ?? 'titration';
  const op = kind === 'monolayer'
    ? { add: 'ml-add', pair: 'ml-pair', move: 'ml-move', sprinkle: 'ml-sprinkle', indicators: [] }
    : { add: 'wb-add', pair: 'wb-pair', move: 'wb-move', indicator: 'wb-indicator', indicators: ['phenolphthalein', 'methyl-orange'] };
  if (session.kind === 'tool') {
    if (!inZone) {
      showToast('把仪器放到实验台上才会取下。');
      return;
    }
    runTitrationOperation(op.add, { type: session.id, ...titrationDropPosition(event, zone) });
    return;
  }
  if (session.kind === 'reagent') {
    if (op.indicators.includes(session.id)) {
      if (!targetObject) { showToast('把指示剂拖到锥形瓶上加入。'); return; }
      runTitrationOperation('wb-indicator', { reagent: session.id, targetId: targetObject });
      return;
    }
    if (session.id === 'powder') {
      if (!targetObject) { showToast('把滑石粉拖到水槽上撒入。'); return; }
      runTitrationOperation('ml-sprinkle', { targetId: targetObject });
      return;
    }
    if (kind === 'monolayer') {
      if (!inZone) { showToast('把试剂瓶拖到实验台上：整瓶搬出来，倒过之后瓶里的液体真的会变少。'); return; }
      const pos = titrationDropPosition(event, zone);
      if (targetObject) pos.y = Math.max(2, pos.y - 16);
      runTitrationOperation('ml-add', { type: 'bottle', reagent: session.id, ...pos });
      const bottleId = getBenchContext()?.state.values.mono?.selectedId;
      if (targetObject && bottleId && bottleId !== targetObject) {
        runTitrationOperation('ml-pair', { source: bottleId, target: targetObject });
      }
      return;
    }
    placeTitrationReagent(session.id, targetObject, titrationDropPosition(event, zone));
    return;
  }
  if (targetObject && targetObject !== session.id) {
    const benchState = context ? context.state.values[context.bench.key] : null;
    const source = benchState?.objects.find((item) => item.id === session.id);
    const target = benchState?.objects.find((item) => item.id === targetObject);
    if (kind === 'titration' && source?.type === 'pipette' && ['flask', 'beaker'].includes(target?.type)) {
      runTitrationOperation('wb-transfer', { sourceId: session.id, targetId: targetObject });
      return;
    }
    if (source && target) {
      runTitrationOperation(op.pair, { source: session.id, target: targetObject });
      return;
    }
  }
  if (inZone) runTitrationOperation(op.move, {
    id: session.id,
    ...titrationDropPosition({
      clientX: event.clientX - session.offsetX,
      clientY: event.clientY - session.offsetY,
    }, zone),
  });
}

window.addEventListener('pointerup', (event) => finishDrag(event));
window.addEventListener('pointercancel', () => finishDrag(null));

/** 通用实验台手势：按住才推进、松手才结算，系统不替你做动作。 */
let labHold = null;

function runLabOperation(opId, payload) {
  const context = getLabBenchContext();
  if (!context) return false;
  const { lab, state, stage } = context;
  const next = capstoneReducer(state, {
    type: 'OPERATE', stageId: stage.id, operationId: opId,
    payload, time: new Date().toISOString(),
  }, lab);
  if (next === state) return false;
  if (getGesture(lab, stage, opId)?.gesture === 'record') finishLabGesture(lab, stage, opId);
  updateCapstoneState(lab, withLabBenchSnapshot(lab, stage, next));
  showToast(next.log.at(-1)?.message ?? '操作已记录。');
  return true;
}

/** 加热、测量随时间走表；完成才记日志，中途拿走工具就停。 */
function ensureLabPhysicsTimer() {
  if (labPhysicsTimer) return;
  labPhysicsTimer = window.setInterval(() => {
    const context = getLabBenchContext();
    if (!context) {
      window.clearInterval(labPhysicsTimer);
      labPhysicsTimer = null;
      return;
    }
    const { lab, stage } = context;
    const done = tickLabPhysics(lab, stage, 0.1);
    document.querySelectorAll('[data-lab-readout]').forEach((node) => {
      node.textContent = gestureReadout(lab, stage, node.dataset.labReadout);
    });
    if (done.length) {
      for (const opId of done) runLabOperation(opId);
      renderApp({ preserveScroll: true });
    }
    if (!labPhysicsActive(lab, stage)) {
      window.clearInterval(labPhysicsTimer);
      labPhysicsTimer = null;
    }
  }, 100);
}

function finishLabMotion() {
  if (labMotionSession) persistLabBench(labMotionSession.lab, labMotionSession.stage);
  labMotionSession = null;
}
window.addEventListener('pointerup', finishLabMotion);
window.addEventListener('pointercancel', finishLabMotion);

function finishLabHold() {
  if (!labHold) return;
  const { opId, lab, stage, timer, delay, button } = labHold;
  labHold = null;
  window.clearInterval(timer);
  window.clearTimeout(delay);
  delete button.dataset.flowing;
  clearPourVisuals();
  const spec = getGesture(lab, stage, opId);
  const outcome = releaseLabGesture(lab, stage, opId);
  if (outcome === 'short') {
    persistLabBench(lab, stage);
    if (spec.gesture === 'fill') showToast(`还差一点：现在 ${gestureReadout(lab, stage, opId)}，加到目标区间里再松手。`);
    else if (spec.gesture === 'pour') showToast(`还没倒完：现在 ${gestureReadout(lab, stage, opId)}，再按住继续。`);
    else showToast('松手太早，这一步不算完成。');
    renderApp({ preserveScroll: true });
    return;
  }
  const run = gestureRunState(lab, stage.id, opId);
  const payload = spec.stopOnRelease || spec.mode === 'empty' || spec.mode === 'target'
    ? { ml: run.transferred, over: run.over }
    : (outcome === 'over' ? 'over' : undefined);
  if (runLabOperation(opId, payload) && (spec.restartStage || spec.restartOperations)) {
    resetLabStageGestures(lab, stage, undefined, spec.restartOperations);
    persistLabBench(lab, stage);
  }
  if (outcome === 'over') showToast('加过头了：偏差会如实记进操作记录，报告里自己解释。');
  renderApp({ preserveScroll: true });
}

root.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('[data-lab-hold]');
  if (!button || button.disabled) return;
  const context = getLabBenchContext();
  if (!context) return;
  const { lab, stage } = context;
  const opId = button.dataset.labHold;
  event.preventDefault();
  button.dataset.flowing = '1';
  labHold = { opId, lab, stage, button, startedAt: performance.now(), timer: null, delay: null };
  applyPourVisuals();
  // 源容器先移动并倾斜，到位后才开始转移液体。
  labHold.delay = window.setTimeout(() => {
    if (!labHold) return;
    labHold.timer = window.setInterval(() => {
      const run = tickLabGesture(lab, stage, opId, 0.08);
      paintLiveLabBench();
      if (run.done) finishLabHold();
    }, 80);
  }, 240);
});
window.addEventListener('pointerup', () => finishLabHold());
window.addEventListener('pointercancel', () => finishLabHold());
window.addEventListener('blur', finishLabHold);

root.addEventListener('click', (event) => {
  const dropButton = event.target.closest('[data-lab-drop]');
  const doneButton = event.target.closest('[data-lab-done]');
  const recordButton = event.target.closest('[data-lab-record]');
  const tareButton = event.target.closest('[data-lab-tare]');
  const startButton = event.target.closest('[data-lab-start]');
  if (!dropButton && !doneButton && !recordButton && !tareButton && !startButton) return;
  const context = getLabBenchContext();
  if (!context) return;
  const { lab, stage } = context;
  if (recordButton) {
    runLabOperation(recordButton.dataset.labRecord);
    renderApp({ preserveScroll: true });
    return;
  }
  if (tareButton) {
    if (tareLab(lab, stage, tareButton.dataset.labTare)) runLabOperation(tareButton.dataset.labTare);
    renderApp({ preserveScroll: true });
    return;
  }
  if (startButton) {
    if (startLabMeasure(lab, stage, startButton.dataset.labStart)) ensureLabPhysicsTimer();
    return;
  }
  const opId = dropButton?.dataset.labDrop ?? doneButton?.dataset.labDone;
  if (dropButton) {
    const run = dropLabGesture(lab, stage, opId);
    if (run.done) {
      runLabOperation(opId, { ml: run.transferred, drops: run.drops, over: run.over });
      if (run.over) showToast('加过头了：偏差会如实记进操作记录，报告里自己解释。');
    } else persistLabBench(lab, stage);
  } else {
    const run = gestureRunState(lab, stage.id, opId);
    finishLabGesture(lab, stage, opId);
    runLabOperation(opId, { ml: run.transferred, drops: run.drops, over: run.over });
  }
  renderApp({ preserveScroll: true });
});

root.addEventListener('drop', (event) => {
  if (event.target.closest('[data-titration-dropzone]')) event.preventDefault();
});

root.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('[data-titration-stopcock]');
  if (!button || event.button !== 0 || stopcockSession || pourSession) return;
  event.preventDefault();
  button.setPointerCapture?.(event.pointerId);
  button.dataset.flowing = 'true';
  const output = document.querySelector('[data-live-delivery]');
  stopcockSession = {
    id: button.dataset.id,
    targetId: button.dataset.targetId,
    ml: 0,
    baseMl: Number.parseFloat(output?.textContent) || 0,
    button,
    timer: null,
    delay: null,
  };
  const dose = (ml) => {
    if (!stopcockSession) return;
    stopcockSession.ml = Math.min(50, stopcockSession.ml + ml);
    if (output) output.textContent = `${(stopcockSession.baseMl + stopcockSession.ml).toFixed(2)} mL`;
    paintLiveTitration();
  };
  dose(0.05);
  stopcockSession.delay = window.setTimeout(() => {
    if (!stopcockSession) return;
    stopcockSession.timer = window.setInterval(() => dose(0.10), 90);
  }, 320);
});

root.addEventListener('pointerup', finishStopcock);
root.addEventListener('pointercancel', finishStopcock);

function finishPour() {
  if (!pourSession) return;
  clearInterval(pourSession.timer);
  clearTimeout(pourSession.delay);
  const session = pourSession;
  pourSession = null;
  clearPourVisuals();
  session.button.removeAttribute('data-flowing');
  suppressStopcockClick = true;
  window.setTimeout(() => { suppressStopcockClick = false; }, 0);
  if (session.drops > 0) {
    runTitrationOperation('ml-drops', { count: session.drops });
  } else if (session.ml > 0) {
    runTitrationOperation(session.op ?? 'wb-pour', { ml: Number(session.ml.toFixed(2)) });
  } else if (session.unitDrops) {
    runTitrationOperation('ml-drops', { count: 1 });
  } else if (session.unitMl) {
    runTitrationOperation(session.op ?? 'wb-pour', { ml: session.unitMl });
  }
}

root.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('[data-titration-pour]');
  if (!button || event.button !== 0 || pourSession || stopcockSession) return;
  const context = getBenchContext();
  if (!context) return;
  const benchState = context.state.values[context.bench.key];
  const pair = benchState?.pair;
  if (!pair?.target) return;
  event.preventDefault();
  button.setPointerCapture?.(event.pointerId);
  button.dataset.flowing = 'true';
  const sourceObj = pair.source ? benchState.objects.find((item) => item.id === pair.source) : null;
  const targetObj = benchState.objects.find((item) => item.id === pair.target);
  if (context.bench.kind === 'monolayer' && sourceObj?.type === 'dropper') {
    pourSession = { drops: 0, ml: 0, sourceId: pair.source, targetId: pair.target, button, timer: null, delay: null, startedAt: performance.now(), unitDrops: true };
    applyPourVisuals();
    const dose = () => {
      if (!pourSession) return;
      pourSession.drops += 1;
      paintLiveTitration();
    };
    // 先让滴管飞到水槽上方并倾斜，到位后才落下第一滴。
    pourSession.delay = window.setTimeout(() => {
      if (!pourSession) return;
      dose();
      pourSession.timer = window.setInterval(dose, 140);
    }, 240);
    return;
  }
  const fine = sourceObj?.type === 'dropper' || targetObj?.type === 'dropper' || targetObj?.type === 'pipette';
  const limit = context.bench.kind === 'monolayer' ? 400 : 50;
  const firstDose = fine ? 0.05 : 0.2;
  pourSession = { drops: 0, ml: 0, op: context.bench.kind === 'monolayer' ? 'ml-pour' : 'wb-pour', sourceId: pair.source, targetId: pair.target, button, timer: null, delay: null, startedAt: performance.now(), unitMl: firstDose };
  applyPourVisuals();
  const dose = (ml) => {
    if (!pourSession) return;
    pourSession.ml = Math.min(limit, pourSession.ml + ml);
    paintLiveTitration();
  };
  // 源容器先移到目标口上方，倾斜到位后再开始出液。
  pourSession.delay = window.setTimeout(() => {
    if (!pourSession) return;
    dose(firstDose);
    pourSession.timer = window.setInterval(() => dose(fine ? 0.05 : 0.5), fine ? 110 : 90);
  }, 240);
});

root.addEventListener('pointerup', finishPour);
root.addEventListener('pointercancel', finishPour);
window.addEventListener('blur', finishStopcock);
window.addEventListener('blur', finishPour);

root.addEventListener('click', (event) => {
  if (suppressDragClick) return;
  if (event.target.classList.contains('modal-backdrop')) {
    closeModal();
    return;
  }
  const button = event.target.closest('button');
  if (!button) {
    const labObject = event.target.closest('[data-lab-object]');
    if (labObject) {
      const context = getLabBenchContext();
      if (!context) return;
      const { lab, state, stage } = context;
      ensureLabBench(lab, stage, state);
      selectLabTool(lab, stage.id, labObject.dataset.labObject);
      persistLabBench(lab, stage);
      renderApp({ preserveScroll: true });
      return;
    }
    const object = event.target.closest('[data-titration-object]');
    if (object) {
      const targetId = object.dataset.titrationObject;
      const context = getBenchContext();
      if (!context) return;
      const benchState = context.state.values[context.bench.key];
      const pair = benchState?.pair;
      const isMono = context.bench.kind === 'monolayer';
      if (isMono) {
        const clicked = benchState?.objects.find((item) => item.id === targetId);
        const clickableSources = ['bottle', 'beaker', 'cylinder', 'dropper', 'tray'];
        if (pair?.source && !pair.target && pair.source !== targetId) {
          runTitrationOperation('ml-pair', { source: pair.source, target: targetId });
          return;
        }
        if (clicked && clickableSources.includes(clicked.type) && pair?.source !== targetId) {
          runTitrationOperation('ml-select', { id: targetId });
          runTitrationOperation('ml-pair', { source: targetId, target: null });
          return;
        }
        if (clicked && pair?.source === targetId && !pair.target) {
          runTitrationOperation('ml-pair', { source: 'clear' });
          return;
        }
        if (pair?.source && pair.source !== targetId) {
          runTitrationOperation('ml-pair', { source: pair.source, target: targetId });
          return;
        }
        runTitrationOperation('ml-select', { id: targetId });
        return;
      }
      if (pair?.source && !pair.target && pair.source !== targetId) {
        if (pair.source === 'phenolphthalein' || pair.source === 'methyl-orange') {
          runTitrationOperation('wb-indicator', { reagent: pair.source, targetId });
        } else {
          runTitrationOperation('wb-pair', { source: pair.source, target: targetId });
        }
        return;
      }
      runTitrationOperation('wb-select', { id: targetId });
    }
    return;
  }
  if (button.dataset.route) {
    pendingScrollTarget = button.dataset.scrollTarget ?? null;
    closeModal();
    go(button.dataset.route);
    return;
  }
  const labToolId = button.dataset.labTool ?? button.dataset.labReagent ?? button.dataset.labStep;
  if (labToolId && currentModule && currentView === 'lab') {
    const context = getLabBenchContext();
    if (!context) return;
    const { lab, state, stage } = context;
    ensureLabBench(lab, stage, state);
    placeLabTool(lab, stage, labToolId);
    persistLabBench(lab, stage);
    renderApp({ preserveScroll: true });
    return;
  }
  if (button.dataset.labRemove && currentModule && currentView === 'lab') {
    const context = getLabBenchContext();
    if (!context) return;
    const { lab, stage } = context;
    removeLabTool(lab, stage.id, button.dataset.labRemove);
    persistLabBench(lab, stage);
    renderApp({ preserveScroll: true });
    return;
  }
  if (button.dataset.capstoneOperation && currentModule && currentView === 'lab') {
    const lab = getCapstoneLab(currentModule.id);
    const state = getCapstoneState(lab);
    const stage = lab.stages[state.activeStage];
    const field = document.querySelector(`[data-capstone-field="${button.dataset.capstoneOperation}"]`);
    const next = capstoneReducer(state, {
      type: 'OPERATE', stageId: stage.id, operationId: button.dataset.capstoneOperation,
      payload: field?.value, time: new Date().toISOString(),
    }, lab);
    if (next === state) {
      showToast('这项操作当前不可用，请检查输入。');
      return;
    }
    resetLabStageGestures(lab, stage, button.dataset.capstoneOperation);
    updateCapstoneState(lab, withLabBenchSnapshot(lab, stage, next));
    renderApp({ preserveScroll: true });
    return;
  }
  if (button.dataset.titrationTool) {
    const context = getBenchContext();
    if (!context) return;
    const isMono = context.bench.kind === 'monolayer';
    runTitrationOperation(isMono ? 'ml-add' : 'wb-add', {
      type: button.dataset.titrationTool,
    });
    return;
  }
  if (button.dataset.titrationReagent) {
    const reagent = button.dataset.titrationReagent;
    const context = getBenchContext();
    if (!context) return;
    const benchState = context.state.values[context.bench.key];
    const selected = benchState?.objects.find((object) => object.id === benchState.selectedId);
    if (context.bench.kind === 'monolayer') {
      if (reagent === 'powder') {
        showToast('把滑石粉盒拖到水槽水面上，才会撒下一层粉。');
        return;
      }
      const count = benchState?.objects.filter((object) => object.type === 'bottle').length ?? 0;
      runTitrationOperation('ml-add', { type: 'bottle', reagent, x: 8 + count * 9, y: 4 + count * 4 });
      return;
    }
    const isIndicator = reagent === 'phenolphthalein' || reagent === 'methyl-orange';
    if (isIndicator && selected?.type === 'flask') {
      runTitrationOperation('wb-indicator', { reagent, targetId: selected.id });
      return;
    }
    placeTitrationReagent(reagent, isIndicator ? null : selected?.id ?? null);
    return;
  }
  if (button.dataset.titrationObject) {
    const context = getBenchContext();
    runTitrationOperation(context?.bench.kind === 'monolayer' ? 'ml-select' : 'wb-select', { id: button.dataset.titrationObject });
    return;
  }
  if (button.dataset.titrationCommand) {
    const { titrationCommand: operationId, objectId: id, kind, targetId, x, y, ml, count, pairClear, readingField } = button.dataset;
    if (operationId.endsWith('-pair') && pairClear) {
      runTitrationOperation(operationId, { source: 'clear' });
      return;
    }
    runTitrationOperation(operationId, {
      id, sourceId: id, kind, targetId,
      ml: ml === undefined ? undefined : Number(ml),
      count: count === undefined ? undefined : Number(count),
      x: x === undefined ? undefined : Number(x),
      y: y === undefined ? undefined : Number(y),
      reading: readingField ? document.querySelector(`[data-mono-reading="${readingField}"]`)?.value : undefined,
    });
    return;
  }
  if (button.dataset.titrationStopcock && !suppressStopcockClick) {
    if (getBenchContext()?.bench.kind !== 'titration') return;
    runTitrationOperation('wb-dispense', {
      id: button.dataset.id, targetId: button.dataset.targetId, ml: 0.05,
    });
    return;
  }
  if (button.dataset.titrationDropzone) {
    showToast('把仪器架中的玻璃仪器拖到这里；触屏可轻点仪器直接添加。');
    return;
  }
  if (button.dataset.prediction !== undefined && currentLesson) {
    const state = getExperimentState(currentLesson);
    experimentStates.set(currentLesson.id, experimentReducer(state, { type: 'PREDICT', choice: Number(button.dataset.prediction) }, currentLesson));
    renderApp();
    return;
  }
  if (button.dataset.practiceChoice !== undefined && currentLesson) {
    const questions = getLessonPracticeQuestions(currentLesson);
    const question = questions.find((item) => item.id === button.dataset.questionId);
    if (!question) return;
    const choice = Number(button.dataset.practiceChoice);
    const state = getPracticeState(currentLesson);
    practiceStates.set(currentLesson.id, practiceReducer(state, { type: 'ANSWER', questionId: question.id, choice }, questions));
    const result = recordAssessment(currentLesson);
    renderApp();
    const correct = practiceAnswer(currentLesson, question)?.correct;
    if (result.justCompleted) showToast('检验达标（≥4 题），本课已完成。');
    else if (result.correct && !result.labDone) showToast('检验已达标；做完本课的实验后，这一课才会记为完成。');
    else showToast(correct ? '回答正确，解析已展开。' : '已给出针对性解析和加强建议。');
    return;
  }
  if (button.dataset.examChoice !== undefined && progress.exam.session && !progress.exam.session.submittedAt) {
    const session = progress.exam.session;
    const questionId = button.dataset.examQuestion;
    const choice = Number(button.dataset.examChoice);
    if (button.dataset.examMulti === 'true') {
      const current = Array.isArray(session.answers[questionId]) ? [...session.answers[questionId]] : [];
      session.answers[questionId] = current.includes(choice) ? current.filter((item) => item !== choice) : [...current, choice].sort((a, b) => a - b);
    } else {
      session.answers[questionId] = choice;
    }
    saveProgress(progress);
    renderApp({ preserveScroll: true });
    return;
  }
  if (button.dataset.quizChoice !== undefined && currentModule && currentView === 'quiz') {
    const state = getQuizState(currentModule);
    if (state.submitted) return;
    const question = getChapterQuiz(currentModule.id).find((item) => item.id === button.dataset.questionId);
    if (!question) return;
    const choice = Number(button.dataset.quizChoice);
    const previous = state.answers[question.id];
    state.answers[question.id] = question.type === 'multi'
      ? (Array.isArray(previous)
        ? (previous.includes(choice) ? previous.filter((index) => index !== choice) : [...previous, choice].sort((a, b) => a - b))
        : [choice])
      : choice;
    renderApp({ preserveScroll: true });
    return;
  }
  if (button.dataset.toggleControl && currentLesson) {
    const state = getExperimentState(currentLesson);
    const key = button.dataset.toggleControl;
    experimentStates.set(currentLesson.id, experimentReducer(state, { type: 'SET_PARAMETER', key, value: !state.values[key] }, currentLesson));
    button.classList.toggle('is-on', !state.values[key]);
    button.setAttribute('aria-checked', !state.values[key]);
    updatePendingExperimentUI();
    return;
  }
  if (button.dataset.modalClose) {
    closeModal();
    return;
  }
  switch (button.dataset.action) {
    case 'menu':
      document.querySelector('#sidebar')?.classList.toggle('is-open');
      document.querySelector('.app-shell')?.classList.toggle('menu-open');
      break;
    case 'search': openSearch(); break;
    case 'path': openPathModal(); break;
    case 'notebook': openNotebook(); break;
    case 'model-note': openModelNote(); break;
    case 'chapter-open': openChapterProgress(button.dataset.module); break;
    case 'chapter-reset-confirm': openChapterReset(button.dataset.module); break;
    case 'chapter-reset': resetChapter(button.dataset.module); break;
    case 'test-reset': openTestReset(); break;
    case 'test-reset-confirm': resetTestProgress(); window.location.reload(); break;
    case 'lab-guide': openLabGuide(); break;
    case 'achievement-open': openAchievement(button.dataset.achievement); break;
    case 'export': exportRecords(); break;
    case 'scroll-knowledge':
      document.querySelector(`#${button.dataset.target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    case 'reveal-step':
    case 'reset-steps': {
      const stateKey = stepStateKey(currentLesson, button.dataset.stepKey);
      const source = button.dataset.stepKey === 'example'
        ? currentLesson.example.steps
        : button.dataset.stepKey === 'comprehensive'
          ? currentLesson.comprehensive.steps
          : currentLesson.sections.find((section) => `derivation-${section.id}` === button.dataset.stepKey)?.derivation;
      if (!source) break;
      stepCounts.set(stateKey, button.dataset.action === 'reset-steps' ? 1 : Math.min((stepCounts.get(stateKey) ?? 1) + 1, source.length));
      const container = document.querySelector(`#stepwise-${currentLesson.id}-${button.dataset.stepKey}`);
      if (container) {
        const example = button.dataset.stepKey === 'example' ? currentLesson.example : button.dataset.stepKey === 'comprehensive' ? currentLesson.comprehensive : null;
        const section = example ? null : currentLesson.sections.find((item) => `derivation-${item.id}` === button.dataset.stepKey);
        container.outerHTML = renderStepwise(currentLesson, button.dataset.stepKey, source, example?.answer ?? section.note, example ? '结论' : '适用边界');
      }
      break;
    }
    case 'quiz-submit': {
      const state = getQuizState(currentModule);
      const unanswered = getChapterQuiz(currentModule.id).filter((question) => state.answers[question.id] === undefined || state.answers[question.id] === null || (Array.isArray(state.answers[question.id]) && !state.answers[question.id].length));
      if (unanswered.length) {
        showToast(`还有 ${unanswered.length} 题没作答。`);
        document.querySelector(`#quiz-${unanswered[0].id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      state.submitted = true;
      const scored = getChapterQuiz(currentModule.id);
      const percent = Math.round(scored.filter((question) => quizCorrect(question, state.answers[question.id])).length / scored.length * 100);
      progress.quizScores[currentModule.id] = Math.max(progress.quizScores[currentModule.id] ?? 0, percent);
      saveProgress(progress);
      announceAchievements(syncAchievements());
      renderApp();
      document.querySelector('.quiz-actions')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      break;
    }
    case 'quiz-retry': {
      quizStates.set(currentModule.id, { answers: {}, submitted: false });
      renderApp();
      break;
    }
    case 'practice-goto': {
      const questions = getLessonPracticeQuestions(currentLesson);
      practiceStates.set(currentLesson.id, practiceReducer(getPracticeState(currentLesson), { type: 'GOTO', index: Number(button.dataset.index) }, questions));
      renderApp();
      break;
    }
    case 'practice-next':
    case 'practice-previous': {
      const questions = getLessonPracticeQuestions(currentLesson);
      practiceStates.set(currentLesson.id, practiceReducer(getPracticeState(currentLesson), { type: button.dataset.action === 'practice-next' ? 'NEXT' : 'PREVIOUS' }, questions));
      renderApp();
      break;
    }
    case 'practice-retry': {
      const questions = getLessonPracticeQuestions(currentLesson);
      practiceStates.set(currentLesson.id, practiceReducer(getPracticeState(currentLesson), { type: 'CLEAR_ANSWER', questionId: button.dataset.questionId }, questions));
      renderApp();
      break;
    }
    case 'capstone-goto-stage': {
      const lab = getCapstoneLab(currentModule.id);
      const next = capstoneReducer(getCapstoneState(lab), { type: 'GOTO_STAGE', index: Number(button.dataset.index) }, lab);
      updateCapstoneState(lab, next);
      renderApp();
      break;
    }
    case 'capstone-complete-stage': {
      const lab = getCapstoneLab(currentModule.id);
      const state = getCapstoneState(lab);
      const stage = lab.stages[state.activeStage];
      const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: stage.id }, lab);
      if (next === state) {
        showToast('还缺少本阶段的必要操作或仪器数据。');
        return;
      }
      updateCapstoneState(lab, next);
      renderApp();
      showToast('本阶段数据已保存；请继续检查操作是否规范。');
      break;
    }
    case 'capstone-reset': {
      if (!window.confirm('重做会清空本章综合实验的操作、读数和报告，确定继续吗？')) break;
      const lab = getCapstoneLab(currentModule.id);
      updateCapstoneState(lab, createCapstoneState(lab));
      resetLabBench(lab.module);
      renderApp();
      showToast('本章综合实验已重新开始。');
      break;
    }
    case 'capstone-scroll-report':
      document.querySelector('#capstone-report')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    case 'capstone-submit': {
      const lab = getCapstoneLab(currentModule.id);
      const state = getCapstoneState(lab);
      const next = capstoneReducer(state, { type: 'SUBMIT_REPORT', time: new Date().toISOString() }, lab);
      if (next === state) {
        showToast('请完成全部阶段，并填写报告中的每一项。');
        return;
      }
      updateCapstoneState(lab, next);
      renderApp();
      window.requestAnimationFrame(() => document.querySelector('.capstone-scorecard')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      showToast(`报告已评分：${next.reportResults.score} 分。可查看逐项反馈。`);
      break;
    }
    case 'play': {
      const state = getExperimentState(currentLesson);
      experimentStates.set(currentLesson.id, experimentReducer(state, { type: 'TOGGLE_PLAY' }, currentLesson));
      renderApp();
      break;
    }
    case 'reset-camera': labScene?.resetView(); break;
    case 'reset':
      experimentStates.set(currentLesson.id, createExperimentState(currentLesson));
      renderApp();
      showToast('本实验已重置。');
      break;
    case 'run': {
      const state = getExperimentState(currentLesson);
      const result = currentResult();
      const next = experimentReducer(state, { type: 'RUN', result: { metrics: result.metrics } }, currentLesson);
      experimentStates.set(currentLesson.id, next);
      progress.records.push({ lessonId: currentLesson.id, time: new Date().toISOString(), values: { ...state.values }, metrics: result.metrics });
      progress.records = progress.records.slice(-50);
      saveProgress(progress);
      renderApp();
      showToast(`已保存第 ${next.runCount} 次观察。`);
      break;
    }
    case 'complete': {
      const state = getExperimentState(currentLesson);
      experimentStates.set(currentLesson.id, experimentReducer(state, { type: 'COMPLETE' }, currentLesson));
      progress.experiments.add(currentLesson.id);
      saveProgress(progress);
      go(lessonRoute(currentLesson.id, 'practice'));
      showToast('实验已完成。做完本节 6 道练习并答对 4 题，这一课才算学完。');
      break;
    }
    case 'exam-start': {
      progress.exam.session = createExamSession((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
      saveProgress(progress);
      renderApp();
      break;
    }
    case 'exam-submit':
      finalizeExamSession();
      break;
    case 'exam-retry':
      progress.exam.session = null;
      saveProgress(progress);
      renderApp();
      break;
    default: break;
  }
});

root.addEventListener('input', (event) => {
  if (event.target.dataset.examNumber && progress.exam.session && !progress.exam.session.submittedAt) {
    progress.exam.session.answers[event.target.dataset.examNumber] = event.target.value === '' ? null : Number(event.target.value);
    saveProgress(progress);
    return;
  }
  if (event.target.dataset.quizNumeric && currentModule && currentView === 'quiz') {
    const state = getQuizState(currentModule);
    state.answers[event.target.dataset.quizNumeric] = event.target.value === '' ? null : Number(event.target.value);
    return;
  }
  if (event.target.matches('[data-outline-search]')) {
    const outline = event.target.closest('.lesson-outline');
    const terms = event.target.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let visible = 0;
    outline?.querySelectorAll('[data-outline-item]').forEach((item) => {
      const matches = terms.every((term) => item.dataset.keywords.includes(term));
      item.hidden = !matches;
      if (matches) visible += 1;
    });
    const empty = outline?.querySelector('.outline-search-empty');
    if (empty) empty.hidden = visible > 0;
    return;
  }
  if (event.target.id === 'lesson-search') {
    document.querySelector('#search-results').innerHTML = renderSearchResults(event.target.value);
    return;
  }
  const key = event.target.dataset.control;
  if (!key || !currentLesson || event.target.type !== 'range') return;
  const state = getExperimentState(currentLesson);
  experimentStates.set(currentLesson.id, experimentReducer(state, { type: 'SET_PARAMETER', key, value: event.target.value }, currentLesson));
  const next = getExperimentState(currentLesson);
  const control = currentLesson.controls.find((item) => item.key === key);
  const output = document.querySelector(`#output-${key}`);
  if (output) output.innerHTML = `${next.values[key]} <small>${escapeHTML(control.unit)}</small>`;
  event.target.style.setProperty('--range-progress', `${((next.values[key] - control.min) / (control.max - control.min)) * 100}%`);
  updatePendingExperimentUI();
});

root.addEventListener('change', (event) => {
  if (event.target.dataset.examOrder && progress.exam.session && !progress.exam.session.submittedAt) {
    const session = progress.exam.session;
    const questionId = event.target.dataset.examOrder;
    const question = examPaperFor(session).sections.flatMap((section) => section.questions).find((item) => item.id === questionId);
    if (question) {
      const ranks = Array(question.items.length).fill(0);
      root.querySelectorAll(`[data-exam-order="${questionId}"]`).forEach((select) => {
        ranks[Number(select.dataset.examItem)] = Number(select.value);
      });
      const complete = new Set(ranks).size === ranks.length && ranks.every((rank) => rank >= 1);
      session.answers[questionId] = complete ? ranks.map((_, position) => ranks.indexOf(position + 1)) : null;
      saveProgress(progress);
    }
    return;
  }
  if (event.target.dataset.capstoneReport && currentModule && currentView === 'lab') {
    const lab = getCapstoneLab(currentModule.id);
    const next = capstoneReducer(getCapstoneState(lab), {
      type: 'SET_REPORT', fieldId: event.target.dataset.capstoneReport, value: event.target.value,
    }, lab);
    updateCapstoneState(lab, next);
    renderApp({ preserveScroll: true });
    return;
  }
  if (event.target.dataset.compareBaseline !== undefined && currentLesson) {
    comparisonBaselines.set(currentLesson.id, Number(event.target.value));
    const log = document.querySelector('#observation-log');
    if (log) log.outerHTML = renderObservationLog(getExperimentState(currentLesson), currentLesson);
    return;
  }
  const key = event.target.dataset.control;
  if (!key || !currentLesson || event.target.tagName !== 'SELECT') return;
  const state = getExperimentState(currentLesson);
  experimentStates.set(currentLesson.id, experimentReducer(state, { type: 'SET_PARAMETER', key, value: event.target.value }, currentLesson));
  updatePendingExperimentUI();
});

window.addEventListener('hashchange', renderApp);
window.matchMedia('(max-width: 680px)').addEventListener('change', renderApp);
window.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSearch();
  }
  if (event.key === 'Escape') closeModal();
  const focused = document.activeElement;
  if (focused && focused.getAttribute?.('role') === 'button' && !['BUTTON', 'INPUT'].includes(focused.tagName)
    && (event.key === 'Enter' || event.code === 'Space')) {
    event.preventDefault();
    focused.click();
    return;
  }
  if (event.code === 'Space' && currentLesson && currentView === 'experiment' && labScene && !document.querySelector('.modal') && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    const state = getExperimentState(currentLesson);
    experimentStates.set(currentLesson.id, experimentReducer(state, { type: 'TOGGLE_PLAY' }, currentLesson));
    renderApp();
  }
});
window.addEventListener('beforeunload', disposeScene);

window.setInterval(() => {
  const session = progress.exam.session;
  if (!session || session.submittedAt || pageFromHash().name !== 'exam') return;
  const remaining = examRemainingSeconds(session);
  const clock = document.querySelector('#exam-countdown');
  if (clock) clock.textContent = formatClock(remaining);
  if (remaining <= 0) finalizeExamSession();
}, 1000);

announceAchievements(syncAchievements());
renderApp();
