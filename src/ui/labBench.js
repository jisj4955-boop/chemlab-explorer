import { escapeHTML, icon } from './components.js';
import { labBenchGraphic, labShelfIcon, labSizeClass } from './labGraphics.js';
import { getGesture, getStageApparatus, getStartMl } from '../data/labApparatus.js';

const text = (value) => escapeHTML(value ?? '');
const optionList = (options = [], selected) => options.map((option) => {
  const value = typeof option === 'object' ? option.value : option;
  const label = typeof option === 'object' ? option.label : option;
  return `<option value="${text(value)}" ${String(value) === String(selected ?? '') ? 'selected' : ''}>${text(label)}</option>`;
}).join('');

const benchKey = (moduleId, stageId) => `${moduleId}::${stageId}`;
const placements = new Map();
const selections = new Map();
const liquids = new Map();
const connections = new Set();
const gestureRun = new Map();

const runKey = (moduleId, stageId, opId) => `${moduleId}::${stageId}::${opId}`;

function liquidMap(key) {
  if (!liquids.has(key)) liquids.set(key, new Map());
  return liquids.get(key);
}

export function ensureLabLiquids(lab, stage) {
  const map = liquidMap(benchKey(lab.module, stage.id));
  for (const tool of getStageApparatus(lab, stage)) if (!map.has(tool.id)) map.set(tool.id, getStartMl(lab, stage, tool.id));
}

export function labLiquid(lab, stageId, toolId) {
  return liquids.get(benchKey(lab.module, stageId))?.get(toolId) ?? 0;
}

export function gestureRunState(lab, stageId, opId) {
  const key = runKey(lab.module, stageId, opId);
  if (!gestureRun.has(key)) gestureRun.set(key, { transferred: 0, held: 0, drops: 0, over: false, done: false });
  return gestureRun.get(key);
}

/** 把源器材拖到目标器材上 = 建立连接，之后才能按住倾倒。 */
export function connectLabPour(lab, stage, fromId, toId) {
  for (const operation of stage.operations) {
    const spec = getGesture(lab, stage, operation.id);
    if (spec?.gesture === 'pour' && spec.from === fromId && spec.to === toId
      && !gestureRunState(lab, stage.id, operation.id).done) {
      connections.add(runKey(lab.module, stage.id, operation.id));
      return operation.id;
    }
  }
  return null;
}

export function resetLabStageGestures(lab, stage, fromOperationId, onlyOperationIds = null) {
  const fromIndex = stage.operations.findIndex((operation) => operation.id === fromOperationId);
  for (const [index, operation] of stage.operations.entries()) {
    if (operation.type !== 'action') continue;
    if (onlyOperationIds ? !onlyOperationIds.includes(operation.id) : (fromIndex >= 0 && index < fromIndex)) continue;
    const run = gestureRunState(lab, stage.id, operation.id);
    run.transferred = 0;
    run.held = 0;
    run.drops = 0;
    run.over = false;
    run.done = false;
  }
}

export function labConnected(lab, stageId, opId) {
  return connections.has(runKey(lab.module, stageId, opId));
}

export function tickLabGesture(lab, stage, opId, dt) {
  ensureLabLiquids(lab, stage);
  const spec = getGesture(lab, stage, opId);
  const run = gestureRunState(lab, stage.id, opId);
  const map = liquidMap(benchKey(lab.module, stage.id));
  if (spec.gesture === 'pour') {
    const have = map.get(spec.from) ?? 0;
    const requested = spec.rate * dt;
    const remaining = spec.mode === 'target' ? Math.max(0, spec.targetMl - run.transferred) : requested;
    const moved = spec.refill ? Math.min(requested, remaining) : Math.min(requested, have, remaining);
    if (!spec.refill) map.set(spec.from, have - moved);
    map.set(spec.to, (map.get(spec.to) ?? 0) + moved);
    run.transferred += moved;
    if (spec.overAt && run.transferred > spec.overAt) run.over = true;
    if (!spec.stopOnRelease) run.done = spec.mode === 'target' ? run.transferred >= spec.targetMl - 1e-6 : !spec.refill && have - moved <= 0.05;
  } else if (spec.gesture === 'fill') {
    const added = spec.rate * dt;
    const ml = (map.get(spec.to) ?? 0) + added;
    map.set(spec.to, ml);
    run.transferred += added;
    const measuredMl = spec.windowByAddition ? run.transferred : ml;
    if (spec.overMl && measuredMl > spec.overMl) run.over = true;
  } else {
    run.held += dt * 1000;
    run.done = run.held >= spec.ms;
  }
  return run;
}

/** 松手时结算：fill 类要看是否停在窗口里，pour/hold 类要看是否做满。 */
export function releaseLabGesture(lab, stage, opId) {
  const spec = getGesture(lab, stage, opId);
  const run = gestureRunState(lab, stage.id, opId);
  if (spec.stopOnRelease) {
    run.done = true;
    return run.over ? 'over' : 'ok';
  }
  if (spec.gesture === 'fill') {
    const ml = spec.windowByAddition ? run.transferred : labLiquid(lab, stage.id, spec.to);
    if (ml < spec.window[0]) return 'short';
    run.done = true;
    if (ml > spec.window[1]) run.over = true;
    return run.over ? 'over' : 'ok';
  }
  return run.done ? 'ok' : 'short';
}

export function dropLabGesture(lab, stage, opId) {
  ensureLabLiquids(lab, stage);
  const spec = getGesture(lab, stage, opId);
  const run = gestureRunState(lab, stage.id, opId);
  if (run.done && spec.repeat) {
    run.transferred = 0;
    run.held = 0;
    run.drops = 0;
    run.over = false;
    run.done = false;
  }
  const map = liquidMap(benchKey(lab.module, stage.id));
  const requested = spec.dropMl ?? 0.05;
  const added = spec.from ? Math.min(requested, map.get(spec.from) ?? 0) : requested;
  if (added <= 0) return run;
  if (spec.from) map.set(spec.from, Math.max(0, (map.get(spec.from) ?? 0) - added));
  map.set(spec.to, (map.get(spec.to) ?? 0) + added);
  run.drops += 1;
  run.transferred += added;
  const ml = map.get(spec.to) ?? 0;
  if (spec.drops) run.done = run.drops >= spec.drops;
  else if (spec.window) {
    run.done = ml >= spec.window[0];
    if (ml > spec.window[1]) run.over = true;
  }
  return run;
}

export function finishLabGesture(lab, stage, opId) {
  const run = gestureRunState(lab, stage.id, opId);
  run.done = true;
  return run;
}

export function gestureReadout(lab, stage, opId) {
  const spec = getGesture(lab, stage, opId);
  const run = gestureRunState(lab, stage.id, opId);
  const ml = labLiquid(lab, stage.id, spec.to ?? '');
  if (spec.gesture === 'pour') {
    if (spec.readoutTotal) return `${ml.toFixed(1)} mL ／ 近刻度目标 247.5–249.8 mL（本次 +${run.transferred.toFixed(1)}）`;
    return `已转 ${run.transferred.toFixed(1)} mL${spec.tintAt && run.transferred >= spec.tintAt ? ` · ${spec.tintLabel ?? '显色'}` : ''}`;
  }
  if (spec.gesture === 'fill') {
    const measured = spec.windowByAddition ? run.transferred : ml;
    return `${measured.toFixed(1)} mL ／ 目标 ${spec.window[0]}–${spec.window[1]} mL`;
  }
  if (spec.gesture === 'drop') return `${run.drops} 滴 · ${ml.toFixed(2)} mL`;
  if (spec.gesture === 'stir') return `已搅 ${run.transferred.toFixed(1)} / ${spec.turns} 圈`;
  if (spec.gesture === 'rub') return `已擦 ${Math.floor(run.transferred)} / ${spec.strokes} 下`;
  if (spec.gesture === 'shake') return `已颠倒 ${run.drops} / ${spec.count} 次`;
  if (spec.gesture === 'scoop') return `已放 ${run.drops} / ${spec.portions} 匙`;
  if (spec.gesture === 'tare') return labAttached(lab, stage.id, 'paper') ? '称量纸已放好，可以归零' : '还没放称量纸';
  if (spec.gesture === 'record') return '';
  return `${(Math.min(run.held, spec.ms) / 1000).toFixed(1)} / ${(spec.ms / 1000).toFixed(1)} s`;
}

/** 物理状态：工具插在哪个器材上、灯点没点、药匙里有没有东西。 */
const physics = new Map();
function phys(lab, stageId) {
  const key = benchKey(lab.module, stageId);
  if (!physics.has(key)) physics.set(key, { attached: new Map(), lit: new Set(), loaded: new Map(), active: new Set() });
  return physics.get(key);
}

export function labAttached(lab, stageId, toolId) {
  return phys(lab, stageId).attached.get(toolId) ?? null;
}

export function labPhysicsActive(lab, stage) {
  return phys(lab, stage.id).active.size > 0;
}

export function snapshotLabBench(lab, stage) {
  const key = benchKey(lab.module, stage.id);
  const p = phys(lab, stage.id);
  const runs = {};
  const connected = [];
  for (const operation of stage.operations) {
    if (operation.type !== 'action') continue;
    const run = gestureRun.get(runKey(lab.module, stage.id, operation.id));
    if (run) runs[operation.id] = { ...run };
    if (connections.has(runKey(lab.module, stage.id, operation.id))) connected.push(operation.id);
  }
  return {
    placements: (placements.get(key) ?? []).map((item) => ({ ...item })),
    selectedId: selections.get(key) ?? null,
    liquids: Object.fromEntries(liquids.get(key) ?? []),
    connections: connected,
    runs,
    physics: {
      attached: Object.fromEntries(p.attached),
      lit: [...p.lit],
      loaded: Object.fromEntries(p.loaded),
    },
  };
}

function restoreLabBench(lab, stage, saved) {
  const key = benchKey(lab.module, stage.id);
  const tools = new Set(getStageApparatus(lab, stage).map((tool) => tool.id));
  placements.set(key, Array.isArray(saved.placements) ? saved.placements
    .filter((item) => item && tools.has(item.id) && Number.isFinite(item.x) && Number.isFinite(item.y))
    .map((item) => ({ id: item.id, x: item.x, y: item.y })) : []);
  selections.set(key, tools.has(saved.selectedId) ? saved.selectedId : null);
  liquids.set(key, new Map(Object.entries(saved.liquids ?? {})
    .filter(([id, ml]) => tools.has(id) && Number.isFinite(ml) && ml >= 0)));
  for (const operation of stage.operations) {
    if (operation.type !== 'action') continue;
    const id = runKey(lab.module, stage.id, operation.id);
    if (saved.connections?.includes(operation.id)) connections.add(id);
    const run = saved.runs?.[operation.id];
    if (run) gestureRun.set(id, {
      transferred: Number(run.transferred) || 0,
      held: Number(run.held) || 0,
      drops: Number(run.drops) || 0,
      over: Boolean(run.over),
      done: Boolean(run.done),
    });
  }
  physics.set(key, {
    attached: new Map(Object.entries(saved.physics?.attached ?? {}).filter(([id, target]) => tools.has(id) && tools.has(target))),
    lit: new Set((saved.physics?.lit ?? []).filter((id) => tools.has(id))),
    loaded: new Map(Object.entries(saved.physics?.loaded ?? {}).filter(([id, source]) => tools.has(id) && tools.has(source))),
    active: new Set(),
  });
}

/** 台面上"工具碰到器材"的入口：取药、插棒、点灯、加热、接仪器、放称量纸都在这判定。 */
export function labPhysicalDrop(lab, stage, fromId, toId) {
  if (!fromId || !toId || fromId === toId) return null;
  const p = phys(lab, stage.id);
  if (fromId === 'match' && toId === 'lamp') {
    p.lit.add('lamp');
    return { message: '火柴一划，酒精灯点着了。把灯拖到要加热的器皿下。' };
  }
  for (const operation of stage.operations) {
    if (operation.type !== 'action') continue;
    const spec = getGesture(lab, stage, operation.id);
    const run = gestureRunState(lab, stage.id, operation.id);
    if (run.done) continue;
    if (spec.gesture === 'scoop' && fromId === spec.tool) {
      if (toId === spec.from) {
        p.loaded.set(fromId, spec.from);
        return { message: '药匙舀了一勺样品，再把它拖到要放的地方。' };
      }
      if (toId === spec.to) {
        if (!p.loaded.has(fromId)) return { message: '药匙还是空的，先拖到样品瓶上取一勺。' };
        p.loaded.delete(fromId);
        run.drops += 1;
        if (run.drops >= spec.portions) {
          run.done = true;
          return { opId: operation.id, message: `${spec.portions} 匙都放好了，已记录。` };
        }
        return { message: `放下第 ${run.drops} 匙，还要 ${spec.portions - run.drops} 匙。` };
      }
    }
    if ((spec.gesture === 'stir' || spec.gesture === 'rub') && fromId === spec.tool && toId === spec.to) {
      p.attached.set(fromId, toId);
      return { message: spec.gesture === 'stir' ? '玻璃棒伸进去了：按住液面画圈就能搅。' : '砂纸按上去了：按住来回擦。' };
    }
    if (spec.gesture === 'measure' && spec.tool && fromId === spec.tool && toId === spec.to) {
      p.attached.set(fromId, toId);
      p.active.add(operation.id);
      return { message: '接上了，等读数稳定。', started: true };
    }
    if (spec.gesture === 'heat' && fromId === 'lamp' && toId === spec.to) {
      if (!p.lit.has('lamp')) return { message: '灯还没点着：先把火柴拖到酒精灯上。' };
      p.attached.set('lamp', toId);
      p.active.add(operation.id);
      return { message: '灯就位了，开始加热。', started: true };
    }
    if (spec.gesture === 'use' && fromId === spec.tool && toId === spec.to) {
      run.done = true;
      return { opId: operation.id, message: '做好了，已记进操作记录。' };
    }
    if (spec.gesture === 'tare' && fromId === 'paper' && toId === spec.to) {
      p.attached.set('paper', toId);
      return { message: '称量纸放好了，点天平上的"归零"去皮。' };
    }
  }
  return null;
}

/** 附着的工具被拖到空处 = 拿开。 */
export function labDetach(lab, stageId, toolId) {
  return phys(lab, stageId).attached.delete(toolId);
}

export function labMotionTarget(lab, stage, objectId) {
  const p = phys(lab, stage.id);
  for (const operation of stage.operations) {
    if (operation.type !== 'action') continue;
    const spec = getGesture(lab, stage, operation.id);
    if ((spec.gesture === 'stir' || spec.gesture === 'rub') && spec.to === objectId
      && p.attached.get(spec.tool) === objectId && !gestureRunState(lab, stage.id, operation.id).done) {
      return { opId: operation.id, kind: spec.gesture };
    }
  }
  return null;
}

export function stirLabMotion(lab, stage, opId, radians) {
  const spec = getGesture(lab, stage, opId);
  const run = gestureRunState(lab, stage.id, opId);
  run.transferred += Math.abs(radians) / (Math.PI * 2);
  if (run.transferred >= spec.turns) run.done = true;
  return run;
}

export function rubLabMotion(lab, stage, opId, distancePx) {
  const spec = getGesture(lab, stage, opId);
  const run = gestureRunState(lab, stage.id, opId);
  run.transferred += distancePx / 70;
  if (run.transferred >= spec.strokes) run.done = true;
  return run;
}

export function shakeLabOp(lab, stage, objectId) {
  for (const operation of stage.operations) {
    if (operation.type !== 'action') continue;
    const spec = getGesture(lab, stage, operation.id);
    if (spec.gesture === 'shake' && spec.to === objectId && !gestureRunState(lab, stage.id, operation.id).done) return operation.id;
  }
  return null;
}

export function shakeLabMotion(lab, stage, opId) {
  const spec = getGesture(lab, stage, opId);
  const run = gestureRunState(lab, stage.id, opId);
  run.drops += 1;
  if (run.drops >= spec.count) run.done = true;
  return run;
}

export function tareLab(lab, stage, opId) {
  const spec = getGesture(lab, stage, opId);
  if (spec.gesture !== 'tare' || !labAttached(lab, stage.id, 'paper')) return false;
  gestureRunState(lab, stage.id, opId).done = true;
  return true;
}

export function startLabMeasure(lab, stage, opId) {
  const spec = getGesture(lab, stage, opId);
  if (spec.gesture !== 'measure' || spec.tool) return false;
  phys(lab, stage.id).active.add(opId);
  return true;
}

/** 加热和测量随时间推进；返回这一轮刚完成的操作。 */
export function tickLabPhysics(lab, stage, dt) {
  const p = phys(lab, stage.id);
  const done = [];
  for (const opId of [...p.active]) {
    const spec = getGesture(lab, stage, opId);
    const run = gestureRunState(lab, stage.id, opId);
    run.held += dt * 1000;
    if (run.held >= spec.ms) {
      run.done = true;
      p.active.delete(opId);
      done.push(opId);
    }
  }
  return done;
}

function defaultSpot(index) {
  return { x: 10 + (index % 4) * 22, y: 8 + Math.floor(index / 4) * 26 };
}

function doneCounts(state) {
  const count = new Map();
  for (const entry of state.log) count.set(entry.operationId, (count.get(entry.operationId) ?? 0) + 1);
  return count;
}

/** 重新进入阶段时，把日志里操作过的器材摆回台面。 */
export function ensureLabBench(lab, stage, state) {
  const key = benchKey(lab.module, stage.id);
  if (placements.has(key)) return;
  const saved = state.values.labBenches?.[stage.id];
  if (saved) {
    restoreLabBench(lab, stage, saved);
    return;
  }
  const counts = doneCounts(state);
  const used = getStageApparatus(lab, stage).filter((tool) => tool.operations.some((id) => counts.get(id)));
  placements.set(key, used.map((tool, index) => ({ id: tool.id, ...defaultSpot(index) })));
}

export function placeLabTool(lab, stage, toolId, position) {
  const key = benchKey(lab.module, stage.id);
  const list = [...(placements.get(key) ?? [])];
  const existing = list.find((item) => item.id === toolId);
  if (!existing) list.push({ id: toolId, ...(position ?? defaultSpot(list.length)) });
  else if (position) Object.assign(existing, position);
  placements.set(key, list);
  selections.set(key, toolId);
}

export function moveLabObject(lab, stageId, toolId, position) {
  const key = benchKey(lab.module, stageId);
  const list = placements.get(key);
  if (!list) return;
  for (const item of list) if (item.id === toolId) Object.assign(item, position);
  selections.set(key, toolId);
}

export function selectLabTool(lab, stageId, toolId) {
  selections.set(benchKey(lab.module, stageId), toolId ?? null);
}

export function removeLabTool(lab, stageId, toolId) {
  const key = benchKey(lab.module, stageId);
  placements.set(key, (placements.get(key) ?? []).filter((item) => item.id !== toolId));
  if (selections.get(key) === toolId) selections.set(key, null);
}

export function resetLabBench(moduleId) {
  for (const key of [...placements.keys()]) {
    if (key.startsWith(`${moduleId}::`)) {
      placements.delete(key);
      selections.delete(key);
      liquids.delete(key);
      physics.delete(key);
    }
  }
  for (const key of [...connections]) if (key.startsWith(`${moduleId}::`)) connections.delete(key);
  for (const key of [...gestureRun.keys()]) if (key.startsWith(`${moduleId}::`)) gestureRun.delete(key);
}

function operationState(operation, values, count) {
  if (operation.type === 'select') {
    const option = operation.options.find((item) => String(typeof item === 'object' ? item.value : item) === String(values[operation.key] ?? ''));
    return option ? (typeof option === 'object' ? option.label : option) : '还没设定';
  }
  if (operation.type === 'number') {
    const value = values[operation.key];
    return Number.isFinite(Number(value)) && value !== null && value !== ''
      ? `${value} ${operation.unit ?? ''}`.trim() : '还没填';
  }
  return count > 0 ? `已做 ${count} 次` : '还没做';
}

function renderToolControl(operation, values, count, ctx) {
  if (operation.type === 'select') {
    return `<div class="titration-control"><h3>${text(operation.label)}</h3>
      <div class="lab-field-row"><select data-capstone-field="${text(operation.id)}" aria-label="${text(operation.label)}">${optionList(operation.options, values[operation.key])}</select>
      <button class="lab-execute" data-capstone-operation="${text(operation.id)}">记录</button></div>
      <p class="lab-op-state">当前：${text(operationState(operation, values, count))}</p></div>`;
  }
  if (operation.type === 'number') {
    return `<div class="titration-control"><h3>${text(operation.label)}${operation.unit ? `（${text(operation.unit)}）` : ''}</h3>
      <div class="lab-field-row"><span class="lab-number"><input data-capstone-field="${text(operation.id)}" type="number" min="${operation.min}" max="${operation.max}" step="${operation.step ?? 'any'}" value="${text(values[operation.key] ?? '')}" aria-label="${text(operation.label)}" /><small>${text(operation.unit ?? '')}</small></span>
      <button class="lab-execute" data-capstone-operation="${text(operation.id)}">记录</button></div>
      <p class="lab-op-state">当前：${text(operationState(operation, values, count))}</p></div>`;
  }
  const spec = getGesture(ctx.lab, ctx.stage, operation.id);
  const run = gestureRunState(ctx.lab, ctx.stage.id, operation.id);
  const id = operation.id;
  const readout = `<p class="pour-pair"><strong>${text(spec.pair ?? ctx.shortOf(spec.to) ?? operation.label)}</strong><span data-lab-readout="${text(id)}">${text(gestureReadout(ctx.lab, ctx.stage, id))}</span></p>`;
  if (spec.gesture === 'record') {
    return `<div class="titration-control"><h3>${text(operation.label)}</h3>
      <p class="lab-op-state">${text(spec.hint)}</p>
      <button class="lab-execute" data-lab-record="${text(id)}" ${run.done ? 'disabled' : ''}>${run.done ? '已记录' : '记录这一步'}</button></div>`;
  }
  if (spec.gesture === 'tare') {
    const paper = labAttached(ctx.lab, ctx.stage.id, 'paper');
    return `<div class="titration-control"><h3>${text(operation.label)}</h3>${readout}
      <p class="lab-op-state">把称量纸拖到天平盘上，再点归零。</p>
      <button class="lab-execute" data-lab-tare="${text(id)}" ${paper && !run.done ? '' : 'disabled'}>${run.done ? '已归零' : '调平 / 归零'}</button></div>`;
  }
  if (spec.gesture === 'measure' && !spec.tool) {
    return `<div class="titration-control"><h3>${text(operation.label)}</h3>${readout}
      <p class="lab-op-state">仪器自己走，你盯着读数；走完会记进日志。</p>
      <button class="lab-execute" data-lab-start="${text(id)}" ${run.done ? 'disabled' : ''}>${run.done ? '已完成' : '开始'}</button></div>`;
  }
  const physicalHints = {
    stir: labAttached(ctx.lab, ctx.stage.id, spec.tool) === spec.to
      ? `按住${ctx.shortOf(spec.to)}的液面画圈，搅满 ${spec.turns} 圈`
      : `把${ctx.shortOf(spec.tool)}拖到${ctx.shortOf(spec.to)}里`,
    rub: labAttached(ctx.lab, ctx.stage.id, spec.tool) === spec.to
      ? `按住${ctx.shortOf(spec.to)}来回擦 ${spec.strokes} 下`
      : `把${ctx.shortOf(spec.tool)}拖到${ctx.shortOf(spec.to)}上`,
    shake: `拿住${ctx.shortOf(spec.to)}上下拖动，来回颠倒 ${spec.count} 次`,
    scoop: `药匙拖到${ctx.shortOf(spec.from)}上取一勺，再拖到${ctx.shortOf(spec.to)}上放下，共 ${spec.portions} 匙`,
    heat: `火柴拖到酒精灯上点燃，再把灯拖到${ctx.shortOf(spec.to)}下加热`,
    measure: `把${ctx.shortOf(spec.tool)}拖到${ctx.shortOf(spec.to)}上，等读数稳定`,
    use: `把${ctx.shortOf(spec.tool)}拖到${ctx.shortOf(spec.to)}上完成这一步`,
  };
  if (physicalHints[spec.gesture]) {
    return `<div class="titration-control"><h3>${text(operation.label)}</h3>${readout}
      <p class="lab-op-state">${text(physicalHints[spec.gesture])}</p>
      <p class="lab-op-state">${run.done ? '已完成' : '要自己动手做，做完自动记进日志'}</p></div>`;
  }
  if (spec.gesture === 'drop') {
    return `<div class="titration-control"><h3>${text(operation.label)}</h3>${readout}
      <div class="pour-actions"><button data-lab-drop="${text(id)}" ${run.done && !spec.repeat ? 'disabled' : ''}>滴一滴 ${spec.dropMl} mL</button>${spec.manualDone ? `<button data-lab-done="${text(id)}" ${run.drops >= (spec.minDrops ?? 1) && !run.done ? '' : 'disabled'}>完成此步</button>` : ''}</div>
      <p class="lab-op-state">${run.done ? (run.over ? '⚠ 已记录，但加过了头' : (spec.repeat ? '这一滴已记录，可继续滴加' : '已完成')) : `已滴 ${run.drops} 滴，点一下加一滴`}</p></div>`;
  }
  const verb = spec.gesture === 'pour' ? '按住倾倒' : spec.gesture === 'fill' ? '按住加水' : (spec.verb ?? '按住操作');
  const hint = spec.gesture === 'pour' ? `${ctx.shortOf(spec.from)} → ${ctx.shortOf(spec.to)}，${spec.stopOnRelease ? '到你要的体积就松手' : '倒空松手'}`
    : spec.gesture === 'fill' ? `加到 ${spec.window[0]}–${spec.window[1]} mL 之间松手`
    : (spec.hint ?? '按住不松，直到做满');
  const connected = spec.gesture !== 'pour' || labConnected(ctx.lab, ctx.stage.id, id);
  return `<div class="titration-control"><h3>${text(operation.label)}</h3>
    ${spec.gesture === 'pour' ? `<p class="lab-op-state">${connected ? '已建立连接' : `未连接：把${ctx.shortOf(spec.from)}拖到${ctx.shortOf(spec.to)}上`}</p>` : ''}
    ${readout}
    <button class="stopcock-hold" data-lab-hold="${text(id)}" ${connected && !run.done ? '' : 'disabled'}><span class="stopcock-hold-icon">${icon('flask', 17)}</span><strong>${text(verb)}</strong><small>${text(hint)}</small></button>
    <p class="lab-op-state">${run.done ? (run.over ? '⚠ 已完成，但操作有偏差，报告里要解释' : '已完成') : ''}</p></div>`;
}

function renderPanel(tool, operations, values, counts, ctx) {
  if (!tool) {
    return `<div class="selected-empty">${icon('flask', 30)}<h3>台面上还没选器材</h3><p>从左侧器材架把器材拖到台面（轻点也会放上），再点台面上的器材，这里就会出现它能做的操作。</p></div>`;
  }
  const actions = operations.filter((operation) => operation.type === 'action');
  const fields = operations.filter((operation) => operation.type !== 'action');
  return `<div class="lab-panel-main"><div class="selected-heading"><span>当前选中</span><strong>${text(tool.name)}</strong></div>
    <p class="selected-tip">${text(tool.note)}</p>
    ${fields.map((operation) => renderToolControl(operation, values, counts.get(operation.id) ?? 0, ctx)).join('')}
    ${actions.length ? `<div class="titration-control"><h3>可以做的操作</h3>${actions.map((operation) => renderToolControl(operation, values, counts.get(operation.id) ?? 0, ctx)).join('')}</div>` : ''}
    <button class="return-instrument" data-lab-remove="${text(tool.id)}">${icon('reset', 14)}收回这件器材</button></div>`;
}

const DEFAULT_CAPACITY = {
  beaker: 100, flask: 100, volumetric: 250, cylinder: 50, buret: 50, dropper: 5,
  pipette: 25, tube: 40, bottle: 50, dish: 50, bath: 60, calorimeter: 100, mortar: 100, trough: 250,
};

function toolCapacity(lab, stage, tool) {
  if (tool.capacity) return tool.capacity;
  const targets = [];
  for (const operation of stage.operations) {
    const spec = getGesture(lab, stage, operation.id);
    if (spec.to !== tool.id) continue;
    if (spec.window) targets.push(spec.window[1]);
    if (spec.overMl) targets.push(spec.overMl);
    if (spec.targetMl) targets.push(spec.targetMl);
  }
  const start = getStartMl(lab, stage, tool.id);
  if (targets.length) return Math.max(...targets, start) * 1.08;
  return Math.max(DEFAULT_CAPACITY[tool.kind] ?? 100, start * 1.2);
}

function toolColor(lab, stage, tool) {
  for (const operation of stage.operations) {
    const spec = getGesture(lab, stage, operation.id);
    if (spec.to === tool.id && spec.tintAt && gestureRunState(lab, stage.id, operation.id).transferred >= spec.tintAt) return '#e5a0aa';
  }
  if (tool.color) return tool.color;
  return ['flask', 'tube', 'bottle', 'mortar'].includes(tool.kind) ? '#76bdb7' : '#a8d4e4';
}

function renderBenchObject(tool, operations, values, counts, selected, extra) {
  const done = operations.filter((operation) => (counts.get(operation.id) ?? 0) > 0).length;
  const single = operations.length === 1 ? operationState(operations[0], values, counts.get(operations[0].id) ?? 0) : `${done}/${operations.length} 步已做`;
  const volume = tool.ml > 0.05 ? `${tool.ml.toFixed(tool.ml < 10 ? 1 : 0)} mL` : '';
  const status = [volume, extra].filter(Boolean).join(' · ') || single;
  return `<div class="titration-object ${labSizeClass(tool.kind)} ${selected ? 'is-selected' : ''}" style="left:${tool.x}%;top:${tool.y}%" tabindex="0" role="button" aria-label="选中并拖动${text(tool.name)}" data-lab-object="${text(tool.id)}" data-lab-kind="${text(tool.kind)}">
    <span class="object-selection-label">${text(tool.short)}</span>
    ${labBenchGraphic(tool.kind, status, { ml: tool.ml, capacity: tool.capacity, color: tool.color })}
    ${done === operations.length && operations.length ? '<span class="object-observation is-complete">这一步的器材已用完</span>' : ''}
  </div>`;
}

export function renderLabBenchObjects(lab, stage, state) {
  ensureLabBench(lab, stage, state);
  ensureLabLiquids(lab, stage);
  const key = benchKey(lab.module, stage.id);
  const tools = getStageApparatus(lab, stage);
  const byId = new Map(tools.map((tool) => [tool.id, tool]));
  const placed = placements.get(key) ?? [];
  const selectedId = selections.get(key);
  const counts = doneCounts(state);
  const p = phys(lab, stage.id);
  if (!placed.length) return `<div class="empty-bench"><span>${icon('flask', 44)}</span><h3>实验台还是空的</h3><p>从左侧器材架把本阶段要用的器材拖到台面（轻点也会放上）。点台面上的器材，右边就是它能做的操作——读数和原始数据会随操作实时更新。</p></div>`;
  return placed.map((item) => {
    const tool = byId.get(item.id);
    if (!tool) return '';
    const extra = p.loaded.has(item.id) ? '装着样品'
      : p.lit.has(item.id) ? (p.attached.has(item.id) ? '已点燃 · 加热中' : '已点燃')
      : p.attached.has(item.id) ? '已就位' : '';
    const operations = stage.operations.filter((operation) => tool.operations.includes(operation.id));
    return renderBenchObject({
      ...tool, x: item.x, y: item.y, ml: labLiquid(lab, stage.id, item.id),
      capacity: toolCapacity(lab, stage, tool), color: toolColor(lab, stage, tool),
    }, operations, state.values, counts, selectedId === tool.id, extra);
  }).join('');
}

export function renderLabStatusValues(instrument, live = '') {
  return `${(instrument.metrics ?? []).map((metric) => `<span>${text(metric.label)}<strong class="${metric.tone ? `is-${text(metric.tone)}` : ''}">${text(metric.value)}</strong></span>`).join('')}${live ? `<span>正在操作<strong>${text(live)}</strong></span>` : ''}`;
}

export function renderLabBench(lab, module, stage, state, instrument) {
  const key = benchKey(lab.module, stage.id);
  const tools = getStageApparatus(lab, stage);
  const counts = doneCounts(state);
  ensureLabBench(lab, stage, state);
  ensureLabLiquids(lab, stage);
  const placed = placements.get(key) ?? [];
  const placedIds = new Set(placed.map((item) => item.id));
  const selectedId = selections.get(key);
  const selected = placed.some((item) => item.id === selectedId)
    ? tools.find((tool) => tool.id === selectedId) ?? null : null;
  const byId = new Map(tools.map((tool) => [tool.id, tool]));
  const ctx = { lab, stage, shortOf: (id) => byId.get(id)?.short ?? id };
  const operationOf = new Map();
  for (const tool of tools) for (const id of tool.operations) operationOf.set(id, tool.id);
  const instruments = tools.filter((tool) => !tool.reagent);
  const reagents = tools.filter((tool) => tool.reagent);

  return `<section class="titration-simulator lab-simulator" aria-label="可自由操作的${text(stage.title)}实验台">
    <div class="simulator-heading"><div><span class="live-dot"></span><strong>${text(instrument.title)}</strong></div><span>${text(instrument.status)}</span></div>
    <div class="titration-statusbar lab-statusbar" data-lab-statusbar>${renderLabStatusValues(instrument)}</div>
    <div class="titration-playground">
      <aside class="titration-shelf" aria-label="器材与试剂侧边栏">
        <section><h3>器材架</h3><p>拖到台面，或轻点添加</p><div class="shelf-tools">${instruments.map((tool) => `<button data-lab-tool="${text(tool.id)}" class="${placedIds.has(tool.id) ? 'is-placed' : ''}"><span>${labShelfIcon(tool.kind)}</span><strong>${text(tool.short)}</strong><small>${text(tool.name)}</small></button>`).join('')}</div></section>
        ${reagents.length ? `<section><h3>试剂架</h3><p>整瓶搬上台面再用</p><div class="shelf-reagents">${reagents.map((tool) => `<button data-lab-reagent="${text(tool.id)}" class="${placedIds.has(tool.id) ? 'is-placed' : ''}">${labShelfIcon(tool.kind)}<span><strong>${text(tool.short)}</strong><small>${text(tool.note)}</small></span></button>`).join('')}</div></section>` : ''}
        <section><h3>本阶段步骤</h3><p>顺序由你决定，点一下会选中对应器材</p><ol class="lab-checklist">${stage.operations.map((operation, index) => {
          const count = counts.get(operation.id) ?? 0;
          const owner = byId.get(operationOf.get(operation.id));
          return `<li class="${count > 0 ? 'is-done' : ''}"><button data-lab-step="${text(owner?.id ?? '')}"><span>${count > 0 ? icon('check', 11) : index + 1}</span><em>${text(operation.label)}</em></button></li>`;
        }).join('')}</ol></section>
      </aside>
      <div class="titration-bench lab-bench" data-lab-dropzone>
        <div class="bench-wall"><span>CHEMLAB · ${text(module.title)} BENCH</span><i></i></div>
        ${renderLabBenchObjects(lab, stage, state)}
        <div class="bench-surface"></div>
      </div>
      <aside class="selected-instrument-panel lab-panel" aria-label="选中器材与操作">
        ${renderPanel(selected, selected ? stage.operations.filter((operation) => selected.operations.includes(operation.id)) : [], state.values, counts, ctx)}
        <div class="titration-control lab-note-card"><h3>实验提示</h3><p class="selected-tip">${text(instrument.note)}</p></div>
        <div class="bench-gesture-note"><strong>这块台面怎样用</strong><p>器材用鼠标拖动摆放；动作都要亲手做：药匙取药、玻璃棒画圈搅拌、火柴点灯再加热、拿住瓶子上下摇。系统不拦你跳步骤或留下误差——操作记录会如实保存，报告里要用自己的数据说明后果。</p></div>
      </aside>
    </div>
    <div class="titration-mobile-hint">手机端可轻点器材架添加器材；轻点台面器材后在下方操作。</div>
  </section>`;
}
