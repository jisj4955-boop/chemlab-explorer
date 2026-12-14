const clampScore = (value) => Math.max(0, Math.min(100, Math.round(value)));
const fixed = (value, digits = 3) => Number.isFinite(value) ? value.toFixed(digits) : '—';

// 一瓶无标签白色粉末：差减称量 + 容量瓶配标准溶液 + 凝固点降低测摩尔质量 + 蒸干残渣交叉验证。
// 所有数值都是固定的，不含随机成分。
const KF_WATER = 1.86;            // K·kg/mol
const SOLVENT_KG = 0.0500;        // 凝固点管中蒸馏水 50.00 g
const WEIGH_GROSS = 5.4268;       // 称量瓶 + 样品
const WEIGH_RESIDUAL = 2.0031;    // 倾样后称量瓶 + 残余
const PURE_FP = 0.00;             // 纯水凝固点平台 / ℃
const SOLUTION_FP_PLATEAU = -0.372;   // 溶液凝固点平台 / ℃
const SOLUTION_FP_SUPERCOOL = -0.512; // 溶液的过冷最低点 / ℃（不应作为读数）
const FLASK_VOLUME = 0.250;       // 容量瓶 250.0 mL
const ALIQUOT_VOLUME = 0.025;     // 移液管 25.00 mL

// 定容视线对实际体积的影响：俯视时液面实际低于刻度线（体积偏小），仰视相反。
const MENISCUS_FACTOR = { level: 1, above: 0.98, below: 1.02 };
const MENISCUS_LABEL = { level: '平视，凹液面与刻度线相切', above: '俯视（体积偏小）', below: '仰视（体积偏大）' };

const CANDIDATES = [
  { name: '尿素', molarMass: 60.06 },
  { name: '葡萄糖', molarMass: 180.16 },
  { name: '蔗糖', molarMass: 342.30 },
  { name: '氯化钠', molarMass: 58.44 },
];

const flaskSolute = (values) => Number.isFinite(values.solSampleMass)
  ? values.solSampleMass * (values.solWashed === true ? 1 : 0.95)
  : NaN;
const flaskVolume = (values) => FLASK_VOLUME * (MENISCUS_FACTOR[values.solMeniscus] ?? 1);
const aliquotVolume = (values) => Number.isFinite(values.solPipetteVolume)
  ? values.solPipetteVolume / 1000 : ALIQUOT_VOLUME;
const idealResidue = (values) => flaskSolute(values) * aliquotVolume(values) / flaskVolume(values);
const solventKg = (values) => Number.isFinite(values.solFreezeWaterMass)
  ? values.solFreezeWaterMass / 1000 : SOLVENT_KG;
const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};
const molarMassFrom = (values) => {
  const deltaTf = Number(values.solFreezeData?.deltaTf);
  if (!Number.isFinite(deltaTf) || deltaTf <= 0 || !Number.isFinite(values.solSampleMass)) return NaN;
  return KF_WATER * values.solSampleMass / (deltaTf * solventKg(values));
};

function solutionsOperate(values, stageId, operation, payload) {
  if (stageId === 'sol-weigh') {
    if (operation.id === 'check-level') {
      return { values: { ...values, solBalanceChecked: true }, message: '已检查水准泡居中并调零，天平可以开始称量。' };
    }
    if (operation.id === 'weigh-bottle') {
      return {
        values: { ...values, solWeighGross: WEIGH_GROSS },
        message: values.solBalanceChecked
          ? `第一次称量：称量瓶 + 样品 ${WEIGH_GROSS.toFixed(4)} g，已记录。`
          : `第一次称量：称量瓶 + 样品 ${WEIGH_GROSS.toFixed(4)} g。注意你没有先检查水平并调零，读数可能带零点误差。`,
      };
    }
    if (operation.id === 'pour-sample') {
      if (!Number.isFinite(values.solWeighGross)) {
        return { values: { ...values }, message: '还没有第一次称量读数，先称量瓶 + 样品再倾样。' };
      }
      return { values: { ...values, solPoured: true }, message: '已把样品从称量瓶倾入烧杯，瓶内只剩少量残余。' };
    }
    if (operation.id === 'weigh-residual') {
      if (!values.solPoured) {
        return { values: { ...values }, message: '先倾出样品到烧杯，再复称称量瓶 + 残余。' };
      }
      const sampleMass = Number((WEIGH_GROSS - WEIGH_RESIDUAL).toFixed(4));
      return {
        values: { ...values, solWeighResidual: WEIGH_RESIDUAL, solSampleMass: sampleMass },
        message: `复称：称量瓶 + 残余 ${WEIGH_RESIDUAL.toFixed(4)} g。差减法得样品 m = ${sampleMass.toFixed(4)} g。`,
      };
    }
  }

  if (stageId === 'sol-flask') {
    if (operation.id === 'add-dissolve-water') {
      const volume = transferredMl(payload);
      if (!Number.isFinite(values.solSampleMass)) return { values: { ...values }, message: '先在阶段 1 把样品真实转入空烧杯并复称。' };
      if (!volume) return { values: { ...values }, message: '烧杯里还没有实际加入蒸馏水。' };
      return { values: { ...values, solDissolveWaterMl: volume }, message: `已向盛样烧杯加入 ${volume.toFixed(1)} mL 蒸馏水，接下来用玻璃棒搅拌。` };
    }
    if (operation.id === 'dissolve-sample') {
      if (!values.solDissolveWaterMl) return { values: { ...values }, message: '先向量有样品的烧杯加入适量蒸馏水。' };
      return { values: { ...values, solDissolved: true }, message: '玻璃棒搅拌后，样品完全溶解，烧杯内溶液澄清。' };
    }
    if (operation.id === 'transfer-to-flask') {
      if (!values.solDissolved) return { values: { ...values }, message: '先在烧杯中把样品溶解，再沿玻璃棒转移。' };
      const volume = transferredMl(payload);
      if (!volume) return { values: { ...values }, message: '烧杯中的溶液还没有实际倒入容量瓶。' };
      return { values: { ...values, solTransferred: true, solTransferredMl: volume }, message: `已把 ${volume.toFixed(1)} mL 溶液全部转入空容量瓶。` };
    }
    if (operation.id === 'rinse-beaker') {
      const volume = transferredMl(payload);
      if (!values.solTransferred) return { values: { ...values }, message: '先把溶液转入容量瓶，再取洗涤水。' };
      if (!volume) return { values: { ...values }, message: '烧杯里还没有实际加入洗涤水。' };
      return { values: { ...values, solRinseWaterMl: volume }, message: `已加入 ${volume.toFixed(1)} mL 洗涤水，下一步把洗液转入容量瓶。` };
    }
    if (operation.id === 'wash-beaker') {
      if (!values.solTransferred) {
        return { values: { ...values }, message: '先把溶液转入容量瓶，再处理烧杯和玻璃棒上的残留。' };
      }
      const washed = values.solRinse !== 'skip';
      if (washed && (!values.solRinseWaterMl || !transferredMl(payload))) {
        return { values: { ...values }, message: '先实际加入洗涤水，再把洗液真实转入容量瓶。' };
      }
      return {
        values: { ...values, solWashed: washed, solWashTransferredMl: washed ? transferredMl(payload) : 0 },
        message: washed
          ? '已用少量蒸馏水洗涤烧杯和玻璃棒 3 次，洗涤液全部转入容量瓶，溶质没有损失。'
          : '你选择不洗涤：约 5% 的溶质仍留在烧杯壁和玻璃棒上，容量瓶里的溶质变少了。',
      };
    }
    if (operation.id === 'fill-to-near') {
      if (!values.solTransferred) {
        return { values: { ...values }, message: '还没有把溶液转入容量瓶，无法加水。' };
      }
      const volume = transferredMl(payload);
      if (values.solWashed === null || values.solWashed === undefined) return { values: { ...values }, message: '先处理烧杯洗液，或明确选择不洗涤。' };
      if (!volume) return { values: { ...values }, message: '容量瓶里还没有实际补入蒸馏水。' };
      const total = values.solTransferredMl + (values.solWashed ? values.solWashTransferredMl : 0) + volume;
      if (total < 247.5 || total >= 249.9) {
        return { values: { ...values }, message: `容量瓶实际只有 ${total.toFixed(1)} mL；请把总液量控制在 247.5–249.8 mL，再换滴管。` };
      }
      return { values: { ...values, solFilledNear: true, solNearAddedMl: volume, solNearTotalMl: total }, message: `补入 ${volume.toFixed(1)} mL 后，容量瓶总液量 ${total.toFixed(1)} mL，液面接近刻度线，接下来改用胶头滴管。` };
    }
    if (operation.id === 'dropper-to-line') {
      if (!values.solFilledNear) {
        return { values: { ...values }, message: '先加水到离刻度线 1~2 cm，再用胶头滴管逐滴定容。' };
      }
      const mode = values.solMeniscus;
      const finalVolume = values.solNearTotalMl + transferredMl(payload);
      if (!Number.isFinite(finalVolume) || finalVolume < 249.9 || finalVolume > 250.1) {
        return { values: { ...values }, message: `滴管实际补液后总体积为 ${Number.isFinite(finalVolume) ? finalVolume.toFixed(2) : '未知'} mL，尚未可靠定容到 250.0 mL。` };
      }
      const messages = {
        level: '平视刻度线，逐滴加水至凹液面最低点与刻度线相切，体积正好 250.0 mL。',
        above: '俯视定容：你以为相切了，实际液面低于刻度线，体积偏小，浓度偏高。',
        below: '仰视定容：你以为相切了，实际液面高于刻度线，体积偏大，浓度偏低。',
      };
      return { values: { ...values, solToLine: true }, message: messages[mode] ?? messages.level };
    }
    if (operation.id === 'invert-mix') {
      if (!values.solToLine) {
        return { values: { ...values }, message: '先定容到刻度线，再盖塞摇匀。' };
      }
      return {
        values: { ...values, solFlaskReady: true },
        message: '盖好瓶塞，反复颠倒摇匀 10 次，瓶内溶液浓度不再变化。',
      };
    }
  }

  if (stageId === 'sol-freeze') {
    if (operation.id === 'measure-freeze-water') {
      const volume = transferredMl(payload);
      if (!volume) return { values: { ...values }, message: '空量筒里还没有实际量入蒸馏水。' };
      return { values: { ...values, solFreezeWaterMeasured: volume }, message: `量筒中已量取 ${volume.toFixed(1)} mL 蒸馏水。` };
    }
    if (operation.id === 'charge-water') {
      const volume = transferredMl(payload);
      if (!values.solFreezeWaterMeasured || !volume) return { values: { ...values }, message: '先把量筒里的蒸馏水实际倒入空凝固点管。' };
      return {
        values: { ...values, solFreezeWaterMass: volume },
        message: `凝固点管中已加入 ${volume.toFixed(2)} g 蒸馏水，插入温度计和搅拌器，外套冰水浴。`,
      };
    }
    if (operation.id === 'measure-pure-fp') {
      if (!Number.isFinite(values.solFreezeWaterMass)) {
        return { values: { ...values }, message: '先往凝固点管加蒸馏水，再测纯水凝固点。' };
      }
      return {
        values: { ...values, solPureFp: PURE_FP },
        message: '纯水先过冷到约 -0.5 ℃，随后回升并稳定在 0.00 ℃ 平台；记录平台值 0.00 ℃。',
      };
    }
    if (operation.id === 'add-sample') {
      if (!Number.isFinite(values.solPureFp) || !Number.isFinite(values.solSampleMass)) {
        return { values: { ...values }, message: '先测完纯水凝固点，并把阶段 1 称好的样品拿来，再加样。' };
      }
      return {
        values: { ...values, solSampleAdded: true },
        message: `同批平行样 ${values.solSampleMass.toFixed(4)} g 已用两药匙加入凝固点管，尚未记为完全溶解。`,
      };
    }
    if (operation.id === 'dissolve-freeze-sample') {
      if (!values.solSampleAdded) return { values: { ...values }, message: '先把平行样加入凝固点管，再用玻璃棒搅拌。' };
      return { values: { ...values, solFreezeSampleDissolved: true }, message: '玻璃棒搅拌后，凝固点管中的平行样已完全溶解。' };
    }
    if (operation.id === 'measure-solution-fp') {
      if (!values.solFreezeSampleDissolved) {
        return { values: { ...values }, message: '样品还没有经玻璃棒搅拌至完全溶解，不能测溶液平台。' };
      }
      const supercooled = values.solFreezeReading === 'supercool';
      const solutionFp = supercooled ? SOLUTION_FP_SUPERCOOL : SOLUTION_FP_PLATEAU;
      const deltaTf = Number((PURE_FP - solutionFp).toFixed(3));
      const molarMass = KF_WATER * values.solSampleMass / (deltaTf * solventKg(values));
      return {
        values: {
          ...values,
          solFreezeData: { solutionFp, supercoolMin: SOLUTION_FP_SUPERCOOL, deltaTf, molarMass, quality: supercooled ? 'supercooled' : 'plateau' },
        },
        message: supercooled
          ? `温度先降到过冷最低点 ${SOLUTION_FP_SUPERCOOL.toFixed(3)} ℃，你把这个最低点当成了凝固点。读数偏低，后面算出的 M 会失真。`
          : `溶液过冷到约 ${SOLUTION_FP_SUPERCOOL.toFixed(3)} ℃ 后回升，平台稳定在 ${SOLUTION_FP_PLATEAU.toFixed(3)} ℃；已按平台值记录。`,
      };
    }
  }

  if (stageId === 'sol-verify') {
    if (operation.id === 'fill-pipette') {
      const volume = transferredMl(payload);
      if (!values.solFlaskReady) return { values: { ...values }, message: '容量瓶里的溶液还没配好，先完成阶段 2。' };
      if (!volume) return { values: { ...values }, message: '空移液管里还没有实际吸入待测液。' };
      return { values: { ...values, solPipetteVolume: volume }, message: `移液管已吸入 ${volume.toFixed(2)} mL 待测液，调整至刻度后准备放液。` };
    }
    if (operation.id === 'pipette-aliquot') {
      const volume = transferredMl(payload);
      if (!values.solPipetteVolume || !volume) return { values: { ...values }, message: '先把移液管中的待测液实际放入空蒸发皿。' };
      return {
        values: { ...values, solAliquotTaken: true, solAliquotVolume: volume },
        message: `移液管中的 ${volume.toFixed(2)} mL 溶液已全部放入空蒸发皿。`,
      };
    }
    if (operation.id === 'evaporate-sample') {
      if (!values.solAliquotTaken) return { values: { ...values }, message: '先移取溶液到蒸发皿，再水浴蒸发。' };
      return { values: { ...values, solEvaporated: true }, message: '水浴加热至蒸干，蒸发皿冷却后等待称量。' };
    }
    if (operation.id === 'evaporate-weigh') {
      if (!values.solEvaporated) {
        return { values: { ...values }, message: '先实际加热蒸干并冷却，再把蒸发皿放到天平上称量。' };
      }
      const residue = idealResidue(values);
      return {
        values: { ...values, solResidue: residue },
        message: `水浴蒸干、烘干冷却后称得残渣 ${residue.toFixed(4)} g。把它和规范值 m/10 对比一下。`,
      };
    }
  }

  return { values: { ...values }, message: '当前操作没有产生新的实验数据。' };
}

function solutionsInstrument(values, state) {
  const activeStage = state?.activeStage ?? 0;
  const freeze = values.solFreezeData;
  const rinseLabel = values.solRinse === 'skip' ? '跳过洗涤（溶质损失约 5%）' : '洗涤 2~3 次并转入';

  if (activeStage === 0) {
    return {
      title: '分析天平 · 差减称量',
      status: Number.isFinite(values.solSampleMass) ? '样品质量已取得' : values.solWeighGross ? '已第一次称量，等待倾样复称' : '等待调零和称量',
      visual: 'micro',
      metrics: [
        { label: '天平状态', value: values.solBalanceChecked ? '已查水平并调零' : '尚未调零', tone: values.solBalanceChecked ? 'good' : 'warn' },
        { label: '称量瓶 + 样品', value: `${fixed(values.solWeighGross, 4)} g` },
        { label: '称量瓶 + 残余', value: `${fixed(values.solWeighResidual, 4)} g` },
        { label: '样品质量 m', value: `${fixed(values.solSampleMass, 4)} g`, tone: Number.isFinite(values.solSampleMass) ? 'good' : undefined },
      ],
      table: {
        headers: ['称量记录', '读数 / g'],
        rows: [
          ['第一次：称量瓶 + 样品', fixed(values.solWeighGross, 4)],
          ['复称：称量瓶 + 残余', fixed(values.solWeighResidual, 4)],
          ['差减：样品 m', fixed(values.solSampleMass, 4)],
        ],
      },
      note: '差减法不用直接称烧杯里的样品：两次读数相减就是倾出量，避免了转移损失带来的误差。',
    };
  }

  if (activeStage === 1) {
    const step = (done, text) => [text, done ? '已完成' : '未完成'];
    return {
      title: '250 mL 容量瓶 · 配标准溶液',
      status: values.solFlaskReady ? '定容摇匀完成，浓度已固定' : values.solTransferred ? '转移中，注意洗涤和定容方式' : '等待溶解和转移',
      visual: 'micro',
      metrics: [
        { label: '洗涤方案', value: rinseLabel, tone: values.solRinse === 'skip' ? 'warn' : 'good' },
        { label: '定容视线', value: MENISCUS_LABEL[values.solMeniscus] ?? MENISCUS_LABEL.level, tone: values.solMeniscus === 'level' ? 'good' : 'warn' },
        { label: '瓶内溶质', value: `${fixed(values.solFlaskReady ? flaskSolute(values) : NaN, 4)} g` },
        { label: '实际体积', value: `${fixed(values.solFlaskReady ? flaskVolume(values) * 1000 : NaN, 1)} mL` },
      ],
      table: {
        headers: ['步骤', '状态'],
        rows: [
          step(values.solDissolved, '烧杯中溶解样品'),
          step(values.solTransferred, '全部转移到容量瓶'),
          step(values.solWashed === true, '洗涤烧杯和玻璃棒并转入'),
          step(values.solFilledNear, '加水至离刻度线 1~2 cm'),
          step(values.solToLine, '胶头滴管定容至相切'),
          step(values.solFlaskReady, '盖塞颠倒摇匀'),
        ],
      },
      note: '溶解、转移、洗涤、定容、摇匀一步都不能省；洗涤液不转入，溶质就留在烧杯里。',
    };
  }

  if (activeStage === 2) {
    const metrics = [
      { label: '蒸馏水质量', value: `${fixed(values.solFreezeWaterMass, 2)} g` },
      { label: '纯水凝固点', value: `${fixed(values.solPureFp, 2)} ℃` },
    ];
    if (freeze) {
      metrics.push(
        { label: '溶液凝固点', value: `${fixed(freeze.solutionFp, 3)} ℃`, tone: freeze.quality === 'plateau' ? 'good' : 'warn' },
        { label: 'ΔTf', value: `${fixed(freeze.deltaTf, 3)} K` },
        { label: '表观摩尔质量 M', value: `${fixed(freeze.molarMass, 1)} g/mol`, tone: freeze.quality === 'plateau' ? 'good' : 'warn' },
      );
    } else {
      metrics.push(
        { label: '溶液凝固点', value: '—' },
        { label: '表观摩尔质量 M', value: '—' },
      );
    }
    return {
      title: '凝固点降低测定装置',
      status: freeze ? (freeze.quality === 'plateau' ? '平台读数已保存' : '读数取自过冷最低点，已标记') : values.solPureFp !== null && values.solPureFp !== undefined ? '纯水凝固点已测，等待加样' : '等待装水和测纯水',
      visual: 'micro',
      metrics,
      table: freeze ? {
        headers: ['测量', '温度 / ℃', '说明'],
        rows: [
          ['纯水平台', fixed(PURE_FP, 2), '过冷后回升，读平台'],
          ['溶液过冷最低点', fixed(SOLUTION_FP_SUPERCOOL, 3), '不应作为凝固点读数'],
          ['溶液平台', fixed(SOLUTION_FP_PLATEAU, 3), '凝固点应读这里的平台'],
          ['本次记录值', fixed(freeze.solutionFp, 3), freeze.quality === 'plateau' ? '取自平台，规范' : '取自过冷最低点，偏低'],
        ],
      } : null,
      note: 'ΔTf = Kf·b，Kf(水) = 1.86 K·kg/mol；只有非电解质稀溶液才能直接由 ΔTf 求摩尔质量。',
    };
  }

  const residue = values.solResidue;
  const reference = Number.isFinite(values.solSampleMass) ? values.solSampleMass / 10 : NaN;
  const deviation = Number.isFinite(residue) && Number.isFinite(reference) && reference > 0
    ? (residue - reference) / reference * 100 : NaN;
  const apparentM = Number(freeze?.molarMass);
  return {
    title: '蒸干验证与候选鉴定',
    status: Number.isFinite(residue) ? '残渣已称重，可与候选表对照' : '等待移液和蒸干',
    visual: 'micro',
    metrics: [
      { label: '移液体积', value: '25.00 mL' },
      { label: '蒸干残渣', value: `${fixed(residue, 4)} g`, tone: Number.isFinite(residue) ? 'good' : undefined },
      { label: '规范值 m/10', value: `${fixed(reference, 4)} g` },
      { label: '相对偏差', value: Number.isFinite(deviation) ? `${fixed(deviation, 1)} %` : '—', tone: Number.isFinite(deviation) && Math.abs(deviation) < 1 ? 'good' : 'warn' },
    ],
    table: {
      headers: ['候选物质', '摩尔质量 / (g·mol⁻¹)', '与表观 M 之差 / (g·mol⁻¹)'],
      rows: CANDIDATES.map((candidate) => [
        candidate.name,
        candidate.molarMass.toFixed(2),
        Number.isFinite(apparentM) ? Math.abs(apparentM - candidate.molarMass).toFixed(1) : '—',
      ]),
    },
    note: '残渣偏小约 5% 时，先回头检查阶段 2 有没有把洗涤液转入容量瓶；若样品是强电解质，表观 M 会只有真值一半左右。',
  };
}

export const SOLUTIONS_CAPSTONE = {
  id: 'solutions-capstone',
  module: 'solutions',
  title: '侦探白色粉末：称量、配液与凝固点降低',
  subtitle: '两条独立的定量路线鉴定同一瓶无标签样品',
  english: 'The Unlabeled White Powder: Weighing, Volumetric Solution, and Freezing-Point Depression',
  task: '实验室收到一瓶无标签白色粉末。先用差减法称出样品质量，配成 250.0 mL 标准溶液；再用凝固点降低测摩尔质量，最后用 25.00 mL 溶液蒸干残渣交叉验证，并从候选表中鉴定它是什么。',
  estimatedMinutes: 40,
  summary: {
    question: '只用天平、容量瓶和凝固点管，怎样把一瓶无标签白色粉末确定到具体物质？',
    connections: [
      { title: '物质的量与摩尔质量', text: '差减法给出样品质量，凝固点降低给出物质的量，M = m/n 就把两条线索接起来。', lessonIds: ['mole-stoichiometry'] },
      { title: '电解质与电离', text: '若粉末是 NaCl 这样的强电解质，i≈2 会让表观摩尔质量只有真值一半左右，这是排除它的判据。', lessonIds: ['solution-electrolyte'] },
      { title: '溶解与氢键', text: '蔗糖靠分子中的羟基与水形成氢键而溶解，且在水中不电离，所以凝固点法测出的就是它的分子摩尔质量。', lessonIds: ['intermolecular-forces'] },
    ],
    formulas: [
      { expression: 'm样品 = m(瓶+样) − m(瓶+残余)', condition: '差减称量，两次读数来自同一台已调零的天平' },
      { expression: 'ΔTf = Tf(纯水) − Tf(溶液) = Kf·b', condition: '稀溶液、溶质不挥发且不解离；Kf(水) = 1.86 K·kg/mol' },
      { expression: 'b = n/m溶剂 = m/(M·m溶剂)', condition: '溶剂质量以 kg 计，本实验 m溶剂 = 0.0500 kg' },
      { expression: 'M = Kf·m/(ΔTf·m溶剂)', condition: '代入 m = 3.4237 g、ΔTf = 0.372 K，得约 342.4 g/mol' },
      { expression: '残渣(25.00 mL) = m样 × 0.025/V瓶', condition: '规范定容 V = 0.250 L，残渣应为 m/10 ≈ 0.3424 g' },
    ],
    checkpoints: [
      '称量前检查天平水平并调零，用差减法而不是直接称烧杯。',
      '转移后必须洗涤烧杯和玻璃棒 2~3 次并把洗涤液转入容量瓶。',
      '定容先加水到离刻度线 1~2 cm，再用胶头滴管，平视至凹液面与刻度线相切。',
      '凝固点要读过冷回升后的平台，不能把过冷最低点当读数。',
      '表观 M ≈ 342 对不上 NaCl 的 58.44/2 ≈ 29，也不等于其真值，可排除强电解质。',
    ],
  },
  materials: [
    { name: '分析天平与称量瓶', detail: '感量 0.1 mg；称量瓶 + 样品约 5.4 g，差减法取样约 3.4 g。' },
    { name: '250 mL 容量瓶及配套玻璃仪器', detail: '烧杯、玻璃棒、胶头滴管；溶解、转移、洗涤、定容、摇匀全套操作。' },
    { name: '凝固点测定装置', detail: '凝固点管、0.1 ℃ 分度温度计、搅拌器与冰水浴；Kf(水) = 1.86 K·kg/mol，溶剂 50.00 g 蒸馏水。' },
    { name: '25.00 mL 移液管与蒸发皿', detail: '移液管先用待取液润洗；蒸发皿恒重后接收蒸干残渣。' },
  ],
  safety: [
    '未知白色粉末不得品尝、不得直接凑近闻；取用后及时盖好瓶盖并洗手。',
    '冰水浴温度接近 0 ℃，避免皮肤长时间接触；温度计轻拿轻放，防止折断。',
    '移液管、容量瓶均为玻璃仪器，破损立即报告并清扫，不要用裸手捡碎玻璃。',
    '蒸发皿蒸干后温度较高，用坩埚钳取下，放入干燥器冷却至室温再称量。',
  ],
  initial: {
    solBalanceChecked: false,
    solWeighGross: null,
    solWeighResidual: null,
    solSampleMass: null,
    solPoured: false,
    solRinse: 'rinse',
    solMeniscus: 'level',
    solDissolveWaterMl: 0,
    solDissolved: false,
    solTransferred: false,
    solTransferredMl: 0,
    solRinseWaterMl: 0,
    solWashTransferredMl: 0,
    solWashed: null,
    solFilledNear: false,
    solNearAddedMl: 0,
    solNearTotalMl: 0,
    solToLine: false,
    solFlaskReady: false,
    solFreezeReading: 'plateau',
    solFreezeWaterMeasured: 0,
    solFreezeWaterMass: null,
    solPureFp: null,
    solSampleAdded: false,
    solFreezeSampleDissolved: false,
    solFreezeData: null,
    solPipetteVolume: 0,
    solAliquotVolume: 0,
    solAliquotTaken: false,
    solEvaporated: false,
    solResidue: null,
  },
  stages: [
    {
      id: 'sol-weigh',
      title: '阶段 1｜差减称量取样',
      brief: '检查天平水平并调零，称量瓶 + 样品第一次读数，倾出样品到烧杯后复称，两次读数相减得样品质量。',
      help: '顺序是：调零 → 第一次称量（5.4268 g）→ 倾样 → 复称（2.0031 g）。跳过调零不会被拦下，但会进入操作评分。',
      operations: [
        { id: 'check-level', type: 'action', label: '检查水平并调零', detail: '确认水准泡居中，天平显示 0.0000 g。' },
        { id: 'weigh-bottle', type: 'action', label: '第一次称量：称量瓶 + 样品', detail: '记录总质量读数。' },
        { id: 'pour-sample', type: 'action', label: '倾出样品到烧杯', detail: '瓶口靠烧杯壁，缓缓倾出所需量。' },
        { id: 'weigh-residual', type: 'action', label: '复称：称量瓶 + 残余', detail: '差减得样品质量 m。' },
      ],
      done: (values) => values.solPoured === true && Number.isFinite(values.solSampleMass),
    },
    {
      id: 'sol-flask',
      title: '阶段 2｜容量瓶配 250.0 mL 溶液',
      brief: '烧杯中溶解样品，全部转移到 250 mL 容量瓶，洗涤烧杯和玻璃棒并把洗涤液转入，加水近刻度后改用胶头滴管定容，盖塞颠倒摇匀。',
      help: '洗涤方案选"跳过"，约 5% 溶质会留在烧杯里，阶段 4 的蒸干残渣会暴露这个损失；定容视线不平也会改变实际体积。',
      operations: [
        { id: 'sol-rinse-choice', type: 'select', key: 'solRinse', label: '洗涤方案', options: [
          { value: 'rinse', label: '洗涤烧杯和玻璃棒 2~3 次，洗涤液转入容量瓶' },
          { value: 'skip', label: '嫌麻烦，跳过洗涤直接定容' },
        ] },
        { id: 'sol-meniscus-mode', type: 'select', key: 'solMeniscus', label: '定容视线', options: [
          { value: 'level', label: '平视：凹液面最低点与刻度线相切' },
          { value: 'above', label: '俯视刻度线' },
          { value: 'below', label: '仰视刻度线' },
        ] },
        { id: 'add-dissolve-water', type: 'action', label: '向量样烧杯加蒸馏水', detail: '独立蒸馏水瓶 → 盛样烧杯，松手记录实际体积。' },
        { id: 'dissolve-sample', type: 'action', label: '玻璃棒搅拌溶解', detail: '只有实际加水并搅拌后，样品才算溶解。' },
        { id: 'transfer-to-flask', type: 'action', label: '溶液全部转入空容量瓶', detail: '沿玻璃棒引流，实际倒空烧杯。' },
        { id: 'rinse-beaker', type: 'action', label: '另取少量洗涤水', detail: '选择洗涤时，先向量过的空烧杯实际加水。' },
        { id: 'wash-beaker', type: 'action', label: '洗液转入容量瓶', detail: '选择洗涤时必须真实倒空洗液；选择跳过则保留溶质损失。' },
        { id: 'fill-to-near', type: 'action', label: '加水至离刻度线 1~2 cm', detail: '先直接加水，接近刻度时停下。' },
        { id: 'dropper-to-line', type: 'action', label: '胶头滴管逐滴定容', detail: '按所选视线方式定容至刻度线。' },
        { id: 'invert-mix', type: 'action', label: '盖塞颠倒摇匀', detail: '反复颠倒 10 次，浓度固定。' },
      ],
      done: (values) => values.solFlaskReady === true,
    },
    {
      id: 'sol-freeze',
      title: '阶段 3｜凝固点降低测摩尔质量',
      brief: '凝固点管装 50.00 g 蒸馏水测纯水凝固点，再把称好的样品全部加入溶解，测溶液凝固点，由 ΔTf 求摩尔质量。',
      help: '纯水先过冷再回升到 0.00 ℃ 平台。溶液也会过冷：规范做法是读回升后的平台 -0.372 ℃；若把过冷最低点 -0.512 ℃ 当读数，ΔTf 偏大，M 会偏小。',
      operations: [
        { id: 'sol-freeze-reading', type: 'select', key: 'solFreezeReading', label: '凝固点读数方式', options: [
          { value: 'plateau', label: '读过冷回升后的平台' },
          { value: 'supercool', label: '把过冷最低点当凝固点' },
        ] },
        { id: 'measure-freeze-water', type: 'action', label: '蒸馏水量入空量筒', detail: '独立蒸馏水瓶 → 空 50 mL 量筒，松手记录体积。' },
        { id: 'charge-water', type: 'action', label: '量筒水倒入空凝固点管', detail: '真实倒空量筒，再插入温度计。' },
        { id: 'measure-pure-fp', type: 'action', label: '测纯水凝固点', detail: '记录过冷回升后的平台值。' },
        { id: 'add-sample', type: 'action', label: '两药匙加入同批平行样', detail: '使用独立平行样，不取回容量瓶中的样品。' },
        { id: 'dissolve-freeze-sample', type: 'action', label: '玻璃棒搅拌至溶解', detail: '实际搅拌后才测溶液平台。' },
        { id: 'measure-solution-fp', type: 'action', label: '测溶液凝固点', detail: '按所选读数方式记录并计算 ΔTf 与 M。' },
      ],
      done: (values) => Number.isFinite(values.solFreezeData?.deltaTf),
    },
    {
      id: 'sol-verify',
      title: '阶段 4｜蒸干验证与鉴定',
      brief: '用移液管取 25.00 mL 容量瓶溶液蒸干称残渣，与规范值 m/10 对照；再把表观摩尔质量与候选表比对，鉴定粉末。',
      help: '规范操作残渣应为 0.3424 g；若阶段 2 跳过了洗涤，这里只会得到 0.3252 g，差的 5% 就是留在烧杯里的溶质。',
      operations: [
        { id: 'fill-pipette', type: 'action', label: '标准液吸入空移液管', detail: '容量瓶 → 空移液管，松手记录吸液量。' },
        { id: 'pipette-aliquot', type: 'action', label: '移液管放液到空蒸发皿', detail: '真实放空前不能生成蒸干数据。' },
        { id: 'evaporate-sample', type: 'action', label: '水浴加热蒸干并冷却', detail: '先蒸发，再把蒸发皿放到天平上。' },
        { id: 'evaporate-weigh', type: 'action', label: '蒸发皿放天平称残渣', detail: '等待稳定读数后记录。' },
      ],
      done: (values) => Number.isFinite(values.solResidue),
    },
  ],
  report: [
    {
      id: 'sample-mass', label: '差减法称得的样品质量 m', type: 'number', unit: 'g', min: 0, max: 10, step: 0.0001,
      expected: (values) => Number(values.solSampleMass), tolerance: 0.0005, category: 'calculation',
      explanation: 'm = m(瓶+样) − m(瓶+残余) = 5.4268 − 2.0031 = 3.4237 g。差减法把转移损失排除在称量之外，因为残留在烧杯壁上的样品也算进了倾出量。',
    },
    {
      id: 'delta-tf', label: '溶液的凝固点降低值 ΔTf', type: 'number', unit: 'K', min: 0, max: 5, step: 0.001,
      expected: (values) => Number(values.solFreezeData?.deltaTf), tolerance: 0.005, category: 'calculation',
      explanation: 'ΔTf = Tf(纯水) − Tf(溶液) = 0.00 − (−0.372) = 0.372 K。凝固点要读过冷回升后的平台；把过冷最低点当读数会得到偏大的 ΔTf。',
    },
    {
      id: 'molar-mass', label: '由凝固点降低求得的摩尔质量 M', type: 'number', unit: 'g/mol', min: 0, max: 1000, step: 0.1,
      expected: (values) => molarMassFrom(values), tolerance: 0.5, category: 'calculation',
      explanation: 'M = Kf·m/(ΔTf·m溶剂) = 1.86 × 3.4237/(0.372 × 0.0500) ≈ 342.4 g/mol。它假设溶质不挥发、不解离（i = 1）。',
    },
    {
      id: 'residue-mass', label: '25.00 mL 溶液蒸干后的残渣质量', type: 'number', unit: 'g', min: 0, max: 5, step: 0.0001,
      expected: (values) => Number(values.solResidue), tolerance: 0.0005, category: 'calculation',
      explanation: '规范配液时 25.00 mL 正好是 250.0 mL 的十分之一，残渣 = m/10 ≈ 0.3424 g。这条独立路线不依赖凝固点数据，用来交叉验证配液是否规范。',
    },
    {
      id: 'identify-powder', label: '对照候选表，这瓶白色粉末是', type: 'select', category: 'interpretation',
      options: [
        { value: 'urea', label: '尿素（60.06 g/mol）' },
        { value: 'glucose', label: '葡萄糖（180.16 g/mol）' },
        { value: 'sucrose', label: '蔗糖（342.30 g/mol）' },
        { value: 'nacl', label: '氯化钠（58.44 g/mol）' },
      ],
      expected: 'sucrose',
      explanation: '表观 M ≈ 342.4 g/mol 与蔗糖 342.30 几乎一致。NaCl 被排除有两条理由：58.44 对不上 342；而且它是强电解质，i≈2 时凝固点法只会测出约 29 g/mol 的表观值，不可能给出 342。',
    },
    {
      id: 'supercool-effect', label: '把过冷最低点当作溶液凝固点，测出的 M 会', type: 'select', category: 'interpretation',
      options: [
        { value: 'smaller', label: '偏小' },
        { value: 'larger', label: '偏大' },
        { value: 'unchanged', label: '不变' },
      ],
      expected: 'smaller',
      explanation: '过冷最低点比平台更低，ΔTf 被读大；M = Kf·m/(ΔTf·m溶剂) 中 ΔTf 在分母，所以 M 偏小（本实验会算出约 249 而不是 342 g/mol）。',
    },
    {
      id: 'residue-deviation', label: '蒸干残渣只有 0.3252 g（比规范值少约 5%），最可能是哪一步没做？', type: 'select', category: 'interpretation',
      options: [
        { value: 'rinse-skipped', label: '转移后没有洗涤烧杯和玻璃棒' },
        { value: 'over-diluted', label: '定容时加水超过了刻度线' },
        { value: 'balance', label: '天平没有调零' },
      ],
      expected: 'rinse-skipped',
      explanation: '0.3252 = 0.3424 × 95%：恰好是跳过洗涤时留在烧杯壁和玻璃棒上的那 5% 溶质。加水过量只会带来百分之几的偏差且方向可查体积，天平未调零影响的是 m 本身，两条路线会一起偏移。',
    },
  ],
  operate: solutionsOperate,
  instrument: solutionsInstrument,
  scores: {
    operation: (values) => clampScore(100
      - (values.solBalanceChecked ? 0 : 10)
      - (values.solWashed === true ? 0 : 20)
      - (values.solMeniscus === 'level' ? 0 : 15)
      - (values.solFreezeReading === 'supercool' ? 15 : 0)),
    data: (values) => clampScore(100
      - (values.solBalanceChecked ? 0 : 10)
      - (values.solWashed === true ? 0 : 25)
      - (values.solMeniscus === 'level' ? 0 : 15)
      - (values.solFreezeData?.quality === 'plateau' ? 0 : 25)),
  },
};
