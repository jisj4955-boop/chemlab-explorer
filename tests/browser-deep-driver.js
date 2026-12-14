export async function installDeepDriver() {
  const [{ getCapstoneLab }, { getStageApparatus, getGesture }, { createCapstoneState }] = await Promise.all([
    import('/src/data/capstones.js'),
    import('/src/data/labApparatus.js'),
    import('/src/core/capstoneMachine.js'),
  ]);
  const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
  const point = (element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };
  const click = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error(`缺少 ${selector}`);
    element.click();
    return element;
  };
  const api = {
    state: () => {
      const moduleId = location.hash.match(/module\/([\w-]+)/)[1];
      const storageKey = new URLSearchParams(location.search).get('test') === '1'
        ? 'chemlab-progress-test-v1'
        : 'chemlab-progress-v1';
      return JSON.parse(localStorage.getItem(storageKey) ?? '{}').capstoneLabs?.[moduleId] ?? createCapstoneState(getCapstoneLab(moduleId));
    },
    context: () => {
      const lab = getCapstoneLab(location.hash.match(/module\/([\w-]+)/)[1]);
      const state = api.state();
      return { lab, state, stage: lab.stages[state.activeStage] };
    },
    go: async (moduleId) => {
      location.hash = `#/module/${moduleId}/lab`;
      await wait(120);
      return api.context().lab.module;
    },
    placeAll: async () => {
      document.querySelector('[data-lab-dropzone]')?.scrollIntoView({ block: 'center' });
      const { lab, stage } = api.context();
      for (const tool of getStageApparatus(lab, stage)) {
        const attribute = tool.reagent ? 'lab-reagent' : 'lab-tool';
        const element = document.querySelector(`[data-${attribute}="${tool.id}"]`);
        if (!element) throw new Error(`架上缺少 ${tool.id}`);
        if (!element.classList.contains('is-placed')) {
          element.click();
          await wait(20);
        }
      }
      return api.context().stage.id;
    },
    show: (operationId) => {
      const selector = `[data-lab-hold="${operationId}"], [data-lab-record="${operationId}"], [data-lab-tare="${operationId}"], [data-lab-start="${operationId}"], [data-lab-drop="${operationId}"], [data-capstone-field="${operationId}"]`;
      if (document.querySelector(selector)) return;
      const { lab, stage } = api.context();
      for (const tool of getStageApparatus(lab, stage)) {
        const object = document.querySelector(`[data-lab-object="${tool.id}"]`);
        if (!object) continue;
        object.click();
        if (document.querySelector(selector)) return;
      }
      throw new Error(`找不到操作 ${operationId}`);
    },
    drag: async (from, to) => {
      document.querySelector('[data-lab-dropzone]')?.scrollIntoView({ block: 'center' });
      const source = document.querySelector(`[data-lab-object="${from}"]`);
      const target = document.querySelector(`[data-lab-object="${to}"]`);
      if (!source || !target) throw new Error(`拖拽缺少 ${from} → ${to}`);
      const a = point(source);
      const b = point(target);
      source.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 81, clientX: a.x, clientY: a.y }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 81, clientX: a.x + 12, clientY: a.y + 12 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 81, clientX: b.x, clientY: b.y }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 81, clientX: b.x, clientY: b.y }));
      await wait(30);
    },
    clearAttached: async (containerId) => {
      const { stage, state } = api.context();
      const attached = Object.entries(state.values.labBenches[stage.id].physics?.attached ?? {})
        .filter(([, target]) => target === containerId)
        .map(([tool]) => tool);
      const zone = document.querySelector('[data-lab-dropzone]');
      if (!zone) return;
      const bounds = zone.getBoundingClientRect();
      for (const tool of attached) {
        const source = document.querySelector(`[data-lab-object="${tool}"]`);
        if (!source) continue;
        const a = point(source);
        source.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 80, clientX: a.x, clientY: a.y }));
        window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 80, clientX: a.x + 12, clientY: a.y + 12 }));
        window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 80, clientX: bounds.right - 8, clientY: bounds.bottom - 8 }));
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 80, clientX: bounds.right - 8, clientY: bounds.bottom - 8 }));
        await wait(30);
      }
    },
    begin: (operationId) => {
      api.show(operationId);
      const button = click(`[data-lab-hold="${operationId}"]`);
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 91, buttons: 1 }));
      return Boolean(document.querySelector('[data-flowing]'));
    },
    end: () => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 91 }));
      return api.state().log.at(-1);
    },
    holdFor: async (operationId, ms) => {
      await api.act(operationId);
      await wait(ms);
      if (document.querySelector('[data-flowing]')) api.end();
      await wait(30);
      return api.context().state.values.labBenches[api.context().stage.id].runs[operationId];
    },
    holdUntil: async (operationId, target) => {
      await api.act(operationId);
      const started = performance.now();
      while (document.querySelector('[data-flowing]')) {
        const text = document.querySelector(`[data-lab-readout="${operationId}"]`)?.textContent ?? '0';
        const value = Number.parseFloat(text.match(/-?\d+(?:\.\d+)?/)?.[0] ?? '0');
        if (value >= target) api.end();
        else if (performance.now() - started > 30000) throw new Error(`按住超时 ${operationId}: ${value}`);
        else await wait(20);
      }
      await wait(30);
      return api.context().state.values.labBenches[api.context().stage.id].runs[operationId];
    },
    field: (operationId, value) => {
      api.show(operationId);
      const input = click(`[data-capstone-field="${operationId}"]`);
      input.value = String(value);
      input.dispatchEvent(new Event('change', { bubbles: true }));
      click(`[data-capstone-operation="${operationId}"]`);
    },
    record: (operationId) => {
      api.show(operationId);
      click(`[data-lab-record="${operationId}"]`);
    },
    tare: async (operationId) => {
      const { lab, stage } = api.context();
      const spec = getGesture(lab, stage, operationId);
      await api.drag('paper', spec.to);
      api.show(operationId);
      click(`[data-lab-tare="${operationId}"]`);
    },
    drop: (operationId) => {
      api.show(operationId);
      click(`[data-lab-drop="${operationId}"]`);
    },
    done: (operationId) => {
      api.show(operationId);
      click(`[data-lab-done="${operationId}"]`);
    },
    motion: async (operationId) => {
      const { lab, stage } = api.context();
      const spec = getGesture(lab, stage, operationId);
      if (spec.tool) await api.drag(spec.tool, spec.to);
      const target = document.querySelector(`[data-lab-object="${spec.to}"]`);
      if (!target) throw new Error(`台面缺少 ${spec.to}`);
      const p = point(target);
      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 82, clientX: p.x + 30, clientY: p.y }));
      if (spec.gesture === 'stir') {
        for (let turn = 0; turn < spec.turns + 1; turn += 1) {
          for (let index = 1; index <= 16; index += 1) {
            const angle = index * Math.PI / 8;
            window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 82, clientX: p.x + 35 * Math.cos(angle), clientY: p.y + 35 * Math.sin(angle) }));
          }
        }
      } else if (spec.gesture === 'rub') {
        for (let index = 0; index < spec.strokes + 2; index += 1) {
          window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 82, clientX: p.x + (index % 2 ? 35 : -35), clientY: p.y }));
        }
      } else if (spec.gesture === 'shake') {
        for (let index = 0; index < spec.count * 2 + 2; index += 1) {
          window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 82, clientX: p.x, clientY: p.y + (index % 2 ? 70 : -70) }));
        }
      }
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 82 }));
      await wait(30);
    },
    scoop: async (operationId) => {
      const { lab, stage } = api.context();
      const spec = getGesture(lab, stage, operationId);
      for (let index = 0; index < spec.portions; index += 1) {
        await api.drag(spec.tool, spec.from);
        await api.drag(spec.tool, spec.to);
      }
    },
    use: async (operationId) => {
      const { lab, stage } = api.context();
      const spec = getGesture(lab, stage, operationId);
      await api.clearAttached(spec.tool);
      await api.drag(spec.tool, spec.to);
    },
    measure: async (operationId) => {
      const { lab, stage } = api.context();
      const spec = getGesture(lab, stage, operationId);
      if (spec.tool) {
        await api.clearAttached(spec.tool);
        await api.drag(spec.tool, spec.to);
      } else {
        api.show(operationId);
        click(`[data-lab-start="${operationId}"]`);
      }
      const started = performance.now();
      while (!api.state().values.labBenches[stage.id].runs[operationId]?.done) {
        if (performance.now() - started > Math.max(7000, spec.ms + 4000)) throw new Error(`读数超时 ${operationId}`);
        await wait(40);
      }
    },
    heat: async (operationId) => {
      const { lab, stage } = api.context();
      const spec = getGesture(lab, stage, operationId);
      const bench = api.state().values.labBenches[stage.id];
      if (!bench.physics.lit.includes('lamp')) await api.drag('match', 'lamp');
      await api.drag('lamp', spec.to);
      const started = performance.now();
      while (!api.state().values.labBenches[stage.id].runs[operationId]?.done) {
        if (performance.now() - started > 7000) throw new Error(`加热超时 ${operationId}`);
        await wait(40);
      }
      await wait(150);
    },
    act: async (operationId, value) => {
      const { lab, stage, state } = api.context();
      const operation = stage.operations.find((item) => item.id === operationId);
      if (!operation) throw new Error(`阶段 ${stage.id} 没有 ${operationId}`);
      if (operation.type === 'number' || operation.type === 'select') return api.field(operationId, value);
      const spec = getGesture(lab, stage, operationId);
      if (spec.gesture === 'record') return api.record(operationId);
      if (spec.gesture === 'tare') return api.tare(operationId);
      if (spec.gesture === 'scoop') return api.scoop(operationId);
      if (['stir', 'rub', 'shake'].includes(spec.gesture)) return api.motion(operationId);
      if (spec.gesture === 'use') return api.use(operationId);
      if (spec.gesture === 'measure') return api.measure(operationId);
      if (spec.gesture === 'heat') return api.heat(operationId);
      if (spec.gesture === 'drop') return api.drop(operationId);
      if (spec.gesture === 'pour' || spec.gesture === 'fill') {
        if (spec.gesture === 'pour' && !state.values.labBenches[stage.id].connections.includes(operationId)) {
          await api.clearAttached(spec.from);
          await api.drag(spec.from, spec.to);
        }
        api.begin(operationId);
        if (spec.gesture === 'pour' && !spec.stopOnRelease) {
          const started = performance.now();
          while (document.querySelector('[data-flowing]')) {
            if (performance.now() - started > 12000) throw new Error(`倾倒超时 ${operationId}`);
            await wait(30);
          }
          await wait(30);
          return api.state().values.labBenches[stage.id].runs[operationId];
        }
        return true;
      }
      throw new Error(`未支持 ${spec.gesture}`);
    },
    inspect: () => {
      const { lab, stage, state } = api.context();
      return {
        module: lab.module,
        stage: stage.id,
        completed: state.completedStages,
        operations: stage.operations.map((operation) => ({ id: operation.id, type: operation.type, key: operation.key, options: operation.options, spec: getGesture(lab, stage, operation.id) })),
        bench: state.values.labBenches?.[stage.id],
      };
    },
    complete: async () => {
      const before = api.context();
      click('[data-action="capstone-complete-stage"]');
      await wait();
      const after = api.state();
      if (!after.completedStages.includes(before.stage.id)) throw new Error(`阶段未完成 ${before.stage.id}`);
      return { requested: before.stage.id, completed: after.completedStages, activeStage: after.activeStage };
    },
    monoAdd: async (type, reagent = null) => {
      click(reagent ? `[data-titration-reagent="${reagent}"]` : `[data-titration-tool="${type}"]`);
      await wait(30);
      return api.state().values.mono.selectedId;
    },
    monoPair: async (source, target) => {
      if (api.state().values.mono.pair) {
        click('[data-pair-clear="1"]');
        await wait(20);
      }
      click(`[data-titration-object="${source}"]`);
      await wait(20);
      click(`[data-titration-object="${target}"]`);
      await wait(20);
      return api.state().values.mono.pair;
    },
    monoPour: async (ml) => {
      if (ml > 50) throw new Error('单次浏览器倾倒最多 50 mL，请分次真实松手');
      const button = document.querySelector('[data-titration-pour]');
      if (!button) throw new Error('先配好倾倒来源和目标');
      const mono = api.state().values.mono;
      const target = mono.objects.find((item) => item.id === mono.pair?.target);
      const source = mono.objects.find((item) => item.id === mono.pair?.source);
      const goal = Math.min(target.capacity, target.contents.ml + ml, target.contents.ml + source.contents.ml);
      button.setPointerCapture = () => {};
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 93, buttons: 1 }));
      const started = performance.now();
      while (document.querySelector('[data-titration-pour][data-flowing]')) {
        const value = Number.parseFloat(document.querySelector('[data-live-pair]')?.textContent ?? '0');
        const displayedGoal = target.type === 'tray' ? Math.round(goal) : goal;
        if (value >= displayedGoal - 0.001) break;
        if (performance.now() - started > 45000) throw new Error(`单分子膜倾倒超时：目标 ${displayedGoal}，当前 ${value}`);
        await wait(50);
      }
      button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 93 }));
      await wait(40);
      return api.state().values.mono;
    },
    monoDrops: async (count) => {
      if (count > 60) throw new Error('单次浏览器滴加最多 60 滴，请分次真实松手');
      const button = document.querySelector('[data-titration-pour]');
      if (!button) throw new Error('先把滴管配对到目标容器');
      const mono = api.state().values.mono;
      const target = mono.objects.find((item) => item.id === mono.pair?.target);
      const baseDrops = target.type === 'tray' ? mono.totalDrops : mono.calibDrops;
      const goalDrops = baseDrops + count;
      const goalVolume = target.contents.ml + count * 0.02;
      button.setPointerCapture = () => {};
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 94, buttons: 1 }));
      const started = performance.now();
      while (document.querySelector('[data-titration-pour][data-flowing]')) {
        const drops = target.type === 'tray'
          ? Number.parseInt(document.querySelector('[data-live-drops]')?.textContent ?? '0', 10)
          : Number.parseInt(document.querySelector('[data-live-pair]')?.textContent.match(/·\s*(\d+)\s*滴/)?.[1] ?? '0', 10);
        const volume = Number.parseFloat(document.querySelector('[data-live-pair]')?.textContent ?? '0');
        if (drops >= goalDrops || (target.type === 'cylinder' && volume >= goalVolume - 0.001)) break;
        if (performance.now() - started > 45000) throw new Error(`单分子膜滴加超时：目标 ${goalDrops} 滴，当前 ${drops} 滴`);
        await wait(50);
      }
      button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 94 }));
      await wait(40);
      return api.state().values.mono;
    },
    monoSelect: async (id) => {
      if (api.state().values.mono.pair) {
        click('[data-pair-clear="1"]');
        await wait(20);
      }
      click(`[data-titration-object="${id}"]`);
      await wait(20);
      click(`[data-titration-object="${id}"]`);
      await wait(20);
    },
    monoMove: async (id, x, y) => {
      const source = document.querySelector(`[data-titration-object="${id}"]`);
      const zone = document.querySelector('[data-titration-dropzone]');
      zone.scrollIntoView({ block: 'center' });
      const a = point(source);
      const rect = zone.getBoundingClientRect();
      const b = { x: rect.left + rect.width * x / 100, y: rect.top + rect.height * y / 100 };
      source.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 96, clientX: a.x, clientY: a.y }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 96, clientX: a.x + 12, clientY: a.y + 12 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 96, clientX: b.x, clientY: b.y }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 96, clientX: b.x, clientY: b.y }));
      await wait(40);
      return api.state().values.mono.objects.find((item) => item.id === id);
    },
    monoPowder: async (trayId) => {
      const source = document.querySelector('[data-titration-reagent="powder"]');
      source.scrollIntoView({ block: 'end' });
      const target = document.querySelector(`[data-titration-object="${trayId}"]`);
      const a = point(source);
      const rect = target.getBoundingClientRect();
      let b = point(target);
      for (const y of [0.2, 0.5, 0.8]) {
        for (const x of [0.2, 0.5, 0.8]) {
          const candidate = { x: rect.left + rect.width * x, y: rect.top + rect.height * y };
          if (document.elementFromPoint(candidate.x, candidate.y)?.closest('[data-titration-object]') === target) b = candidate;
        }
      }
      source.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 95, clientX: a.x, clientY: a.y }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 95, clientX: a.x + 12, clientY: a.y + 12 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, button: 0, pointerId: 95, clientX: b.x, clientY: b.y }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 95, clientX: b.x, clientY: b.y }));
      await wait(40);
      return api.state().values.mono.powderDoses;
    },
    monoReading: async (id, kind, value) => {
      await api.monoSelect(id);
      const input = document.querySelector(`[data-mono-reading="${kind}"]`);
      input.value = String(value);
      input.dispatchEvent(new Event('change', { bubbles: true }));
      click(`[data-titration-command][data-reading-field="${kind}"]`);
      await wait(30);
    },
    monoCommand: async (command, id = null) => {
      if (id) await api.monoSelect(id);
      click(`[data-titration-command="${command}"]`);
      await wait(30);
      return api.state().values.mono;
    },
    report: async () => {
      const { lab } = api.context();
      let state = api.state();
      for (const field of lab.report) {
        const value = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
        const input = document.querySelector(`[data-capstone-report="${field.id}"]`);
        if (!input) throw new Error(`报告缺少 ${field.id}`);
        input.value = String(value);
        input.dispatchEvent(new Event('change', { bubbles: true }));
        state = api.state();
      }
      click('[data-action="capstone-submit"]');
      await wait();
      state = api.state();
      return { attempts: state.attempts, score: state.reportResults?.score, correct: Object.values(state.reportResults?.fields ?? {}).every((field) => field.correct) };
    },
  };
  window.__deep = api;
  return api;
}
