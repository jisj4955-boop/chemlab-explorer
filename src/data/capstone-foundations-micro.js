const R_GAS = 8.314; // kPa·L·mol⁻¹·K⁻¹
const MG_MOLAR_MASS = 24.305;
const AVOGADRO = 6.022e23;
const CU_K_ALPHA = 1.5406; // Å
const NACL_REFERENCE_A = 5.640; // Å

const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const positive = (value, fallback = 0) => Math.max(0, finite(value, fallback));
const format = (value, digits = 2, unavailable = '—') => Number.isFinite(value) ? value.toFixed(digits) : unavailable;
const score = (value) => Math.max(0, Math.min(100, Math.round(finite(value, 0))));
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const number = (id, key, label, min, max, step, unit) => ({ id, type: 'number', key, label, min, max, step, unit });
const select = (id, key, label, options) => ({ id, type: 'select', key, label, options });

function gaussianPoints(min, max, steps, peaks) {
  const count = Math.max(2, Math.floor(finite(steps, 200)));
  const span = finite(max - min, 0);
  if (span <= 0) return [];
  const usablePeaks = peaks.filter((peak) => Number.isFinite(peak.center)
    && Number.isFinite(peak.amplitude) && Number.isFinite(peak.width) && peak.width > 0);
  return Array.from({ length: count + 1 }, (_, index) => {
    const x = min + span * index / count;
    const y = usablePeaks.reduce((sum, peak) => {
      const z = (x - peak.center) / peak.width;
      return sum + peak.amplitude * Math.exp(-0.5 * z * z);
    }, 0);
    return { x: finite(x, 0), y: finite(y, 0) };
  });
}

const FOUNDATION_TEMPERATURE = 298.15;
const FOUNDATION_PRESSURE = 101.325;
const FOUNDATION_WATER_PRESSURE = 3.169;

function foundationReading(values) {
  const firstVolume = Number.isFinite(values.measuredVolume) ? positive(values.measuredVolume) : null;
  const secondVolume = values.parallelDone && Number.isFinite(values.parallelVolume)
    ? positive(values.parallelVolume) : null;
  const volumes = [firstVolume, secondVolume].filter((value) => value !== null);
  const volume = volumes.length ? volumes.reduce((sum, value) => sum + value, 0) / volumes.length : 0;
  const temperature = positive(values.temperature, FOUNDATION_TEMPERATURE) || FOUNDATION_TEMPERATURE;
  const totalPressure = positive(values.totalPressure, FOUNDATION_PRESSURE) || FOUNDATION_PRESSURE;
  const waterPressure = positive(values.waterVaporPressure, FOUNDATION_WATER_PRESSURE);
  const hydrogenPressure = Math.max(0, totalPressure - waterPressure);
  const hydrogenMoles = hydrogenPressure * volume / 1000 / (R_GAS * temperature);
  const magnesiumMass = hydrogenMoles * MG_MOLAR_MASS;
  const sampleMass = positive(values.sampleMassReading, 0);
  const purity = sampleMass > 0 ? magnesiumMass / sampleMass * 100 : 0;
  return {
    volume,
    temperature,
    totalPressure,
    waterPressure,
    hydrogenPressure,
    hydrogenMoles: finite(hydrogenMoles, 0),
    magnesiumMass: finite(magnesiumMass, 0),
    sampleMass,
    purity: finite(purity, 0),
  };
}

function foundationGasConstant(values) {
  const reading = foundationReading(values);
  // n(H₂)=m(Mg)/24.31，m(Mg) 是由本次集气数据反推的镁质量
  const moles = reading.magnesiumMass / 24.31;
  if (moles <= 0 || reading.temperature <= 0) return 0;
  // p 用 kPa、V 用 L、T 用 K：kPa·L/(mol·K) = J/(mol·K)
  return finite(reading.hydrogenPressure * (reading.volume / 1000) / (moles * reading.temperature), 0);
}

function foundationLimitingReagent(values) {
  const magnesiumMoles = positive(values.trueSampleMass, 0.48) * positive(values.truePurity, 0.88) / MG_MOLAR_MASS;
  const acidMoles = Number.isFinite(values.reactionAcidMoles)
    ? positive(values.reactionAcidMoles)
    : positive(values.acidConcentration, 2) * positive(values.acidVolume, 25) / 1000;
  return acidMoles + 1e-12 < 2 * magnesiumMoles ? 'hcl' : 'mg';
}

function foundationOperate(values, stageId, operation, payload = {}) {
  const id = operation.id;
  if (stageId === 'balance') {
    if (id === 'tare') {
      return {
        values: { ...values, tared: true },
        message: '称量舟已去皮，天平示数归零；之后称量才能得到样品净质量。',
      };
    }
    if (id === 'weigh') {
      const taredAtWeigh = Boolean(values.tared);
      const sampleMass = positive(values.trueSampleMass, 0.48);
      const reading = sampleMass + (taredAtWeigh ? 0 : 0.3200);
      return {
        values: {
          ...values,
          weighed: true,
          weighedWithoutTare: !taredAtWeigh,
          weighCount: Math.floor(positive(values.weighCount, 0)) + 1,
          sampleMassReading: reading,
        },
        message: taredAtWeigh
          ? `样品净质量读数为 ${format(reading, 4)} g。`
          : `未去皮直接称量，当前读数 ${format(reading, 4)} g 含 0.3200 g 称量舟；该读数已保留。`,
      };
    }
  }

  if (stageId === 'preparation') {
    if (id === 'check-airtight') {
      return {
        values: { ...values, airtightChecked: true, airtight: true },
        message: '已用微热法检查气密性，导管口气泡与冷却后水柱均正常，并重新密封接口。',
      };
    }
    if (id === 'rinse') {
      return {
        values: { ...values, rinsed: true },
        message: '量气管与连接导管已润洗，减少挂壁和残留气泡造成的读数影响。',
      };
    }
    if (id === 'fill-water') {
      const waterMl = positive(payload?.ml, 0);
      if (waterMl <= 0) return { values: { ...values }, message: '蒸馏水瓶还没有向空水槽倒出实际水量。' };
      return {
        values: { ...values, waterFilled: true, waterMl, waterLevelOk: waterMl >= 150 && waterMl <= 200 },
        message: `你向空集气水槽倒入 ${format(waterMl, 1)} mL 蒸馏水并排尽可见空气。${waterMl < 150 ? '水量偏少，量筒口可能露出水面；本组会保留集气损失。' : waterMl > 200 ? '水量偏多，后续要注意有效集气刻度。' : '水量合适。'}`,
      };
    }
    if (id === 'connect') {
      return {
        values: { ...values, connected: true },
        message: values.airtightChecked
          ? '装置已连接；此前气密性检查记录有效。'
          : '装置已连接，但尚没有气密性检查记录；若现在反应，将按接口漏气收集数据。',
      };
    }
  }

  if (stageId === 'reaction') {
    if (id === 'transfer-mg') {
      if (!values.weighed) return { values: { ...values }, message: '还没有称取镁样，空反应器里不能凭空出现样品。' };
      return { values: { ...values, sampleTransferred: true }, message: '称好的镁样已分三匙转入空反应器，称量纸和药匙上没有明显残留。' };
    }
    if (id === 'measure-acid') {
      const volume = positive(payload?.ml, 0);
      if (volume <= 0) return { values: { ...values }, message: '量筒还是空的，先从盐酸瓶实际量取。' };
      return {
        values: { ...values, acidMeasured: true, acidVolume: volume },
        message: `你在空量筒中量得 ${format(volume, 1)} mL 盐酸；下一步把量筒里的酸全部转入反应器。`,
      };
    }
    if (id === 'add-acid') {
      if (!values.acidMeasured) return { values: { ...values }, message: '请先用空量筒量取盐酸，不能从试剂瓶直接跳过计量。' };
      const volume = positive(payload?.ml, 0);
      if (volume <= 0) return { values: { ...values }, message: '量筒里的盐酸还没有实际倒入反应器。' };
      const concentration = positive(values.acidConcentration, 2);
      const acidMoles = concentration * volume / 1000;
      return {
        values: { ...values, acidAdded: true, acidVolume: volume, acidMoles },
        message: `量筒中的 ${format(volume, 1)} mL、${format(concentration, 2)} mol/L 盐酸已全部转入反应器，n(HCl)=${format(acidMoles, 5)} mol。`,
      };
    }
    if (id === 'react') {
      if (!values.sampleTransferred || !values.acidAdded) return { values: { ...values }, message: '反应器必须先有称好的镁样和量好的盐酸。' };
      if (!values.connected || !values.waterFilled) return { values: { ...values }, message: '先装水并连接集气装置，再开始反应。' };
      if (values.reacted) return { values: { ...values }, message: '本轮反应已经搅拌开始，请接上集气装置等待气体收集。' };
      const acidMoles = positive(values.acidMoles, 0);
      const magnesiumMoles = positive(values.trueSampleMass, 0.48) * positive(values.truePurity, 0.88) / MG_MOLAR_MASS;
      const generatedHydrogen = Math.min(magnesiumMoles, acidMoles / 2);
      const leaked = !values.airtightChecked;
      const retention = (leaked ? 0.80 : 1) * (values.waterLevelOk === false ? 0.94 : 1);
      const collectedHydrogen = generatedHydrogen * retention;
      const collectionVolume = collectedHydrogen * R_GAS * FOUNDATION_TEMPERATURE
        / (FOUNDATION_PRESSURE - FOUNDATION_WATER_PRESSURE) * 1000;
      return {
        values: {
          ...values, reacted: true, gasCollected: false, leaked, generatedHydrogen,
          collectedHydrogen, collectionVolume: finite(collectionVolume, 0),
          reactionAcidMoles: acidMoles,
          reactionAcidConcentration: positive(values.acidConcentration, 2),
          reactionAcidVolume: positive(values.acidVolume, 0),
        },
        message: '玻璃棒搅拌后气泡持续产生；把反应器接到集气装置，等气泡和液面稳定。',
      };
    }
    if (id === 'collect-gas') {
      if (!values.reacted) return { values: { ...values }, message: '还没有开始反应，集气量筒不会有本组气体。' };
      return { values: { ...values, gasCollected: true }, message: '本组湿气体已收集，液面稳定；进入读数阶段，先调内外液面相平再平视读数。' };
    }
  }

  if (stageId === 'readings') {
    if (id === 'read-conditions') {
      const temperature = values.temperature;
      const totalPressure = values.totalPressure;
      if (!Number.isFinite(temperature) || !Number.isFinite(totalPressure)) return { values: { ...values }, message: '先分别填写温度计和气压计上的读数。' };
      return {
        values: { ...values, conditionsRead: true, waterVaporPressure: FOUNDATION_WATER_PRESSURE,
          conditionReadingError: Math.abs(temperature - FOUNDATION_TEMPERATURE) > 0.05 || Math.abs(totalPressure - FOUNDATION_PRESSURE) > 0.01 },
        message: `你记录了 T=${format(temperature, 2)} K、p总=${format(totalPressure, 3)} kPa；298.15 K 时 p(H₂O)=${format(FOUNDATION_WATER_PRESSURE, 3)} kPa。`,
      };
    }
    if (id === 'read-volume') {
      if (!values.gasCollected || !Number.isFinite(values.collectionVolume)) return { values: { ...values }, message: '尚无已完成的集气过程，不能写入第一组体积。' };
      const reading = values.measuredVolume;
      if (!Number.isFinite(reading) || reading <= 0) return { values: { ...values }, message: '先平视量筒并填写第一组湿气体体积。' };
      return {
        values: { ...values, volumeRead: true, volumeReadingError: Math.abs(reading - values.collectionVolume) > 0.05 },
        message: `你记录了第一组湿气体体积 ${format(reading, 2)} mL；报告将使用这个实际读数。`,
      };
    }
    if (id === 'parallel-sample') {
      if (!values.volumeRead) return { values: { ...values }, message: '先记录第一组体积，再重新取样做平行组。' };
      return { values: { ...values, parallelSampled: true }, message: '新镁样已分三匙放到已去皮天平的称量纸上，质量与第一组相同。' };
    }
    if (id === 'parallel-transfer') {
      if (!values.parallelSampled) return { values: { ...values }, message: '平行组还没有重新称取镁样。' };
      return { values: { ...values, parallelTransferred: true }, message: '平行组镁样已分三匙转入另一只空反应器。' };
    }
    if (id === 'parallel-measure-acid') {
      const volume = positive(payload?.ml, 0);
      if (volume <= 0) return { values: { ...values }, message: '平行组量筒还是空的。' };
      return { values: { ...values, parallelAcidMeasured: true, parallelAcidVolume: volume }, message: `平行组重新量得 ${format(volume, 1)} mL 盐酸。` };
    }
    if (id === 'parallel-add-acid') {
      if (!values.parallelAcidMeasured) return { values: { ...values }, message: '平行组也要先量酸再转移。' };
      const volume = positive(payload?.ml, 0);
      if (volume <= 0) return { values: { ...values }, message: '平行组量筒里的盐酸还没有实际倒入反应器。' };
      return { values: { ...values, parallelAcidAdded: true, parallelAcidVolume: volume }, message: `平行组的 ${format(volume, 1)} mL 盐酸已全部转入反应器。` };
    }
    if (id === 'parallel-react') {
      if (!values.parallelTransferred || !values.parallelAcidAdded) return { values: { ...values }, message: '平行组必须先重新装样并加入量好的盐酸。' };
      const magnesiumMoles = positive(values.trueSampleMass, 0.48) * positive(values.truePurity, 0.88) / MG_MOLAR_MASS;
      const acidMoles = positive(values.reactionAcidConcentration, 2) * positive(values.parallelAcidVolume, 0) / 1000;
      const generatedHydrogen = Math.min(magnesiumMoles, acidMoles / 2);
      const retention = values.leaked ? 0.84 : 1.002;
      const actualParallelVolume = generatedHydrogen * retention * R_GAS * FOUNDATION_TEMPERATURE
        / (FOUNDATION_PRESSURE - FOUNDATION_WATER_PRESSURE) * 1000;
      return { values: { ...values, parallelReacted: true, parallelCollected: false, actualParallelVolume: finite(actualParallelVolume, 0) }, message: '第二组反应开始，重新连接集气装置并等待液面稳定。' };
    }
    if (id === 'parallel-collect') {
      if (!values.parallelReacted) return { values: { ...values }, message: '第二组尚未反应，不能收集平行数据。' };
      return { values: { ...values, parallelCollected: true }, message: '第二组集气完成，调平液面后自己读数。' };
    }
    if (id === 'parallel-trial') {
      if (!values.parallelCollected) return { values: { ...values }, message: '平行组必须重新取样、量酸、反应并完成集气。' };
      const reading = values.parallelVolume;
      if (!Number.isFinite(reading) || reading <= 0) return { values: { ...values }, message: '先填写第二组集气量筒的体积读数。' };
      return { values: { ...values, parallelDone: true, parallelReadingError: Math.abs(reading - values.actualParallelVolume) > 0.05 }, message: `你记录了第二组湿气体体积 ${format(reading, 2)} mL；第一组数据未被覆盖。` };
    }
  }

  return { values: { ...values }, message: '该操作未产生新的实验数据。' };
}

function foundationInstrument(values) {
  const reading = foundationReading(values);
  const rows = [];
  if (values.volumeRead && Number.isFinite(values.measuredVolume)) {
    rows.push([
      '1',
      format(values.sampleMassReading, 4),
      format(values.temperature, 2),
      format(values.totalPressure, 3),
      format(values.measuredVolume, 2),
    ]);
  }
  if (values.parallelDone && Number.isFinite(values.parallelVolume)) {
    rows.push([
      '2',
      format(values.sampleMassReading, 4),
      format(values.temperature, 2),
      format(values.totalPressure, 3),
      format(values.parallelVolume, 2),
    ]);
  }
  const status = values.parallelDone
    ? '两组平行数据已记录'
    : values.parallelCollected
      ? '第二组液面已稳定 · 请抄录量筒读数'
      : values.volumeRead
        ? '第一组数据已记录 · 平行组重新取料'
        : values.gasCollected
          ? '第一组液面已稳定 · 请抄录量筒读数'
          : values.reacted
            ? (values.leaked ? '反应中 · 本组有漏气损失' : '反应中 · 等待集气')
            : values.weighed
              ? '样品已称量 · 等待反应'
              : '待去皮与称量';
  return {
    title: '排水集气与镁样品纯度',
    status,
    visual: 'gas',
    metrics: [
      { label: '样品质量读数', value: `${format(values.sampleMassReading, 4)} g`, tone: values.weighedWithoutTare ? 'warn' : 'good' },
      { label: '气密性检查', value: values.airtightChecked ? '已检查' : '未检查', tone: values.airtightChecked ? 'good' : 'warn' },
      { label: 'n(HCl)加入量', value: values.acidAdded ? `${format(values.acidMoles, 5)} mol` : '—' },
      { label: '水槽实际加水量', value: values.waterFilled ? `${format(values.waterMl, 1)} mL` : '—', tone: values.waterLevelOk ? 'good' : values.waterFilled ? 'warn' : undefined },
      { label: '温压计示数', value: '298.15 K · 101.325 kPa' },
      { label: '第一组量筒示数', value: values.gasCollected ? `${format(values.collectionVolume, 2)} mL` : '—', tone: values.gasCollected ? 'good' : undefined },
      { label: '第二组量筒示数', value: values.parallelCollected ? `${format(values.actualParallelVolume, 2)} mL` : '—', tone: values.parallelCollected ? 'good' : undefined },
      { label: '温度记录', value: values.conditionsRead ? `${format(reading.temperature, 2)} K` : '—' },
      { label: '总压 / 水蒸气压', value: values.conditionsRead ? `${format(reading.totalPressure, 3)} / ${format(reading.waterPressure, 3)} kPa` : '—' },
      { label: '平均湿气体体积', value: values.volumeRead ? `${format(reading.volume, 2)} mL` : '—' },
    ],
    table: rows.length ? {
      headers: ['组别', '样品质量读数 / g', 'T / K', 'p总 / kPa', '湿气体体积 / mL'],
      rows,
    } : null,
    curve: null,
    note: values.leaked
      ? '本组未查气密性，收集体积已因漏气减小；报告须使用这组实际读数。即使另做平行组，也不能把漏气数据替换为理论体积。'
      : '液面稳定后，先把温压计和对应组别的量筒示数抄进右侧输入框，再点击记录。收集的是 H₂ 与水蒸气的混合物：p(H₂)=p总−p(H₂O)，V 用 L、p 用 kPa 时 R=8.314 kPa·L·mol⁻¹·K⁻¹。未扣水蒸气压会在报告计算中造成正误差。报告里还要用 R=p(H₂)V/(nT) 从这管氢气反算你自己的 R。',
  };
}

const foundationStages = [
  {
    id: 'balance',
    title: '天平去皮与称量',
    brief: '获得样品净质量；若漏去皮，含称量舟的读数会原样进入后续纯度计算。',
    help: '规范顺序是先放空称量舟并去皮，再加入样品称量。若已错误称量，可重新去皮后再次称量覆盖读数。',
    operations: [
      action('tare', '空称量舟去皮', '将称量舟质量扣除，使天平归零。'),
      action('weigh', '称取镁样品', '真实样品为 0.4800 g，其中镁质量分数固定为 0.88，其余为惰性杂质。'),
    ],
    done: (values) => Boolean(values.weighed) && Number.isFinite(values.sampleMassReading),
  },
  {
    id: 'preparation',
    title: '气密性与集气准备',
    brief: '检查装置、润洗并装水，再连接反应器；完成连接即可继续，因此漏检气密性会留下真实后果。',
    help: '阶段完成只要求装水和连接，不强制气密性检查或润洗。未检查气密性时，后续集气按固定漏气模型记录。',
    operations: [
      action('check-airtight', '检查气密性', '微热反应器，观察导管气泡与冷却后的水柱。'),
      action('rinse', '润洗集气管路', '减少挂壁与残留气泡。'),
      action('fill-water', '装水并排除空气', '为排水集气建立初始液面。'),
      action('connect', '连接反应与集气装置', '连接后仍可返回补做气密性检查，再开始反应。'),
    ],
    done: (values) => Boolean(values.waterFilled && values.connected),
  },
  {
    id: 'reaction',
    title: '加盐酸、反应与收集',
    brief: '把称好的镁转入空反应器；盐酸先量进空量筒再倒入，搅拌反应后接上集气装置。',
    help: 'n(HCl)=cV/1000，V 以你实际量取并转移的体积为准。理论氢气量取 n(Mg) 与 n(HCl)/2 的较小值。',
    operations: [
      number('acid-concentration', 'acidConcentration', '盐酸浓度', 0.10, 4.00, 0.05, 'mol/L'),
      action('transfer-mg', '把称好的镁样转入反应器', '药匙从样品天平取样，分三次放进空反应器。'),
      action('measure-acid', '从试剂瓶向量筒量取盐酸', '实际体积由松手时的倒液量决定。'),
      action('add-acid', '把量筒里的盐酸全部转入反应器', '不能从试剂瓶跳过计量直接加酸。'),
      action('react', '用玻璃棒搅拌并开始反应', '先确认镁样、盐酸、装水和连接都已完成。'),
      action('collect-gas', '连接并等待本组集气完成', '等气泡和液面稳定，不在这一步替你读体积。'),
    ],
    done: (values) => Boolean(values.gasCollected) && Number.isFinite(values.collectionVolume),
  },
  {
    id: 'readings',
    title: '温压、体积与平行数据',
    brief: '自己填写温度、总压和湿气体体积；平行组必须重新取样、量酸、反应和集气。',
    help: '体积读数前使内外液面相平。报告计算在有两组数据时使用算术平均值；只有一组也可提交，但数据评分较低。',
    operations: [
      number('gas-temperature', 'temperature', '温度计读数', 273.15, 323.15, 0.01, 'K'),
      number('gas-pressure', 'totalPressure', '大气压读数', 80, 120, 0.001, 'kPa'),
      action('read-conditions', '记录你填写的温度与压力', '298.15 K 时的饱和水蒸气压可由数据表查得。'),
      number('gas-first-volume', 'measuredVolume', '第一组湿气体体积读数', 0, 500, 0.01, 'mL'),
      action('read-volume', '记录第一组气体体积', '保存你平视量筒得到的读数。'),
      action('parallel-sample', '平行组：重新称取等量镁样'),
      action('parallel-transfer', '平行组：把镁样转入空反应器'),
      action('parallel-measure-acid', '平行组：重新量取盐酸'),
      action('parallel-add-acid', '平行组：把量筒里的酸转入反应器'),
      action('parallel-react', '平行组：搅拌反应'),
      action('parallel-collect', '平行组：连接并等待集气'),
      number('gas-second-volume', 'parallelVolume', '第二组湿气体体积读数', 0, 500, 0.01, 'mL'),
      action('parallel-trial', '记录第二组平行体积', '只有完成第二组全部操作后才能记录。'),
    ],
    done: (values) => Boolean(values.conditionsRead && values.volumeRead) && Number.isFinite(values.measuredVolume),
  },
];

const foundationReport = [
  {
    id: 'hydrogen-moles', label: '由干氢分压求 n(H₂)（有两组时取平均体积）', type: 'number', unit: 'mol',
    min: 0, max: 0.1, step: 0.00001, tolerance: 0.00002, category: 'calculation',
    expected: (values) => foundationReading(values).hydrogenMoles,
    explanation: '先用 p(H₂)=p总−p(H₂O)，再算 n=p(H₂)V/(RT)。若漏气或酸限量，这里得到的是实际收集气体对应的量，不是理论满产量。',
  },
  {
    id: 'magnesium-mass', label: '由氢气反推的镁质量', type: 'number', unit: 'g',
    min: 0, max: 2, step: 0.0001, tolerance: 0.0006, category: 'calculation',
    expected: (values) => foundationReading(values).magnesiumMass,
    explanation: '按 Mg+2HCl→MgCl₂+H₂，n(Mg)=n(H₂)，m(Mg)=n(H₂)×24.305 g/mol。惰性杂质不生成氢气。',
  },
  {
    id: 'measured-gas-constant', label: '由本组 p(H₂)、V、n(H₂)、T 反算气体常数 R', type: 'number', unit: 'J/(mol·K)',
    min: 0, max: 20, step: 0.01, tolerance: (values) => Math.abs(foundationGasConstant(values)) * 0.03 || 0.25, category: 'calculation',
    expected: foundationGasConstant,
    explanation: (values) => `把 PV=nRT 变形为 R=p(H₂)V/(nT)：p 用 kPa、V 用 L、n(H₂)=m(Mg)/24.31、T 用 K。这个 R 是你从自己收集的一管氢气里量出来的，不是从书上抄的；数据规范时应落在 8.31 J/(mol·K) 附近，当前你的实测量给出 ${format(foundationGasConstant(values), 3)}。`,
  },
  {
    id: 'apparent-purity', label: '由本次称量与集气数据求表观镁纯度', type: 'number', unit: '%',
    min: 0, max: 150, step: 0.01, tolerance: 0.15, category: 'calculation',
    expected: (values) => foundationReading(values).purity,
    explanation: (values) => `用 m(Mg)/m(样品读数)×100%。当前分母为 ${format(values.sampleMassReading, 4)} g；未去皮、漏气或酸不足都会使结果偏离真实纯度，不能改写成标准结果。`,
  },
  {
    id: 'limiting-reagent', label: '本轮反应的理论限量试剂', type: 'select', category: 'interpretation',
    options: [
      { value: 'mg', label: 'Mg（盐酸足量或过量）' },
      { value: 'hcl', label: 'HCl（酸不足）' },
    ],
    expected: (values) => foundationLimitingReagent(values),
    explanation: (values) => `比较 n(Mg) 与 n(HCl)/2。本轮加入 n(HCl)=${format(values.reactionAcidMoles, 5)} mol；较小者决定理论氢气量，是否漏气只影响收集，不改变限量试剂。`,
  },
  {
    id: 'water-vapour-error', label: '若报告计算忘记扣除水蒸气压，纯度结果偏向', type: 'select', category: 'interpretation',
    options: [
      { value: 'high', label: '偏高' },
      { value: 'low', label: '偏低' },
      { value: 'none', label: '不受影响' },
    ],
    expected: () => 'high',
    explanation: '误把 p总 当作 p(H₂) 会采用过大的氢气分压，使 n(H₂)、m(Mg) 和计算纯度均偏高。',
  },
  {
    id: 'leak-error', label: '若未查气密性且确实漏气，纯度结果偏向', type: 'select', category: 'interpretation',
    options: [
      { value: 'low', label: '偏低' },
      { value: 'high', label: '偏高' },
      { value: 'none', label: '不受影响' },
    ],
    expected: () => 'low',
    explanation: '漏气使收集体积和由理想气体方程反推的 n(H₂) 偏小，因此计算镁质量与纯度偏低；平行测定不会自动消除这种系统损失。',
  },
];

export const FOUNDATION_CAPSTONE = {
  id: 'foundations-capstone',
  module: 'gases',
  title: '章末综合实验：排水法测定不纯镁的纯度',
  subtitle: '把称量、限量试剂、湿气体分压和平行数据连成一条证据链',
  english: 'MAGNESIUM PURITY BY WATER DISPLACEMENT',
  task: '从空器材和独立试剂开始：称取不纯镁并转入反应器，向量筒实际量取盐酸后转移，搅拌反应并排水集气。自己抄录温压和两组量筒示数，扣除水蒸气后计算氢气、镁质量和表观纯度，判断限量试剂与误差方向。',
  estimatedMinutes: 28,
  summary: {
    question: '怎样让称量、反应计量和气体状态量共同支持一个可追溯的纯度结论，而不是把异常数据改成理论值？',
    connections: [
      { title: '物质的量与反应计量', text: '由 Mg+2HCl→MgCl₂+H₂ 建立 1:1 的 Mg—H₂ 关系，惰性杂质只留在样品质量分母中。', lessonIds: ['mole-stoichiometry'] },
      { title: '限量试剂与产率', text: '盐酸的浓度和体积决定另一反应上限；漏气影响实际收集量，却不改变理论限量试剂。', lessonIds: ['limiting-reagent'] },
      { title: '理想气体与分压', text: '排水收集到的是湿氢气，必须从总压扣除水蒸气压，再把毫升换算为升代入理想气体方程。', lessonIds: ['ideal-gas'] },
    ],
    formulas: [
      { expression: 'n(HCl)=c(HCl)V(HCl)/1000；n(H₂)理论=min[n(Mg), n(HCl)/2]', condition: 'V 输入为 mL；Mg+2HCl→MgCl₂+H₂，杂质不反应。' },
      { expression: 'p(H₂)=p总−p(H₂O)；n(H₂)=p(H₂)V/(RT)', condition: 'p 用 kPa、V 用 L、T 用 K，R=8.314 kPa·L·mol⁻¹·K⁻¹。' },
      { expression: 'w(Mg)=n(H₂)×24.305/m(样品读数)×100%', condition: '得到本次测量的表观纯度；称量或集气误差会传入结果。' },
      { expression: 'R=p(H₂)V/(nT)，即 PV=nRT 的变形', condition: 'p 用 kPa、V 用 L、T 用 K、n(H₂)=m(Mg)/24.31；用本组实测量反算，结果应接近 8.31 J/(mol·K)。' },
    ],
    checkpoints: ['去皮后的质量才是样品净质量', '先比较两种反应物支持的氢气量', '湿气体必须扣除水蒸气分压', '平行组求平均但不能抹平系统误差', '同一管氢气的 p、V、n、T 也能反算出你自己的 R'],
  },
  materials: [
    { name: '不纯镁样品与称量舟', detail: '每份真实样品 0.4800 g，镁质量分数 0.88，其余为不与盐酸反应的惰性杂质。' },
    { name: '盐酸与空量筒', detail: '盐酸浓度由学生设定；从独立试剂瓶向量筒实际量取，再把量筒中的酸全部转入空反应器。' },
    { name: '排水集气装置', detail: '反应器、导管、量气管与水准装置，支持气密性检查和液面相平读数。' },
    { name: '温度计与气压计', detail: '本组环境读数 298.15 K、101.325 kPa，饱和水蒸气压 3.169 kPa。' },
  ],
  safety: ['盐酸有腐蚀性，佩戴护目镜与手套，若接触皮肤立即用大量水冲洗。', '氢气易燃，远离明火与火花并保证通风，不得点燃收集气体。', '连接玻璃仪器时避免硬压；反应器不得密闭到无法释放压力。', '本实验为确定性虚拟模型，异常读数应保留并分析，不可擅自替换。'],
  initial: {
    tared: false,
    weighed: false,
    weighedWithoutTare: false,
    weighCount: 0,
    sampleMassReading: null,
    trueSampleMass: 0.4800,
    truePurity: 0.88,
    rinsed: false,
    waterFilled: false,
    waterMl: 0,
    waterLevelOk: false,
    connected: false,
    airtightChecked: false,
    airtight: false,
    sampleTransferred: false,
    acidConcentration: 2.00,
    acidVolume: null,
    acidMeasured: false,
    acidAdded: false,
    acidMoles: 0,
    reacted: false,
    gasCollected: false,
    leaked: false,
    generatedHydrogen: null,
    collectedHydrogen: null,
    collectionVolume: null,
    reactionAcidMoles: null,
    reactionAcidConcentration: null,
    reactionAcidVolume: null,
    conditionsRead: false,
    conditionReadingError: false,
    temperature: null,
    totalPressure: null,
    waterVaporPressure: null,
    volumeRead: false,
    volumeReadingError: false,
    measuredVolume: null,
    parallelSampled: false,
    parallelTransferred: false,
    parallelAcidMeasured: false,
    parallelAcidAdded: false,
    parallelAcidVolume: null,
    parallelReacted: false,
    parallelCollected: false,
    actualParallelVolume: null,
    parallelDone: false,
    parallelReadingError: false,
    parallelVolume: null,
  },
  stages: foundationStages,
  report: foundationReport,
  operate: foundationOperate,
  instrument: foundationInstrument,
  scores: {
    operation: (values) => score(
      (values.tared && values.weighed && !values.weighedWithoutTare ? 15 : 0)
      + (values.rinsed ? 5 : 0)
      + (values.airtightChecked ? 10 : 0)
      + (values.waterFilled ? 5 : 0)
      + (values.connected ? 5 : 0)
      + (values.sampleTransferred ? 5 : 0)
      + (values.acidMeasured ? 5 : 0)
      + (values.acidAdded && values.reacted ? 5 : 0)
      + (values.gasCollected ? 5 : 0)
      + (values.conditionsRead ? 5 : 0)
      + (values.volumeRead ? 5 : 0)
      + (values.parallelSampled && values.parallelTransferred ? 10 : 0)
      + (values.parallelAcidMeasured && values.parallelAcidAdded ? 10 : 0)
      + (values.parallelReacted && values.parallelCollected && values.parallelDone ? 10 : 0),
    ),
    data: (values) => score(
      (values.weighed && !values.weighedWithoutTare && Math.abs(finite(values.sampleMassReading, 0) - finite(values.trueSampleMass, 0.48)) < 0.00005 ? 20 : 0)
      + (values.gasCollected && !values.leaked && values.waterLevelOk ? 20 : 0)
      + (values.conditionsRead && !values.conditionReadingError ? 20 : 0)
      + (values.volumeRead && !values.volumeReadingError ? 20 : 0)
      + (values.parallelDone && !values.parallelReadingError ? 20 : 0),
    ),
  },
};

const MS_PEAKS = [
  { isotope: '³⁵Cl', mass: 34.96885, abundance: 75.78, area: 100 },
  { isotope: '³⁷Cl', mass: 36.96590, abundance: 24.22, area: 100 * 24.22 / 75.78 },
];

const PES_PEAKS = [
  { orbital: '1s', energy: 1071.7, response: 2, width: 8 },
  { orbital: '2s', energy: 63.5, response: 2, width: 3 },
  { orbital: '2p', energy: 30.4, response: 6, width: 2.5 },
  { orbital: '3s', energy: 5.14, response: 1, width: 1.5 },
];

const XRD_PEAKS = [
  { hkl: '(111)', h: 1, k: 1, l: 1, intensity: 35 },
  { hkl: '(200)', h: 2, k: 0, l: 0, intensity: 100 },
  { hkl: '(220)', h: 2, k: 2, l: 0, intensity: 60 },
  { hkl: '(311)', h: 3, k: 1, l: 1, intensity: 15 },
  { hkl: '(222)', h: 2, k: 2, l: 2, intensity: 20 },
  { hkl: '(400)', h: 4, k: 0, l: 0, intensity: 30 },
].map((peak) => {
  const d = NACL_REFERENCE_A / Math.sqrt(peak.h ** 2 + peak.k ** 2 + peak.l ** 2);
  const twoTheta = 2 * Math.asin(CU_K_ALPHA / (2 * d)) * 180 / Math.PI;
  return { ...peak, d, twoTheta };
});

function microAverageMass(values) {
  if (!Array.isArray(values.msPeaks) || values.msPeaks.length < 2) return 0;
  const weighted = values.msPeaks.reduce((sum, peak) => sum + finite(peak.observedMz, 0) * positive(peak.abundance, 0), 0);
  const abundance = values.msPeaks.reduce((sum, peak) => sum + positive(peak.abundance, 0), 0);
  return abundance > 0 ? finite(weighted / abundance, 0) : 0;
}

function microFirstD(values) {
  const first = Array.isArray(values.xrdPeaks) ? values.xrdPeaks[0] : null;
  if (!first || !Number.isFinite(first.observedTwoTheta)) return 0;
  const theta = first.observedTwoTheta * Math.PI / 360;
  const denominator = 2 * Math.sin(theta);
  return denominator > 0 ? finite(CU_K_ALPHA / denominator, 0) : 0;
}

function microCellEdge(values) {
  return finite(microFirstD(values) * Math.sqrt(3), 0);
}

function microCellZ(values) {
  const a = microCellEdge(values);
  const density = positive(values.densityMeasured, 0);
  if (a <= 0 || density <= 0) return 0;
  const aCm = a * 1e-8;
  return finite(density * AVOGADRO * aCm ** 3 / 58.44, 0);
}

function microAvogadro(values) {
  // Nₐ = 4×M(NaCl)/(ρ·a³)，Z=4；a 由 Å×10⁻⁸ 转为 cm，M=58.44 g/mol
  const a = microCellEdge(values);
  const density = positive(values.densityMeasured, 0);
  const molarMass = positive(values.molarMass, 58.44) || 58.44;
  if (a <= 0 || density <= 0) return 0;
  const aCm = a * 1e-8;
  return finite(4 * molarMass / (density * aCm ** 3), 0);
}

function microOperate(values, stageId, operation) {
  const id = operation.id;
  if (stageId === 'isotope-ms') {
    if (id === 'calibrate-ms') {
      return { values: { ...values, msCalibrated: true }, message: '质谱质量轴已校准；再次扫描时不再附加未校准偏移。已有旧谱不会被偷偷改写。' };
    }
    if (id === 'prepare-ms-sample') {
      return { values: { ...values, msSampleLoaded: true, msInjected: false }, message: '独立氯同位素样品已装入空进样器，还需进样。' };
    }
    if (id === 'inject-ms') {
      if (!values.msSampleLoaded) return { values: { ...values }, message: '进样器还是空的；先装入独立氯样品。' };
      return { values: { ...values, msInjected: true }, message: '氯同位素样品已进样，等待扫描。' };
    }
    if (id === 'scan-ms') {
      if (!values.msInjected) return { values: { ...values }, message: '尚未进样，不能获得同位素质谱。' };
      const offset = values.msCalibrated ? 0 : 0.12;
      const msPeaks = MS_PEAKS.map((peak) => ({ ...peak, observedMz: peak.mass + offset }));
      return {
        values: { ...values, msScanned: true, msPeaksRead: false, msOffsetApplied: offset, msPeaks },
        message: offset
          ? '扫描完成：本次未校准，两个观测 m/z 均带 +0.12 的固定偏移；偏移值与本谱一起保存。'
          : '扫描完成：质量轴已校准，获得 ³⁵Cl 与 ³⁷Cl 两组峰及相对丰度。',
      };
    }
    if (id === 'read-ms') {
      if (!values.msScanned) return { values: { ...values }, message: '尚无质谱扫描数据可读。' };
      return { values: { ...values, msPeaksRead: true }, message: `已读取两组峰，丰度为 75.78% 与 24.22%；本谱 m/z 偏移为 +${format(values.msOffsetApplied, 2)}。` };
    }
  }

  if (stageId === 'sodium-pes') {
    if (id === 'calibrate-pes') {
      return { values: { ...values, pesCalibrated: true }, message: 'PES 结合能轴已校准；需重新扫描才会生成零偏移数据。' };
    }
    if (id === 'load-pes-sample') {
      return { values: { ...values, pesSampleLoaded: true, pesLoaded: false }, message: '钠样品已取到空样品室，还需关闭并抽真空。' };
    }
    if (id === 'load-pes') {
      if (!values.pesSampleLoaded) return { values: { ...values }, message: '样品室还是空的；先取钠样品。' };
      return { values: { ...values, pesLoaded: true }, message: '钠样品已装入并建立真空，等待光电子能谱扫描。' };
    }
    if (id === 'scan-pes') {
      if (!values.pesLoaded) return { values: { ...values }, message: '尚未装入钠样品，不能扫描 PES。' };
      const offset = values.pesCalibrated ? 0 : 0.40;
      const pesPeaks = PES_PEAKS.map((peak) => ({ ...peak, observedEnergy: peak.energy + offset }));
      return {
        values: { ...values, pesScanned: true, pesPeaksRead: false, pesOffsetApplied: offset, pesPeaks },
        message: offset
          ? 'PES 扫描完成：未校准时所有结合能读数统一附加 +0.40 eV，并随本谱保存。'
          : 'PES 扫描完成：获得 1s、2s、2p、3s 四个教学简化峰。',
      };
    }
    if (id === 'read-pes') {
      if (!values.pesScanned) return { values: { ...values }, message: '尚无 PES 扫描数据可读。' };
      return { values: { ...values, pesPeaksRead: true }, message: `已读取四个峰及简化响应 2:2:6:1；本谱结合能偏移为 +${format(values.pesOffsetApplied, 2)} eV。` };
    }
  }

  if (stageId === 'nacl-xrd') {
    if (id === 'calibrate-xrd') {
      return { values: { ...values, xrdCalibrated: true }, message: 'XRD 零点已校准；重新扫描后 2θ 不再附加 +0.20° 偏移。' };
    }
    if (id === 'load-xrd-sample') {
      return { values: { ...values, xrdSampleLoaded: true, xrdPressed: false, xrdLoaded: false }, message: 'NaCl 粉末已取到空样品台，还需压平。' };
    }
    if (id === 'press-xrd') {
      if (!values.xrdSampleLoaded) return { values: { ...values }, message: '样品台还是空的；先取 NaCl 粉末。' };
      return { values: { ...values, xrdPressed: true }, message: '粉末已压平，可以把样品台装入 XRD。' };
    }
    if (id === 'load-xrd') {
      if (!values.xrdSampleLoaded || !values.xrdPressed) return { values: { ...values }, message: '先取 NaCl 粉末并压平，再装样品台。' };
      return { values: { ...values, xrdLoaded: true }, message: 'NaCl 粉末样品已装样，使用 Cu Kα，λ=1.5406 Å。' };
    }
    if (id === 'scan-xrd') {
      if (!values.xrdLoaded) return { values: { ...values }, message: '尚未装入 NaCl 样品，不能扫描 XRD。' };
      const offset = values.xrdCalibrated ? 0 : 0.20;
      const xrdPeaks = XRD_PEAKS.map((peak) => ({ ...peak, observedTwoTheta: peak.twoTheta + offset }));
      return {
        values: { ...values, xrdScanned: true, xrdPeaksRead: false, xrdOffsetApplied: offset, xrdPeaks },
        message: offset
          ? 'XRD 扫描完成：未做零点校准，所有观测 2θ 整体偏 +0.20°；峰表与曲线均使用此读数。'
          : 'XRD 扫描完成：峰表给出观测 2θ 与允许衍射 (hkl)，首峰为 (111)。',
      };
    }
    if (id === 'read-xrd') {
      if (!values.xrdScanned) return { values: { ...values }, message: '尚无 XRD 扫描数据可读。' };
      return { values: { ...values, xrdPeaksRead: true }, message: `已读取 ${values.xrdPeaks.length} 个允许衍射峰；本谱 2θ 偏移为 +${format(values.xrdOffsetApplied, 2)}°。` };
    }
  }

  if (stageId === 'density-cell') {
    if (id === 'weigh-density-empty') {
      return { values: { ...values, densityEmptyMass: 10.000, densityMeasured: null }, message: '空密度瓶质量为 10.000 g。' };
    }
    if (id === 'load-density-sample') {
      return { values: { ...values, densitySampleLoaded: true, densityLoadedMass: null, densityMeasured: null }, message: 'NaCl 已装入空密度瓶，还需再次称量。' };
    }
    if (id === 'weigh-density-loaded') {
      if (!values.densitySampleLoaded || !Number.isFinite(values.densityEmptyMass)) return { values: { ...values }, message: '先称空瓶并装入 NaCl，再称总质量。' };
      return { values: { ...values, densityLoadedMass: 31.650 }, message: '密度瓶与 NaCl 总质量为 31.650 g，样品净质量为 21.650 g。' };
    }
    if (id === 'measure-density-volume') {
      return { values: { ...values, densityVolumeMl: 10.000, densityMeasured: null }, message: '样品等效体积记录为 10.000 mL。' };
    }
    if (id === 'measure-density') {
      if (!Number.isFinite(values.densityEmptyMass) || !Number.isFinite(values.densityLoadedMass) || !Number.isFinite(values.densityVolumeMl)) {
        return { values: { ...values }, message: '缺少空瓶质量、总质量或体积，不能直接给出密度。' };
      }
      const density = finite((values.densityLoadedMass - values.densityEmptyMass) / values.densityVolumeMl, 0);
      return { values: { ...values, densityMeasured: density, molarMass: 58.44 }, message: `ρ=(31.650−10.000)/10.000=${format(density, 3)} g/cm³；NaCl 摩尔质量取 58.44 g/mol。` };
    }
    if (id === 'count-cell') {
      return {
        values: { ...values, cellCounted: true, chloridePerCell: 4, sodiumPerCell: 4 },
        message: '共享计数完成：Cl⁻ 为 8×1/8+6×1/2=4；Na⁺ 为 12×1/4+1=4，支持每晶胞 4 个 NaCl 化学式单位。',
      };
    }
  }

  return { values: { ...values }, message: '该操作未产生新的仪器数据。' };
}

function emptyMicroInstrument(title, status, note) {
  return { title, status, visual: 'micro', metrics: [], table: null, curve: null, note };
}

function microInstrument(values, state = {}) {
  const activeStage = Number.isInteger(state?.activeStage) ? Math.max(0, Math.min(3, state.activeStage)) : 0;
  if (activeStage === 0) {
    if (!values.msScanned) {
      return emptyMicroInstrument('氯同位素质谱', values.msInjected ? '已进样 · 等待扫描' : '待校准与进样', '校准是可选操作；若跳过，扫描峰会带可追溯的 +0.12 m/z 偏移。');
    }
    const peaks = Array.isArray(values.msPeaks) ? values.msPeaks : [];
    const curvePoints = gaussianPoints(34.5, 37.65, 420, peaks.map((peak) => ({
      center: peak.observedMz,
      amplitude: peak.area / 100,
      width: 0.035,
    })));
    return {
      title: '氯同位素质谱',
      status: values.msPeaksRead ? '同位素峰已读取' : '扫描完成 · 等待读峰',
      visual: 'micro',
      metrics: [
        { label: '质量轴校准', value: values.msOffsetApplied === 0 ? '本谱已校准' : '本谱未校准', tone: values.msOffsetApplied === 0 ? 'good' : 'warn' },
        { label: 'm/z 固定偏移', value: `+${format(values.msOffsetApplied, 2)}` },
        { label: '³⁵Cl / ³⁷Cl 丰度', value: '75.78% / 24.22%' },
        { label: '加权平均相对原子质量', value: values.msPeaksRead ? format(microAverageMass(values), 4) : '—' },
      ],
      table: {
        headers: ['同位素归属', '观测 m/z', '相对丰度 / %', '相对峰面积'],
        rows: peaks.map((peak) => [peak.isotope, format(peak.observedMz, 5), format(peak.abundance, 2), format(peak.area, 2)]),
      },
      curve: {
        title: '氯同位素质谱（双高斯峰叠加）', xLabel: '观测 m/z', yLabel: '相对信号',
        series: [{ name: 'MS 扫描', color: '#6479ce', points: curvePoints }], markers: [],
      },
      note: '用观测峰位与丰度加权：Ā=Σfᵢmᵢ。精确同位素质量约 34.96885 与 36.96590；未校准时报告应沿用带偏移的观测峰位。',
    };
  }

  if (activeStage === 1) {
    if (!values.pesScanned) {
      return emptyMicroInstrument('钠光电子能谱', values.pesLoaded ? '已装样 · 等待扫描' : '待校准与装样', '未校准时所有结合能读数带 +0.40 eV 固定偏移；重新校准不会自动改写旧谱。');
    }
    const peaks = Array.isArray(values.pesPeaks) ? values.pesPeaks : [];
    const curvePoints = gaussianPoints(0, 1150, 1000, peaks.map((peak) => ({
      center: peak.observedEnergy,
      amplitude: peak.response / 6,
      width: peak.width,
    })));
    return {
      title: '钠光电子能谱',
      status: values.pesPeaksRead ? '四个轨道峰已读取' : '扫描完成 · 等待读峰',
      visual: 'micro',
      metrics: [
        { label: '结合能轴', value: values.pesOffsetApplied === 0 ? '本谱已校准' : '本谱未校准', tone: values.pesOffsetApplied === 0 ? 'good' : 'warn' },
        { label: '结合能固定偏移', value: `+${format(values.pesOffsetApplied, 2)} eV` },
        { label: '简化峰响应比', value: '1s:2s:2p:3s = 2:2:6:1' },
      ],
      table: {
        headers: ['轨道归属', '观测结合能 / eV', '教学简化响应'],
        rows: peaks.map((peak) => [peak.orbital, format(peak.observedEnergy, 2), format(peak.response, 0)]),
      },
      curve: {
        title: 'Na 的 PES（多高斯峰叠加）', xLabel: '观测结合能 / eV', yLabel: '教学简化相对响应',
        series: [{ name: 'PES 扫描', color: '#168b7d', points: curvePoints }], markers: [],
      },
      note: 'PES 峰强采用电子计数响应的教学简化模型，只用于联系 1s²2s²2p⁶3s¹；不能直接当作通用精确强度规则，真实强度还受光电离截面、仪器响应等影响。',
    };
  }

  if (activeStage === 2) {
    if (!values.xrdScanned) {
      return emptyMicroInstrument('NaCl 的 X 射线衍射', values.xrdLoaded ? '已装样 · 等待扫描' : '待零点校准与装样', '使用 Cu Kα λ=1.5406 Å。未零点校准时，所有观测 2θ 整体偏 +0.20°。');
    }
    const peaks = Array.isArray(values.xrdPeaks) ? values.xrdPeaks : [];
    const curvePoints = gaussianPoints(20, 75, 600, peaks.map((peak) => ({
      center: peak.observedTwoTheta,
      amplitude: peak.intensity / 100,
      width: 0.12,
    })));
    return {
      title: 'NaCl 的 X 射线衍射',
      status: values.xrdPeaksRead ? '允许衍射峰已读取' : '扫描完成 · 等待读峰',
      visual: 'micro',
      metrics: [
        { label: 'Cu Kα 波长', value: '1.5406 Å' },
        { label: '零点状态', value: values.xrdOffsetApplied === 0 ? '本谱已校准' : '本谱未校准', tone: values.xrdOffsetApplied === 0 ? 'good' : 'warn' },
        { label: '2θ 固定偏移', value: `+${format(values.xrdOffsetApplied, 2)}°` },
        { label: '首峰归属', value: peaks.length ? `${peaks[0].hkl} · ${format(peaks[0].observedTwoTheta, 3)}°` : '—' },
      ],
      table: {
        headers: ['允许衍射 (hkl)', '观测 2θ / °', '相对强度'],
        rows: peaks.map((peak) => [peak.hkl, format(peak.observedTwoTheta, 3), format(peak.intensity, 0)]),
      },
      curve: {
        title: 'NaCl 粉末 XRD（多高斯峰叠加）', xLabel: '观测 2θ / °', yLabel: '相对衍射强度',
        series: [{ name: 'XRD 扫描', color: '#d47443', points: curvePoints }], markers: [],
      },
      note: '首峰 (111) 用于计算：d=λ/[2sin(2θ/2)]，再由立方晶系 a=d√(h²+k²+l²)。未校准时须使用带 +0.20° 偏移的实际读数。',
    };
  }

  const z = microCellZ(values);
  const avogadro = microAvogadro(values);
  return {
    title: '密度与 NaCl 晶胞计数',
    status: values.cellCounted && Number.isFinite(values.densityMeasured) ? '密度与共享计数已记录' : '等待密度测量与晶胞计数',
    visual: 'micro',
    metrics: [
      { label: '密度', value: Number.isFinite(values.densityMeasured) ? `${format(values.densityMeasured, 3)} g/cm³` : '—' },
      { label: '摩尔质量', value: `${format(values.molarMass, 2)} g/mol` },
      { label: 'XRD 首峰反推 a', value: values.xrdScanned ? `${format(microCellEdge(values), 4)} Å` : '—' },
      { label: '密度法 Z', value: z > 0 ? format(z, 3) : '—' },
      { label: 'Nₐ（X 射线-密度法）', value: avogadro > 0 ? `${format(avogadro / 1e23, 4)}×10²³ mol⁻¹` : '—' },
    ],
    table: values.cellCounted ? {
      headers: ['粒子或位置', '共享计数', '每晶胞净数'],
      rows: [
        ['Cl⁻：顶点与面心', '8×1/8 + 6×1/2', format(values.chloridePerCell, 0)],
        ['Na⁺：棱心与体心', '12×1/4 + 1', format(values.sodiumPerCell, 0)],
        ['NaCl 化学式单位', 'Z=ρNₐa³/M', format(z, 3)],
      ],
    } : null,
    curve: null,
    note: 'Z=ρNₐa³/M，其中 a(Å)×10⁻⁸ 转为 cm。Cl⁻ 构成 FCC 亚晶格，Na⁺ 占全部八面体空隙；Z=4 表示 4 个化学式单位，不是 4 个孤立 NaCl 分子。',
  };
}

const microStages = [
  {
    id: 'isotope-ms',
    title: '氯同位素质谱',
    brief: '校准、进样、扫描并读取 ³⁵Cl/³⁷Cl 峰。未校准时观测 m/z 固定偏 +0.12。',
    help: '相对丰度为 75.78% 与 24.22%，相对峰面积约 100:31.96。校准后需重新扫描才能得到零偏移数据。',
    operations: [
      action('calibrate-ms', '校准质量轴', '校准只影响之后的扫描，旧谱保留原偏移。'),
      action('prepare-ms-sample', '把独立氯同位素样品瓶装入空进样器'),
      action('inject-ms', '把进样器中的样品送入质谱仪'),
      action('scan-ms', '扫描同位素质谱'),
      action('read-ms', '读取峰位与丰度'),
    ],
    done: (values) => Boolean(values.msScanned && values.msPeaksRead) && Array.isArray(values.msPeaks) && values.msPeaks.length === 2,
  },
  {
    id: 'sodium-pes',
    title: '钠光电子能谱',
    brief: '用结合能峰与教学简化响应联系 Na 的电子排布；未校准时能量整体偏 +0.40 eV。',
    help: '峰强只是电子计数响应的教学简化，不是通用精确强度定律。读峰后可继续，即使能轴尚未校准。',
    operations: [
      action('calibrate-pes', '校准结合能轴'),
      action('load-pes-sample', '用药匙把钠样品取到空样品室'),
      action('load-pes', '关闭样品室并抽真空'),
      action('scan-pes', '扫描光电子能谱'),
      action('read-pes', '读取轨道峰与简化响应'),
    ],
    done: (values) => Boolean(values.pesScanned && values.pesPeaksRead) && Array.isArray(values.pesPeaks) && values.pesPeaks.length === 4,
  },
  {
    id: 'nacl-xrd',
    title: 'NaCl 的 X 射线衍射',
    brief: '扫描 Cu Kα 粉末衍射并读取 2θ 与允许 (hkl)；未零点校准时 2θ 整体偏 +0.20°。',
    help: '依据 1/d²=(h²+k²+l²)/a² 与 nλ=2d sinθ，本实验取 n=1。首峰 (111) 可用于求 d 和 a。',
    operations: [
      action('calibrate-xrd', '校准衍射零点'),
      action('load-xrd-sample', '用药匙把 NaCl 粉末取到空样品台'),
      action('press-xrd', '用压样工具把粉末压平'),
      action('load-xrd', '把样品台装入 XRD 仪'),
      action('scan-xrd', '扫描 XRD 谱'),
      action('read-xrd', '读取 2θ 与 (hkl)'),
    ],
    done: (values) => Boolean(values.xrdScanned && values.xrdPeaksRead) && Array.isArray(values.xrdPeaks) && values.xrdPeaks.length >= 4,
  },
  {
    id: 'density-cell',
    title: '密度与晶胞计数',
    brief: '测量 2.165 g/cm³ 的密度，结合 XRD 的 a 求 Z，并用 FCC 阴离子亚晶格和八面体空隙核对。',
    help: 'ρ=ZM/(Nₐa³)，所以 Z=ρNₐa³/M。a 必须由 Å 转为 cm；共享计数用于独立核对，不替代密度计算。',
    operations: [
      action('weigh-density-empty', '称量空密度瓶'),
      action('load-density-sample', '把 NaCl 样品装入空密度瓶'),
      action('weigh-density-loaded', '称量密度瓶与样品总质量'),
      action('measure-density-volume', '向量筒量取样品等效体积 10.00 mL'),
      action('measure-density', '由两次称量和体积计算 NaCl 密度'),
      action('count-cell', '执行晶胞共享计数', '分别计算 Cl⁻ 与 Na⁺ 的晶胞净数。'),
    ],
    done: (values) => Boolean(values.cellCounted) && Number.isFinite(values.densityMeasured),
  },
];

const microReport = [
  {
    id: 'chlorine-average-mass', label: '由观测同位素峰与丰度求氯的加权平均相对原子质量', type: 'number',
    min: 30, max: 40, step: 0.001, tolerance: 0.01, category: 'calculation',
    expected: (values) => microAverageMass(values),
    explanation: (values) => `按 Σfᵢmᵢ/Σfᵢ，丰度用 75.78% 和 24.22%。本谱固定 m/z 偏移为 +${format(values.msOffsetApplied, 2)}，未校准时加权结果也保留该偏移；校准谱约为 35.45。`,
  },
  {
    id: 'isotope-interpretation', label: '约 3:1 的双峰与 75.78%/24.22% 丰度支持哪种解释', type: 'select', category: 'interpretation',
    options: [
      { value: 'two-isotopes', label: '氯含 ³⁵Cl 与 ³⁷Cl 两种主要同位素' },
      { value: 'two-charges', label: '同一同位素只形成两种电荷，峰位差即质量差' },
      { value: 'chlorine-diatomic', label: '单原子氯的平均质量必须等于 35 或 37' },
    ],
    expected: () => 'two-isotopes',
    explanation: '两个同位素峰及相对丰度共同支持天然氯的同位素组成；加权平均值不必等于任一整质量数。',
  },
  {
    id: 'sodium-configuration', label: 'PES 的四个轨道峰及简化响应支持哪组 Na 电子排布', type: 'select', category: 'interpretation',
    options: [
      { value: 'na-ground', label: '1s² 2s² 2p⁶ 3s¹' },
      { value: 'na-ion', label: '1s² 2s² 2p⁶' },
      { value: 'na-excited-wrong', label: '1s² 2s² 2p⁵ 3s²' },
    ],
    expected: () => 'na-ground',
    explanation: '四个轨道归属与教学简化响应 2:2:6:1 合计 11 个电子，对应中性 Na 的 1s²2s²2p⁶3s¹；该峰强模型不冒充通用精确强度规则。',
  },
  {
    id: 'first-peak-d', label: '由 XRD 首峰 (111) 的观测 2θ 求晶面间距 d', type: 'number', unit: 'Å',
    min: 2, max: 5, step: 0.001, tolerance: 0.004, category: 'calculation',
    expected: (values) => microFirstD(values),
    explanation: '一级衍射取 n=1，θ=2θ/2，d=λ/(2sinθ)，λ=1.5406 Å。若未校准，应沿用本谱带 +0.20° 偏移的观测 2θ。',
  },
  {
    id: 'cell-edge-a', label: '由首峰 (111) 反推立方晶胞参数 a', type: 'number', unit: 'Å',
    min: 4, max: 7, step: 0.001, tolerance: 0.006, category: 'calculation',
    expected: (values) => microCellEdge(values),
    explanation: '立方晶系 1/d²=(h²+k²+l²)/a²，因此 (111) 有 a=d√3。校准谱给出约 5.640 Å，未校准谱会留下可追踪的小偏差。',
  },
  {
    id: 'anion-sublattice', label: 'NaCl 中 Cl⁻ 阴离子亚晶格类型', type: 'select', category: 'interpretation',
    options: [
      { value: 'fcc', label: '面心立方（FCC）' },
      { value: 'bcc', label: '体心立方（BCC）' },
      { value: 'simple-cubic', label: '简单立方' },
    ],
    expected: () => 'fcc',
    explanation: 'Cl⁻ 可放在 8 个顶点与 6 个面心，构成 FCC 亚晶格；这与 NaCl 的允许衍射和晶胞共享计数一致。',
  },
  {
    id: 'sodium-sites', label: 'Na⁺ 在 Cl⁻ FCC 亚晶格中的位置', type: 'select', category: 'interpretation',
    options: [
      { value: 'octahedral', label: '占全部八面体空隙，六配位' },
      { value: 'tetrahedral', label: '占全部四面体空隙，四配位' },
      { value: 'cubic', label: '只占简单立方体心，八配位' },
    ],
    expected: () => 'octahedral',
    explanation: 'Na⁺ 位于棱心和体心，等价于占据 FCC 阴离子亚晶格的全部八面体空隙，每个 Na⁺ 周围有 6 个最近邻 Cl⁻。',
  },
  {
    id: 'formula-units-z', label: '由 ρ=2.165 g/cm³、M=58.44 g/mol 与 XRD 的 a 求 Z', type: 'number',
    min: 0, max: 10, step: 0.01, tolerance: 0.06, category: 'calculation',
    expected: (values) => microCellZ(values),
    explanation: 'Z=ρNₐa³/M，Nₐ=6.022×10²³ mol⁻¹，a 从 Å 乘 10⁻⁸ 转为 cm。校准数据得 Z 约 4，并与 4 个 Cl⁻、4 个 Na⁺ 的共享计数相互验证。',
  },
  {
    id: 'avogadro-xrd-density', label: '把 Z=4 反过来用：由 ρ、a、M 反算 Nₐ（×10²³）', type: 'number', unit: '×10²³ mol⁻¹',
    min: 0, max: 20, step: 0.001, tolerance: (values) => Math.abs(microAvogadro(values) / 1e23) * 0.02 || 0.15, category: 'calculation',
    expected: (values) => microAvogadro(values) / 1e23,
    explanation: 'Nₐ=4M/(ρa³)，M=58.44 g/mol，a 由 Å×10⁻⁸ 转为 cm。这是三路测 Nₐ 的第三路：01 章用单分子膜铺展估分子面积、10 章用电解法数电子、13 章用 X 射线-密度法数晶胞。三条互不相干的路线最后落在同一个数 6.02×10²³ 上，这才是它可信的原因。',
  },
  {
    id: 'evidence-scope', label: '分子极性、分子间作用力与电解质这几部分的内容应怎样接入这份结构报告', type: 'select', category: 'interpretation',
    options: [
      { value: 'model-links', label: '作为前面几章模型探究的证据联系，不声称由这三台仪器直接测得' },
      { value: 'direct-ms', label: '氯质谱已经直接测出所有分子的极性和分子间作用力' },
      { value: 'direct-xrd', label: 'NaCl 的 XRD 已直接给出任意溶液的电导率' },
    ],
    expected: () => 'model-links',
    explanation: '仪器证据分别支持同位素、电子排布和晶体结构。极性、分子间作用力及电解质行为需联系前面几章的模型与实验，不能硬说成一台仪器的直接测量结果。',
  },
];

export const MICRO_CAPSTONE = {
  id: 'micro-capstone',
  module: 'crystals',
  title: '章末综合实验：仪器证据推断微观结构',
  subtitle: '从同位素、电子结合能与衍射峰走向 NaCl 晶胞',
  english: 'STRUCTURAL INFERENCE FROM INSTRUMENTAL EVIDENCE',
  task: '分别完成氯同位素质谱、钠光电子能谱、NaCl XRD 与密度/晶胞计数。保留校准偏移，计算平均原子质量、首峰 d/a 和 Z，并解释 FCC 阴离子亚晶格与 Na⁺ 八面体配位。',
  estimatedMinutes: 32,
  summary: {
    question: '如何把不同仪器给出的有限证据组合成结构结论，同时明确教学模型和证据边界？',
    connections: [
      { title: '原子、离子与电子排布', text: '氯同位素峰支持平均原子质量，Na 的 PES 轨道归属与简化响应联系 1s²2s²2p⁶3s¹；两者不是同一种测量。', lessonIds: ['atom-ion', 'electron-configuration'] },
      { title: '分子极性与偶极模型', text: '化学键和分子极性需由化学键与分子结构一章的偶极矢量及几何模型探究，本实验的 MS/PES/XRD 不直接测定一般分子的偶极矩。', lessonIds: ['molecule-geometry', 'chemical-bonding'] },
      { title: '分子间作用力的证据边界', text: '分子间作用力连接结构、沸点和溶解等模型现象；不能把这些关系硬说成氯质谱或 NaCl 衍射的直接输出。', lessonIds: ['intermolecular-forces'] },
      { title: '晶体、晶胞与空隙', text: 'XRD 的 d/a、FCC 阴离子亚晶格、Na⁺ 八面体空隙和密度法 Z=4 在结构报告中相互核对。', lessonIds: ['crystal-lattice', 'crystal-cells'] },
      { title: '电解质与溶解后的粒子', text: 'NaCl 晶胞计数描述固体；电解质章节另用解离、浓度和迁移模型解释溶液导电，XRD 本身不直接给出电导率。', lessonIds: ['solution-electrolyte'] },
    ],
    formulas: [
      { expression: 'Ā(Cl)=Σfᵢmᵢ/Σfᵢ', condition: 'f 使用 75.78% 与 24.22%；m 使用本谱观测峰位，未校准偏移不得隐去。' },
      { expression: '1/d²=(h²+k²+l²)/a²；nλ=2d sinθ', condition: '立方晶系，一级衍射 n=1，Cu Kα λ=1.5406 Å，θ=2θ/2。' },
      { expression: 'ρ=ZM/(Nₐa³)，故 Z=ρNₐa³/M', condition: 'ρ=2.165 g/cm³，M=58.44 g/mol，a 由 Å 转为 cm，Nₐ=6.022×10²³ mol⁻¹。' },
      { expression: 'Nₐ=4M/(ρa³)', condition: '把 Z=4 反过来解出 Nₐ；与单分子膜法、电解法互为独立验证。' },
    ],
    checkpoints: ['校准只影响重新扫描的数据', 'PES 峰强是教学简化而非通用精确规则', '首峰角度先用 2θ/2', '密度公式中的晶胞边长统一为 cm', '结构报告不得扩大仪器的直接证据范围', 'Nₐ 既能正着用也能反着算，三条独立路线应指向同一个数'],
  },
  materials: [
    { name: '氯同位素质谱模型', detail: '³⁵Cl/³⁷Cl 精确质量 34.96885/36.96590，丰度 75.78%/24.22%；未校准偏移 +0.12 m/z。' },
    { name: '钠光电子能谱模型', detail: '1s、2s、2p、3s 教学峰；未校准结合能偏移 +0.40 eV，峰响应采用简化电子计数。' },
    { name: 'NaCl 粉末 XRD 模型', detail: 'Cu Kα λ=1.5406 Å，参考 a=5.640 Å；给出一级允许衍射，未零点校准偏移 +0.20°。' },
    { name: '密度与晶胞模型', detail: 'ρ=2.165 g/cm³，M=58.44 g/mol，提供顶点、面心、棱心和体心共享计数。' },
  ],
  safety: ['真实质谱与 PES 涉及高电压和真空系统，只能由受训人员按规程操作。', '真实 XRD 有电离辐射风险，不得绕过联锁或打开防护罩；本页仅为安全虚拟数据。', '钠单质活泼，真实取样需隔绝水并按实验室规程处理；本 PES 使用教学模型。', '校准与原始扫描记录应同时保留，不得为得到参考值而删除偏移数据。'],
  initial: {
    msCalibrated: false,
    msSampleLoaded: false,
    msInjected: false,
    msScanned: false,
    msPeaksRead: false,
    msOffsetApplied: 0,
    msPeaks: [],
    pesCalibrated: false,
    pesSampleLoaded: false,
    pesLoaded: false,
    pesScanned: false,
    pesPeaksRead: false,
    pesOffsetApplied: 0,
    pesPeaks: [],
    xrdCalibrated: false,
    xrdSampleLoaded: false, xrdPressed: false,
    xrdLoaded: false,
    xrdScanned: false,
    xrdPeaksRead: false,
    xrdOffsetApplied: 0,
    xrdPeaks: [],
    densityMeasured: null,
    densitySampleLoaded: false, densityEmptyMass: null, densityLoadedMass: null, densityVolumeMl: null,
    molarMass: 58.44,
    cellCounted: false,
    chloridePerCell: null,
    sodiumPerCell: null,
  },
  stages: microStages,
  report: microReport,
  operate: microOperate,
  instrument: microInstrument,
  scores: {
    operation: (values) => score(
      (values.msCalibrated ? 15 : 0) + (values.pesCalibrated ? 15 : 0) + (values.xrdCalibrated ? 15 : 0)
      + (values.msInjected ? 5 : 0) + (values.pesLoaded ? 5 : 0) + (values.xrdLoaded ? 5 : 0)
      + (values.msScanned ? 5 : 0) + (values.pesScanned ? 5 : 0) + (values.xrdScanned ? 5 : 0)
      + (values.msPeaksRead ? 5 : 0) + (values.pesPeaksRead ? 5 : 0) + (values.xrdPeaksRead ? 5 : 0)
      + (Number.isFinite(values.densityMeasured) ? 5 : 0) + (values.cellCounted ? 5 : 0),
    ),
    data: (values) => score(
      (values.msScanned && values.msPeaksRead ? 10 : 0) + (values.msScanned && values.msOffsetApplied === 0 ? 10 : 0)
      + (values.pesScanned && values.pesPeaksRead ? 10 : 0) + (values.pesScanned && values.pesOffsetApplied === 0 ? 10 : 0)
      + (values.xrdScanned && values.xrdPeaksRead ? 10 : 0) + (values.xrdScanned && values.xrdOffsetApplied === 0 ? 10 : 0)
      + (Number.isFinite(values.densityMeasured) ? 20 : 0)
      + (values.cellCounted && values.chloridePerCell === 4 && values.sodiumPerCell === 4 ? 20 : 0),
    ),
  },
};
