import { applyTitrationOperation, createTitrationState, titrationComplete } from '../core/titrationWorkbench.js';
import {
  I2_MOLARITY, VC_MOLAR_MASS, createVcTitration, vcAddI2, vcAddStarch, vcAppearance, vcEquivalenceMl,
  vcMassMg, vcOvershootMl, vcRecord, vcTrueMassMg,
} from '../core/vcTitration.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const num = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const fmt = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const number = (id, key, label, min, max, step, unit) => ({ id, type: 'number', key, label, min, max, step, unit });
const select = (id, key, label, options) => ({ id, type: 'select', key, label, options });
const finiteSeries = (series) => series.map((line) => ({
  ...line,
  points: line.points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y)).slice(0, 81),
}));

const PKA_ACETIC = 4.76;
const KA_ACETIC = 10 ** -PKA_ACETIC;
const ACTUAL_ACID_CONCENTRATION = 0.0800;
const NOMINAL_NAOH_CONCENTRATION = 0.1000;
const ACID_ALIQUOT_ML = 25.00;
const R_NERNST = 0.05916;

// 阶段 3：市售白醋总酸度测定（以乙酸计）
const ACETIC_MOLAR_MASS = 60.05;
const SAMPLE_STOCK_ML = 10.00;
const SAMPLE_FLASK_ML = 100.00;
const SAMPLE_ALIQUOT_ML = 25.00;
const SAMPLE_TRUE_MOLARITY = 0.8332;
const SAMPLE_FLASK_LOOK_DOWN_ML = 97.50;
const SAMPLE_DEEP_ENDPOINT_ML = 0.42;
const SAMPLE_LABEL_LIMIT = 3.50;
// 阶段 4：维生素 C 碘量滴定
const VC_TABLET_MMOL = 0.568;
const VC_DROP_ML = 0.05;

const roundTo = (value, digits = 2) => Number.isFinite(value) ? Number(value.toFixed(digits)) : value;
const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};

function weakAcidPH(concentration) {
  if (concentration <= 0) return 7;
  const hydrogen = (-KA_ACETIC + Math.sqrt(KA_ACETIC ** 2 + 4 * KA_ACETIC * concentration)) / 2;
  return -Math.log10(Math.max(hydrogen, 1e-14));
}

function titrationPH(baseMl, acidConcentration = ACTUAL_ACID_CONCENTRATION, baseConcentration = NOMINAL_NAOH_CONCENTRATION, acidMl = ACID_ALIQUOT_ML) {
  const acid = acidConcentration * acidMl;
  const base = Math.max(0, baseConcentration * baseMl);
  if (base <= 1e-10) return weakAcidPH(acidConcentration);
  if (base < acid * 0.9999) {
    return PKA_ACETIC + Math.log10(base / Math.max(acid - base, 1e-12));
  }
  if (Math.abs(base - acid) <= acid * 0.0001) {
    const acetate = acid / (acidMl + baseMl);
    const hydroxide = Math.sqrt((1e-14 / KA_ACETIC) * acetate);
    return 14 + Math.log10(Math.max(hydroxide, 1e-14));
  }
  const hydroxide = (base - acid) / (acidMl + baseMl);
  return 14 + Math.log10(Math.max(hydroxide, 1e-14));
}

function effectiveBaseConcentration(values) {
  if (values.eqBuretRinse === 'naoh') return NOMINAL_NAOH_CONCENTRATION;
  if (values.eqBuretRinse === 'water') return NOMINAL_NAOH_CONCENTRATION * 0.96;
  return NOMINAL_NAOH_CONCENTRATION * 0.94;
}

function deliveredTitrant(values) {
  if (!values.eqTitrationEnded) return null;
  return num(values.eqDisplayedDeliveryMl, null);
}

function experimentalAcidConcentration(values) {
  const delivered = deliveredTitrant(values);
  if (!Number.isFinite(delivered)) return null;
  return NOMINAL_NAOH_CONCENTRATION * delivered / Math.max(0.01, num(values.eqAcidAliquotMl, ACID_ALIQUOT_ML));
}

function bufferComposition(values) {
  const acidMmoles = ACTUAL_ACID_CONCENTRATION * num(values.eqBufferAcidMl, 25);
  const baseMmoles = effectiveBaseConcentration(values) * num(values.eqBufferBaseMl, 10);
  const remainingAcid = acidMmoles - baseMmoles;
  let ratio = null;
  let theoreticalPH;
  if (baseMmoles > 1e-9 && remainingAcid > 1e-9) {
    ratio = baseMmoles / remainingAcid;
    theoreticalPH = PKA_ACETIC + Math.log10(ratio);
  } else if (remainingAcid <= 1e-9 && baseMmoles > acidMmoles) {
    const finalVolume = values.eqBufferDiluted ? 100 : num(values.eqBufferAcidMl, 25) + num(values.eqBufferBaseMl, 10);
    theoreticalPH = 14 + Math.log10(Math.max((baseMmoles - acidMmoles) / Math.max(finalVolume, 1), 1e-14));
  } else {
    theoreticalPH = weakAcidPH(ACTUAL_ACID_CONCENTRATION);
  }
  return {
    acidMmoles,
    baseMmoles,
    remainingAcid,
    ratio,
    theoreticalPH: clamp(theoreticalPH, 0, 14),
    targetBaseMl: acidMmoles / 2 / effectiveBaseConcentration(values),
  };
}

function bufferReadingAt(values) {
  const composition = bufferComposition(values);
  let reading = composition.theoreticalPH;
  if (!values.eqBufferDiluted) reading += 0.16;
  if (!values.eqPhCalibrated) reading += 0.06;
  return clamp(reading, 0, 14);
}

function sampleFlaskVolume(values) {
  return values.eqSampleFlaskView === 'level' ? SAMPLE_FLASK_ML : SAMPLE_FLASK_LOOK_DOWN_ML;
}

function sampleDilutedMolarity(values) {
  return SAMPLE_TRUE_MOLARITY * SAMPLE_STOCK_ML / sampleFlaskVolume(values);
}

function sampleEndpointMl(values) {
  const equivalence = sampleDilutedMolarity(values) * SAMPLE_ALIQUOT_ML / NOMINAL_NAOH_CONCENTRATION;
  return roundTo(equivalence + (values.eqSampleEndpointStyle === 'faint' ? 0 : SAMPLE_DEEP_ENDPOINT_ML), 2);
}

/** 学生的计算一律按“定容到 100.00 mL、移取 25.00 mL、原醋 10.00 mL”这条账面关系走，误差因此原样进入结果。 */
function sampleAcidMolarity(values) {
  const endpoint = num(values.eqSampleEndpointMl, null);
  if (!Number.isFinite(endpoint)) return null;
  return NOMINAL_NAOH_CONCENTRATION * endpoint * (SAMPLE_FLASK_ML / SAMPLE_ALIQUOT_ML) / SAMPLE_STOCK_ML;
}

function sampleAcidityPer100ml(values) {
  const molarity = sampleAcidMolarity(values);
  return Number.isFinite(molarity) ? roundTo(molarity * ACETIC_MOLAR_MASS / 10, 2) : null;
}

function sampleLabelVerdict(values) {
  const acidity = sampleAcidityPer100ml(values);
  if (!Number.isFinite(acidity)) return 'unknown';
  return acidity >= SAMPLE_LABEL_LIMIT ? 'compliant' : 'below';
}

function vcOf(values) {
  return values.vc && typeof values.vc === 'object' && Number.isFinite(values.vc.addedMl)
    ? values.vc : createVcTitration(VC_TABLET_MMOL);
}

function vcOvershoot(values) {
  return vcOvershootMl(vcOf(values));
}

function vcMassMgOf(values) {
  return vcMassMg(vcOf(values));
}

function sampleEndpointLate(values) {
  if (!Number.isFinite(values.eqSampleEndpointMl)) return values.eqSampleEndpointStyle !== 'faint';
  const equivalence = sampleDilutedMolarity(values) * SAMPLE_ALIQUOT_ML / NOMINAL_NAOH_CONCENTRATION;
  return values.eqSampleEndpointMl > equivalence + 0.10;
}

function equilibriumPrimaryError(values) {
  if (values.eqBuretRinse !== 'naoh') return 'rinse';
  if (!values.eqBubbleRemoved && values.eqBubbleErrorApplied) return 'bubble';
  if (values.eqIndicator === 'methyl-orange') return 'indicator';
  if (values.eqTitrationMode === 'rapid') return 'overshoot';
  if (!values.eqBufferDiluted) return 'volume';
  if (!values.eqPhCalibrated) return 'calibration';
  if (values.eqSampleFlaskView !== 'level') return 'flask-view';
  if (sampleEndpointLate(values)) return 'sample-endpoint';
  if (!vcOf(values).starch) return 'starch';
  if (vcOvershoot(values) > VC_DROP_ML) return 'iodine-overshoot';
  return 'none';
}

function equilibriumInstrument(values, state) {
  const stage = state?.activeStage ?? 0;
  const baseConcentration = effectiveBaseConcentration(values);
  if (stage === 0) {
    const delivered = deliveredTitrant(values);
    const experimental = experimentalAcidConcentration(values);
    const points = Array.from({ length: 41 }, (_, index) => {
      const x = index * 0.75;
      return { x, y: titrationPH(x, ACTUAL_ACID_CONCENTRATION, baseConcentration) };
    });
    return {
      title: '滴定管与未知醋酸分析',
      status: values.eqFinalRead ? '终点体积已记录' : values.eqBuretFilled ? '等待终点读数' : '滴定管尚未装液',
      visual: 'equilibrium',
      metrics: [
        { label: 'NaOH 实际浓度', value: `${fmt(baseConcentration, 4)} mol/L`, tone: values.eqBuretRinse === 'naoh' ? 'mint' : 'coral' },
        { label: '初始 / 终点读数', value: `${fmt(values.eqInitialBuretReading, 2)} / ${fmt(values.eqFinalBuretReading, 2)} mL` },
        { label: '表观耗碱体积', value: `${fmt(delivered, 2)} mL`, tone: values.eqBubbleErrorApplied ? 'coral' : 'mint' },
        { label: '由记录计算 c(HAc)', value: `${fmt(experimental, 4)} mol/L` },
      ],
      table: {
        headers: ['项目', '操作状态', '数据影响'],
        rows: [
          ['滴定管润洗', values.eqBuretRinse === 'naoh' ? 'NaOH 润洗' : values.eqBuretRinse === 'water' ? '只用水润洗' : '未润洗', values.eqBuretRinse === 'naoh' ? '无额外稀释' : '滴定剂被残留水稀释'],
          ['尖端气泡', values.eqBubbleRemoved ? '已排除' : '未排除', values.eqBubbleErrorApplied ? '气泡消失，表观体积增加 0.35 mL' : '尚未进入本次读数'],
          ['指示剂与滴定方式', values.eqIndicatorAdded ? `${values.eqIndicator === 'phenolphthalein' ? '酚酞' : '甲基橙'} / ${values.eqTitrationMode === 'dropwise' ? '逐滴' : '快速'}` : '未加指示剂', values.eqIndicator === 'methyl-orange' ? '可能提前判定终点' : '记录实际终点操作'],
        ],
      },
      curve: {
        title: '本次滴定条件下的模拟 pH 曲线', xLabel: '实际加入 NaOH / mL', yLabel: 'pH',
        series: finiteSeries([{ name: '醋酸滴定曲线', color: '#5b8def', points }]),
        markers: Number.isFinite(delivered) ? [{ x: delivered, y: titrationPH(delivered, ACTUAL_ACID_CONCENTRATION, baseConcentration), label: '记录终点' }] : [],
      },
      note: '曲线使用当前润洗状态造成的实际滴定剂浓度；报告中的未知酸浓度由学生读数计算，不用真值替换。',
    };
  }
  if (stage === 1) {
    const composition = bufferComposition(values);
    const points = Array.from({ length: 41 }, (_, index) => {
      const baseMl = index * 0.5;
      const acid = ACTUAL_ACID_CONCENTRATION * num(values.eqBufferAcidMl, 25);
      const base = baseConcentration * baseMl;
      const pH = base <= 0
        ? weakAcidPH(ACTUAL_ACID_CONCENTRATION)
        : base < acid
          ? PKA_ACETIC + Math.log10(base / Math.max(acid - base, 1e-12))
          : 14 + Math.log10(Math.max((base - acid) / Math.max(num(values.eqBufferAcidMl, 25) + baseMl, 1), 1e-14));
      return { x: baseMl, y: clamp(pH, 0, 14) };
    });
    return {
      title: '醋酸—醋酸钠缓冲液配制',
      status: values.eqBufferMeasured ? 'pH 已测量' : '尚未测量当前混合液',
      visual: 'equilibrium',
      metrics: [
        { label: 'n(Ac⁻) / n(HAc)', value: Number.isFinite(composition.ratio) ? fmt(composition.ratio, 3) : '超出缓冲比范围', tone: Math.abs((composition.ratio ?? 0) - 1) < 0.03 ? 'mint' : 'coral' },
        { label: '理论 pH', value: fmt(composition.theoreticalPH, 2) },
        { label: 'pH 计实测值', value: fmt(values.eqMeasuredBufferPh, 2), tone: Math.abs(num(values.eqMeasuredBufferPh, 99) - PKA_ACETIC) <= 0.05 ? 'mint' : 'coral' },
        { label: '半中和参考碱量', value: `${fmt(composition.targetBaseMl, 2)} mL` },
      ],
      table: {
        headers: ['配制变量', '当前值', '说明'],
        rows: [
          ['未知酸体积', `${fmt(num(values.eqBufferAcidMl, 25), 2)} mL`, `${fmt(composition.acidMmoles, 3)} mmol HAc`],
          ['NaOH 体积', `${fmt(num(values.eqBufferBaseMl, 10), 2)} mL`, `${fmt(composition.baseMmoles, 3)} mmol OH⁻`],
          ['定容与校准', `${values.eqBufferDiluted ? '已定容混匀' : '未定容混匀'} / ${values.eqPhCalibrated ? '已校准' : '未校准'}`, values.eqBufferDiluted ? '总体积 100.0 mL' : '局部浓度与混合状态造成读数偏差'],
        ],
      },
      curve: {
        title: 'NaOH 加入量对缓冲比和 pH 的影响', xLabel: 'NaOH / mL', yLabel: '理论 pH',
        series: finiteSeries([{ name: '当前酸用量', color: '#48a999', points }]),
        markers: [{ x: num(values.eqBufferBaseMl, 10), y: composition.theoreticalPH, label: '当前配比' }],
      },
      note: '本阶段沿用前一滴定管的 NaOH 实际浓度；未定容混匀时读数包含局部加碱与混合不均偏差，校准缺失另计。',
    };
  }
  if (stage === 2) {
    const diluted = sampleDilutedMolarity(values);
    const endpoint = num(values.eqSampleEndpointMl, null);
    const acidity = sampleAcidityPer100ml(values);
    const flaskVolume = sampleFlaskVolume(values);
    const points = Array.from({ length: 41 }, (_, index) => {
      const x = index * 0.75;
      return { x, y: titrationPH(x, diluted, NOMINAL_NAOH_CONCENTRATION, SAMPLE_ALIQUOT_ML) };
    });
    return {
      title: '市售白醋总酸度测定',
      status: values.eqSampleCalculated ? '总酸度已按记录体积算出' : Number.isFinite(endpoint) ? '终点体积已记录，待计算' : values.eqSampleDiluted ? '稀释液已定容，等待滴定' : '尚未完成稀释定容',
      visual: 'equilibrium',
      metrics: [
        { label: '稀释液 c(HAc)', value: `${fmt(diluted, 4)} mol/L`, tone: values.eqSampleFlaskView === 'level' ? 'mint' : 'coral' },
        { label: '容量瓶实际体积', value: `${fmt(flaskVolume, 2)} mL`, tone: values.eqSampleFlaskView === 'level' ? 'mint' : 'coral' },
        { label: '耗 NaOH 体积', value: Number.isFinite(endpoint) ? `${fmt(endpoint, 2)} mL` : '尚未记录', tone: values.eqSampleEndpointStyle === 'faint' ? 'mint' : 'coral' },
        { label: '总酸度（以乙酸计）', value: Number.isFinite(acidity) ? `${fmt(acidity, 2)} g/100mL` : '待计算', tone: Number.isFinite(acidity) && acidity >= SAMPLE_LABEL_LIMIT ? 'mint' : 'coral' },
      ],
      table: {
        headers: ['步骤', '当前操作', '对总酸度的影响'],
        rows: [
          ['稀释', `10.00 mL 原醋 → ${values.eqSampleDiluted ? '已定容混匀' : '未定容'}`, `账面稀释倍数 ${fmt(SAMPLE_FLASK_ML / SAMPLE_STOCK_ML, 1)} 倍，实际 ${fmt(flaskVolume / SAMPLE_STOCK_ML, 2)} 倍`],
          ['定容视线', values.eqSampleFlaskView === 'level' ? '视线与刻度线相平' : '俯视刻度线', values.eqSampleFlaskView === 'level' ? '加水到刻度线，稀释液浓度可靠' : '加水不足，稀释液偏浓，总酸度偏高'],
          ['终点判断', values.eqSampleEndpointStyle === 'faint' ? '微红 30 s 不褪即停' : '红色很深才停', values.eqSampleEndpointStyle === 'faint' ? '过量可忽略' : `多耗约 ${fmt(SAMPLE_DEEP_ENDPOINT_ML, 2)} mL NaOH，总酸度偏高`],
        ],
      },
      curve: {
        title: '当前稀释液的 NaOH 滴定曲线', xLabel: '加入 NaOH / mL', yLabel: 'pH',
        series: finiteSeries([{ name: '稀释白醋', color: '#5b8def', points }]),
        markers: Number.isFinite(endpoint) ? [{ x: endpoint, y: titrationPH(endpoint, diluted, NOMINAL_NAOH_CONCENTRATION, SAMPLE_ALIQUOT_ML), label: '记录终点' }] : [],
      },
      note: '总酸度一律按账面稀释倍数（100.00 mL / 10.00 mL）和移取体积（25.00 mL）换算；定容与终点判断造成的偏差会原样留在结果里。',
    };
  }
  const vc = vcOf(values);
  const equivalence = vcEquivalenceMl(vc);
  const overshoot = vcOvershootMl(vc);
  const vcMass = vcMassMg(vc);
  const remainingPercent = (ml) => clamp((vc.vcMmol - I2_MOLARITY * ml) / Math.max(vc.vcMmol, 1e-9) * 100, 0, 100);
  const points = Array.from({ length: 41 }, (_, index) => {
    const ml = index * 0.35;
    return { x: ml, y: remainingPercent(ml) };
  });
  return {
    title: '维生素 C 碘量滴定',
    status: vc.recorded ? `终点已记录：${fmt(vc.recordMl, 2)} mL` : vc.addedMl > 0 ? `已加 ${fmt(vc.addedMl, 2)} mL 碘液，尚未记录终点` : '尚未加入碘标准液',
    visual: 'equilibrium',
    metrics: [
      { label: '液面颜色', value: vcAppearance(vc), tone: vc.starch ? 'mint' : 'coral' },
      { label: `已加 I₂（${fmt(I2_MOLARITY, 4)} mol/L）`, value: `${fmt(vc.addedMl, 2)} mL` },
      { label: '等当点体积', value: `${fmt(equivalence, 2)} mL（1:1 计量）` },
      { label: '过量体积 / VC 含量', value: `${fmt(overshoot, 2)} mL / ${Number.isFinite(vcMass) ? `${fmt(vcMass, 1)} mg` : '未记录'}`, tone: overshoot > VC_DROP_ML ? 'coral' : 'mint' },
    ],
    table: {
      headers: ['步骤', '当前状态', '对结果的影响'],
      rows: [
        ['淀粉指示剂', vc.starch ? '已加入' : '未加入', vc.starch ? '等当点立即出现蓝黑色，终点清晰' : '只能靠过量碘的浅黄猜终点，很容易滴过头'],
        ['碘液加入量', `${fmt(vc.addedMl, 2)} mL（大步 0.50 mL / 一滴 0.05 mL）`, `等当点 ${fmt(equivalence, 2)} mL，当前过量 ${fmt(overshoot, 2)} mL`],
        ['终点记录', vc.recorded ? `${fmt(vc.recordMl, 2)} mL` : '未记录', Number.isFinite(vcMass) ? `VC ${fmt(vcMass, 1)} mg，标示量约 ${fmt(vcTrueMassMg(vc), 1)} mg` : '记录体积后才能按 V×c×M 算含量'],
      ],
    },
    curve: {
      title: '剩余维生素 C 随碘液加入量的变化', xLabel: '加入 I₂ / mL', yLabel: '剩余 VC / %',
      series: finiteSeries([{ name: '碘量法 1:1 计量', color: '#e6a23c', points }]),
      markers: [
        { x: equivalence, y: remainingPercent(equivalence), label: '等当点' },
        ...(vc.recorded ? [{ x: vc.recordMl, y: remainingPercent(vc.recordMl), label: '记录终点' }] : []),
      ],
    },
    note: `抗坏血酸虽然叫“酸”，这里测的是它的还原性：C₆H₈O₆ + I₂ → C₆H₆O₆ + 2I⁻ + 2H⁺，与 I₂ 按 1:1 反应，M(C₆H₈O₆)=${fmt(VC_MOLAR_MASS, 2)} g/mol。`,
  };
}

export const EQUILIBRIUM_CAPSTONE = {
  id: 'equilibrium-capstone',
  module: 'acids',
  title: '从滴定到真实样品：酸碱计量的四条证据链',
  subtitle: '同一套 1:1 计量思路，走通标定、缓冲、白醋总酸度和维生素 C 碘量法',
  english: 'Integrated Acid–Base Analysis: Titration, Buffer, Vinegar Acidity and Iodometric Vitamin C',
  task: '先用 NaOH 标定未知醋酸并用它配制 pH≈4.76 缓冲液；再把同样的标定思路搬到市售白醋，测总酸度并核对标签；最后用碘量法测维生素 C 片的含量，体会“酸”和“还原性”是两种不同的被测性质。每一步的操作误差都保留在原始数据里，供报告分析。',
  estimatedMinutes: 38,
  summary: {
    question: '同样是 1:1 计量，为什么标定、缓冲、样品总酸度和碘量法要用不同的指示剂和不同的终点判据？',
    connections: [
      { title: '计量先于平衡', text: '滴定先由一元酸碱 1:1 计量确定等当点，缓冲配制再把强碱计量转化为共轭酸碱比。', lessonIds: ['titration', 'weak-acid'] },
      { title: '稀释只是把同一份溶质摊开', text: '白醋先按 c₁V₁=c₂V₂ 稀释 10 倍再滴定，稀释倍数与移取体积一起回到原液浓度，定容不准会整条链偏高。', lessonIds: ['titration', 'buffer'] },
      { title: '被测性质决定滴定类型', text: '维生素 C 名字里有“酸”，碘量法测的却是它的还原性；酸碱用酚酞看 pH 突变，氧化还原用淀粉看碘的蓝黑色。', lessonIds: ['weak-acid', 'titration'] },
    ],
    formulas: [
      { expression: 'c(HAc) = c(NaOH) × ΔV(NaOH) / V(HAc)', condition: '一元酸强碱滴定按 1:1；实验计算使用记录的表观终点体积，误差另行分析。' },
      { expression: 'pH = pKa + lg[n(Ac⁻)/n(HAc)] = 4.76 + lg ratio', condition: '25 ℃、两种缓冲组分均足量；强碱先与 HAc 完成计量转化。' },
      { expression: 'c₁V₁ = c₂V₂（稀释前后溶质物质的量不变）', condition: '10.00 mL 白醋定容到 100.00 mL，稀释 10 倍；定容视线不准时 V₂ 不是账面值，稀释倍数随之失真。' },
      { expression: '总酸度 = c(NaOH)×V(NaOH)×(100.00/25.00)/10.00×60.05/10 g/100mL', condition: '以乙酸计，M=60.05 g/mol；先算原液 mol/L，再换成每 100 mL 中的克数。' },
      { expression: 'C₆H₈O₆ + I₂ → C₆H₆O₆ + 2I⁻ + 2H⁺', condition: '弱酸性溶液中 1:1 反应；m(VC)/mg = V(I₂)/mL × 0.0500 × 176.12。' },
    ],
    checkpoints: ['初始与终点读数必须来自本次滴定操作', '缓冲比使用实际 NaOH 浓度并记录定容、校准状态', '白醋要先稀释再滴定，计算时把稀释倍数和移取体积一起乘回去', '定容俯视会使稀释液偏浓，总酸度偏高，要在报告里说清方向', '碘量法先加淀粉，接近等当点改用一滴一滴加，蓝黑出现即停', '记录体积算出的含量就是本次结果，不用标示量替换'],
  },
  materials: [
    { name: '未知醋酸与 0.1000 mol/L NaOH', detail: '未知酸实际为 0.0800 mol/L，仅用于后台反应；每次移取 25.00 mL，NaOH 的实际浓度受润洗影响。' },
    { name: '50 mL 滴定管、25.00 mL 与 10.00 mL 移液管、锥形瓶', detail: '滴定管可润洗、装液和排气泡；移液管用于量酸、量白醋和量稀释液。' },
    { name: '酚酞或甲基橙、100.0 mL 容量瓶、pH 计', detail: '缓冲液由同一未知酸和当前 NaOH 配制；白醋稀释也在同一规格容量瓶中定容，pH 计可先校准。' },
    { name: '市售白醋样品与标签', detail: '标签标示总酸（以乙酸计）≥3.50 g/100mL；取样 10.00 mL 稀释 10 倍后，再移取 25.00 mL 用 0.1000 mol/L NaOH 滴定。' },
    { name: '维生素 C 片、0.0500 mol/L I₂ 标准液与淀粉指示剂', detail: '一片标示 100 mg 抗坏血酸（约 0.568 mmol），溶解后全部待测；碘液可大步 0.50 mL 或一滴 0.05 mL 加入。' },
  ],
  safety: ['NaOH 有腐蚀性，滴定和定容时佩戴护目镜并避免溅出；白醋样品只作实验用，不得品尝。', '碘标准液会染色并刺激皮肤，溅到手上立即用大量水冲洗，含碘废液单独收集。', '容量瓶定容和移液管放液都要平视刻度线；玻璃仪器破损后不得继续使用。'],
  initial: {
    titration: createTitrationState(),
    eqBuretRinse: 'none', eqBuretFilled: false, eqBubbleRemoved: false, eqBubbleErrorApplied: false,
    eqInitialBuretReading: null, eqFinalBuretReading: null, eqDisplayedDeliveryMl: null,
    eqAcidTransferred: false, eqIndicator: 'phenolphthalein', eqIndicatorAdded: false,
    eqTitrationMode: 'dropwise', eqTitrationEnded: false,
    eqBufferAcidMl: 25, eqBufferBaseMl: 10, eqBufferAcidAdded: false, eqBufferBaseAdded: false,
    eqBufferAcidLoaded: 0, eqBufferBaseLoaded: 0,
    eqBufferDiluted: false, eqPhCalibrated: false, eqBufferMeasured: false, eqMeasuredBufferPh: null,
    eqSampleTransferred: false, eqSampleFlaskView: 'level', eqSampleDiluted: false,
    eqSampleVinegarLoaded: 0, eqSampleAliquotLoaded: 0, eqSampleNaOhLoaded: 0,
    eqSampleAliquotTaken: false, eqSampleEndpointStyle: 'faint', eqSampleTitrationEnded: false,
    eqSampleEndpointMl: null, eqSampleTotalAcidity: null, eqSampleCalculated: false,
    eqVcTablet: false, eqVcGround: false, eqVcWaterMl: 0, eqVcDissolved: false,
    eqVcTransferredMl: 0, eqVcRinsed: false, eqVcDiluted: false, eqVcMixed: false,
    eqVcPrepared: false, eqI2Loaded: 0,
    vc: createVcTitration(VC_TABLET_MMOL),
  },
  stages: [
    {
      id: 'eq-titration', title: '阶段 1｜未知醋酸的 NaOH 滴定',
      brief: '润洗、装液并处理尖端气泡，移取 25.00 mL 未知酸，加指示剂后分别读取初始与终点体积。',
      help: '正确路径是用 NaOH 润洗、排气泡、酚酞逐滴到浅粉色。故意跳过润洗或排气泡也可取得数据，后续会保留相应系统误差。',
      operations: [
        ...Object.entries({
          'wb-add': '从仪器架取下仪器',
          'wb-select': '选中实验台仪器',
          'wb-move': '移动实验台仪器',
          'wb-remove': '收回实验台仪器',
          'wb-pair': '配对倾倒来源与目标',
          'wb-pour': '按住／步进倾倒液体',
          'wb-indicator': '加入指示剂',
          'wb-adjust-mark': '移液管调液面到标线',
          'wb-transfer': '用移液管转移液体',
          'wb-rinse': '润洗仪器',
          'wb-remove-bubble': '排出滴定管尖端气泡',
          'wb-read-initial': '读取滴定管初始体积',
          'wb-dispense': '控制旋塞滴加 NaOH',
          'wb-read-final': '读取滴定管终点体积',
        }).map(([id, label]) => action(id, label)),
        action('eq-rinse-water', '只用水润洗滴定管', '残留水会稀释随后装入的 NaOH。'),
        action('eq-rinse-naoh', '用 NaOH 润洗滴定管', '以少量滴定剂润洗并弃去润洗液。'),
        action('eq-fill-buret', '装入 NaOH 滴定剂'),
        action('eq-remove-bubble', '排出滴定管尖端气泡'),
        action('eq-read-initial', '读取初始体积', '视线与液面相平，记录到 0.01 mL。'),
        action('eq-pipette-acid', '移取 25.00 mL 未知醋酸'),
        select('eq-select-indicator', 'eqIndicator', '选择指示剂', [
          { value: 'phenolphthalein', label: '酚酞（碱性区变色）' },
          { value: 'methyl-orange', label: '甲基橙（酸性区变色）' },
        ]),
        action('eq-add-indicator', '加入 2 滴所选指示剂'),
        select('eq-select-titration-mode', 'eqTitrationMode', '接近终点时操作', [
          { value: 'dropwise', label: '逐滴加入并振摇' },
          { value: 'rapid', label: '连续快速加入' },
        ]),
        action('eq-titrate-endpoint', '滴定至所选指示剂终点'),
        action('eq-read-final', '读取并记录终点体积'),
      ],
      done: (v) => titrationComplete(v.titration) || Boolean(v.eqBuretFilled && v.eqAcidTransferred && v.eqIndicatorAdded && v.eqTitrationEnded && Number.isFinite(v.eqInitialBuretReading) && Number.isFinite(v.eqFinalBuretReading)),
    },
    {
      id: 'eq-buffer', title: '阶段 2｜由该酸配制 pH≈4.76 缓冲液',
      brief: '按半中和思路选择未知酸与 NaOH 体积，混合、定容并校准 pH 计测量。',
      help: '目标 n(Ac⁻)/n(HAc)=1，即 NaOH 只中和一半醋酸。润洗误差会沿用；未定容混匀与未校准都会影响实测值。',
      operations: [
        number('eq-buffer-acid-volume', 'eqBufferAcidMl', '未知酸体积', 10, 40, 1, 'mL'),
        action('eq-buffer-measure-acid', '从独立酸瓶向量筒量取未知酸'),
        action('eq-buffer-add-acid', '把量取的未知酸倒入空烧杯'),
        number('eq-buffer-base-volume', 'eqBufferBaseMl', 'NaOH 体积', 0, 30, 0.5, 'mL'),
        action('eq-buffer-measure-base', '从独立 NaOH 瓶向滴定管装液'),
        action('eq-buffer-add-base', '把滴定管中的 NaOH 放入酸液并初步混合'),
        action('eq-buffer-dilute', '在容量瓶中定容至 100.0 mL 并混匀'),
        action('eq-calibrate-ph', '用标准缓冲液校准 pH 计'),
        action('eq-measure-buffer', '测量并记录缓冲液 pH'),
      ],
      done: (v) => Boolean(v.eqBufferAcidAdded && v.eqBufferBaseAdded && v.eqBufferMeasured && Number.isFinite(v.eqMeasuredBufferPh)),
    },
    {
      id: 'eq-sample', title: '阶段 3｜市售白醋总酸度测定',
      brief: '取 10.00 mL 白醋定容到 100.00 mL，再移取 25.00 mL 稀释液用 0.1000 mol/L NaOH 滴定，最后算出以乙酸计的总酸度并核对标签。',
      help: '这条链的关键是稀释倍数：c₁V₁=c₂V₂，10.00 mL→100.00 mL 就是 10 倍。定容要平视刻度线，俯视会让加水不足、稀释液偏浓；终点是微红保持 30 s 不褪，红色很深说明已经多耗了碱。两种偏差都会让总酸度偏高。',
      operations: [
        action('eq-sample-measure-vinegar', '从原醋瓶向空移液管吸取 10.00 mL'),
        action('eq-sample-pipette-vinegar', '把移液管中的 10.00 mL 原醋放入空容量瓶'),
        select('eq-sample-select-flask-view', 'eqSampleFlaskView', '定容时的视线', [
          { value: 'level', label: '视线与刻度线相平（规范）' },
          { value: 'look-down', label: '俯视刻度线（加水不足）' },
        ]),
        action('eq-sample-dilute', '加水定容至刻度线并摇匀'),
        action('eq-sample-fill-aliquot-pipette', '从容量瓶向另一支空移液管吸取 25.00 mL'),
        action('eq-sample-aliquot', '把 25.00 mL 稀释液放入空锥形瓶，加 2 滴酚酞'),
        action('eq-sample-fill-buret', '从独立 NaOH 瓶向空滴定管装入 50 mL'),
        select('eq-sample-select-endpoint', 'eqSampleEndpointStyle', '终点判断', [
          { value: 'faint', label: '微红保持 30 s 不褪即停（规范）' },
          { value: 'deep', label: '等到红色很深才停' },
        ]),
        action('eq-sample-titrate', '用 0.1000 mol/L NaOH 滴定并记录终点体积'),
        action('eq-sample-calculate', '按记录体积计算总酸度（以乙酸计）'),
      ],
      done: (v) => Boolean(v.eqSampleTransferred && v.eqSampleDiluted && v.eqSampleAliquotTaken
        && v.eqSampleTitrationEnded && Number.isFinite(v.eqSampleEndpointMl)
        && v.eqSampleCalculated && Number.isFinite(v.eqSampleTotalAcidity)),
    },
    {
      id: 'eq-vc', title: '阶段 4｜维生素 C 片的碘量法测定',
      brief: '取一片标示 100 mg 的维生素 C，研碎、溶解、转移、洗涤并定容，再把溶液装入锥形瓶；空滴定管另装 I₂，加淀粉后滴定。',
      help: '这里测的是抗坏血酸的还原性，不是它的酸性：C₆H₈O₆ + I₂ → C₆H₆O₆ + 2I⁻ + 2H⁺，与碘 1:1 反应。研钵和容量瓶要从空器材开始，洗涤液也要并入。先用 0.50 mL 大步接近等当点（约 11.36 mL），再改成 0.05 mL 一滴一滴加，蓝黑色一出现就停手记录。不加淀粉只能凭过量碘的浅黄猜终点，很容易滴过头，含量就会偏大。',
      operations: [
        action('eq-vc-add-tablet', '用药匙把一片 VC 放入空研钵'),
        action('eq-vc-grind', '用研杵把 VC 片研碎'),
        action('eq-vc-add-water', '向量筒量取并加入约 60 mL 蒸馏水'),
        action('eq-vc-dissolve', '用玻璃棒搅拌溶解'),
        action('eq-vc-transfer', '把研钵中的溶液全部转入空 100 mL 容量瓶'),
        action('eq-vc-rinse', '用 20 mL 水洗涤研钵'),
        action('eq-vc-wash', '把洗涤液也全部转入容量瓶'),
        action('eq-vc-fill', '加水定容至 100 mL'),
        action('eq-vc-mix', '塞住容量瓶并颠倒摇匀'),
        action('eq-vc-to-conical', '把定容液全部转入空锥形瓶'),
        action('eq-vc-fill-buret', '从独立 I₂ 瓶向空滴定管装入 50 mL'),
        action('eq-vc-add-starch', '加入淀粉指示剂'),
        action('eq-vc-add-i2-coarse', '滴加 I₂ 标准液 0.50 mL（大步）', '接近等当点前用大步加液。'),
        action('eq-vc-add-i2-drop', '滴加 I₂ 标准液 0.05 mL（一滴）', '接近等当点后改成一滴一滴加。'),
        action('eq-vc-record', '记录终点体积'),
      ],
      done: (v) => Boolean(vcOf(v).recorded && Number.isFinite(vcOf(v).recordMl)),
    },
  ],
  report: [
    {
      id: 'eq-report-acid', label: '由滴定记录计算未知醋酸浓度', type: 'number', unit: 'mol/L', min: 0, max: 0.3, step: 0.0001,
      expected: (v) => experimentalAcidConcentration(v) ?? 0, tolerance: 0.00015, category: 'calculation',
      explanation: '按 c=0.1000×表观耗碱体积/25.00 计算。该结果可能包含润洗、气泡和终点误差，不以后台真值替代。',
    },
    {
      id: 'eq-report-equivalence', label: '本次表观等当/终点耗碱体积', type: 'number', unit: 'mL', min: 0, max: 50, step: 0.01,
      expected: (v) => deliveredTitrant(v) ?? 0, tolerance: 0.011, category: 'calculation',
      explanation: '终点体积减初始体积即记录值。若气泡在滴定中消失，其中还包含未进入锥形瓶的表观体积。',
    },
    {
      id: 'eq-report-buffer-ratio', label: '缓冲液 n(Ac⁻)/n(HAc)（缓冲耗尽时填 999）', type: 'number', unit: '', min: 0, max: 999, step: 0.001,
      expected: (v) => bufferComposition(v).ratio ?? 999, tolerance: (v) => Math.max(0.01, (bufferComposition(v).ratio ?? 999) * 0.01), category: 'calculation',
      explanation: (v) => `加入 OH⁻ 为 ${fmt(bufferComposition(v).baseMmoles, 3)} mmol，先中和等量 HAc，再以剩余 HAc 为分母求比；耗尽时无有限缓冲比。`,
    },
    {
      id: 'eq-report-buffer-ph', label: '当前操作下的缓冲液实测 pH', type: 'number', unit: '', min: 0, max: 14, step: 0.01,
      expected: (v) => v.eqMeasuredBufferPh ?? 0, tolerance: 0.011, category: 'calculation',
      explanation: '实测值来自当前配比、前序 NaOH 浓度以及定容和 pH 计校准状态，并非固定填入 4.76。',
    },
    {
      id: 'eq-report-sample-acidity', label: '白醋总酸度（以乙酸计）', type: 'number', unit: 'g/100mL', min: 0, max: 20, step: 0.01,
      expected: (v) => sampleAcidityPer100ml(v) ?? 0,
      tolerance: (v) => Math.max(0.02, (sampleAcidityPer100ml(v) ?? 0) * 0.02), category: 'calculation',
      explanation: (v) => `本次耗 NaOH ${fmt(num(v.eqSampleEndpointMl, null), 2)} mL：先算 25.00 mL 稀释液里的酸，乘 (100.00/25.00) 回到容量瓶，再除以 10.00 mL 得原醋 ${fmt(sampleAcidMolarity(v), 4)} mol/L，乘 M=60.05 换成每 100 mL 的克数。`,
    },
    {
      id: 'eq-report-sample-label', label: '按国标（酿造白醋总酸 ≥3.50 g/100mL）判断标签是否合格', type: 'select',
      options: [
        { value: 'compliant', label: '合格：实测总酸不低于 3.50 g/100mL' },
        { value: 'below', label: '不合格：实测总酸低于 3.50 g/100mL' },
        { value: 'unknown', label: '还没有可用的实测总酸度' },
      ],
      expected: sampleLabelVerdict, category: 'interpretation',
      explanation: '结论只能用本次算出的总酸度对比国标下限 3.50 g/100mL；若定容俯视或滴过头使结果偏高，要在误差分析里说明方向，不能把偏高的数字直接当成真实含量。',
    },
    {
      id: 'eq-report-vc-mass', label: '按记录体积算出的维生素 C 含量', type: 'number', unit: 'mg', min: 0, max: 300, step: 0.1,
      expected: (v) => vcMassMgOf(v) ?? 0,
      tolerance: (v) => Math.max(0.5, (vcMassMgOf(v) ?? 0) * 0.02), category: 'calculation',
      explanation: (v) => `m = V(I₂)×c×M = ${fmt(num(vcOf(v).recordMl, null), 2)} mL × ${fmt(I2_MOLARITY, 4)} mol/L × ${fmt(VC_MOLAR_MASS, 2)} g/mol。等当点体积约 ${fmt(vcEquivalenceMl(vcOf(v)), 2)} mL，标示量约 ${fmt(vcTrueMassMg(vcOf(v)), 1)} mg；这里填的是你记录体积算出的值。`,
    },
    {
      id: 'eq-report-vc-overshoot', label: '碘液滴过头（超过等当点）对测得含量的影响', type: 'select',
      options: [
        { value: 'high', label: '偏大：多耗的碘按 1:1 被算成 VC' },
        { value: 'low', label: '偏小：过量碘会让结果变小' },
        { value: 'unchanged', label: '不变：过量碘不进入计算' },
      ],
      expected: 'high', category: 'interpretation',
      explanation: '计算只用记录的碘液体积，体积偏大就等于把多余的碘也算成 VC，所以含量偏大；没加淀粉时终点只能靠浅黄猜，这种偏差最常见。',
    },
    {
      id: 'eq-report-error', label: '当前记录中最优先需要说明的误差问题', type: 'select',
      options: [
        { value: 'rinse', label: '未用 NaOH 最终润洗，滴定剂实际浓度偏低' },
        { value: 'bubble', label: '气泡消失，表观耗碱体积大于实际加入体积' },
        { value: 'indicator', label: '甲基橙使弱酸—强碱滴定过早到终点' },
        { value: 'overshoot', label: '快速滴定造成过量与终点偏晚' },
        { value: 'volume', label: '未定容混匀使 pH 读数出现偏差' },
        { value: 'calibration', label: 'pH 计未校准，存在零点偏差' },
        { value: 'flask-view', label: '容量瓶俯视定容，加水不足使稀释液偏浓、总酸度偏高' },
        { value: 'sample-endpoint', label: '白醋滴定终点偏晚，多耗 NaOH 使总酸度偏高' },
        { value: 'starch', label: '碘量法没加淀粉，只能凭过量碘的浅黄猜终点' },
        { value: 'iodine-overshoot', label: '碘液滴过头超过一滴，VC 含量偏大' },
        { value: 'none', label: '关键步骤规范，主要仅剩微小终点与仪器误差' },
      ],
      expected: equilibriumPrimaryError, category: 'interpretation',
      explanation: '误差分析必须对应当前操作。优先级依次检查滴定剂、气泡、终点、缓冲配制、白醋的定容与终点判断，最后是碘量法的淀粉和过量体积，不能统一写“仪器误差”。',
    },
  ],
  operate(values, stageId, operation, payload) {
    if (operation.id.startsWith('wb-')) return applyTitrationOperation(values, operation.id, payload);
    const v = { ...values };
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'eq-rinse-water':
        v.eqBuretRinse = 'water'; v.eqBuretFilled = false; v.eqFinalBuretReading = null; v.eqDisplayedDeliveryMl = null; v.eqTitrationEnded = false;
        message = '已用水润洗，但内壁残留水会使后续 NaOH 实际浓度降为约 0.0960 mol/L。'; break;
      case 'eq-rinse-naoh':
        v.eqBuretRinse = 'naoh'; v.eqBuretFilled = false; v.eqFinalBuretReading = null; v.eqDisplayedDeliveryMl = null; v.eqTitrationEnded = false;
        message = '已用 NaOH 最终润洗，后续装液可保持 0.1000 mol/L。'; break;
      case 'eq-fill-buret':
        v.eqBuretFilled = true; v.eqInitialBuretReading = null; v.eqFinalBuretReading = null; v.eqDisplayedDeliveryMl = null; v.eqTitrationEnded = false;
        message = v.eqBuretRinse === 'naoh' ? '滴定剂已装入，浓度保持 0.1000 mol/L。' : '滴定剂已装入并被残留水稀释；请继续记录本次实际数据。'; break;
      case 'eq-remove-bubble':
        v.eqBubbleRemoved = true; message = '尖端气泡已排出，本次滴定不再产生气泡体积误差。'; break;
      case 'eq-read-initial':
        if (v.eqBuretFilled) { v.eqInitialBuretReading = 0; message = '初始读数记录为 0.00 mL。'; }
        else message = '滴定管尚未装液，无法取得初始读数。';
        break;
      case 'eq-pipette-acid':
        v.eqAcidTransferred = true; message = '已用移液管转移 25.00 mL 未知醋酸。'; break;
      case 'eq-add-indicator':
        v.eqIndicatorAdded = true; message = v.eqIndicator === 'phenolphthalein' ? '已加入酚酞，终点判据为浅粉色保持约 30 s。' : '已加入甲基橙；它可能在真正等当点前变色。'; break;
      case 'eq-titrate-endpoint': {
        if (!v.eqBuretFilled || !v.eqAcidTransferred || !v.eqIndicatorAdded || !Number.isFinite(v.eqInitialBuretReading)) {
          message = '装液、移液、加指示剂或初始读数尚不完整，本次没有形成有效滴定终点。'; break;
        }
        const base = effectiveBaseConcentration(v);
        const equivalence = ACTUAL_ACID_CONCENTRATION * ACID_ALIQUOT_ML / base;
        let actualDelivery = equivalence + (v.eqTitrationMode === 'rapid' ? 0.75 : 0.08);
        if (v.eqIndicator === 'methyl-orange') actualDelivery = equivalence * (v.eqTitrationMode === 'rapid' ? 0.55 : 0.45);
        v.eqBubbleErrorApplied = !v.eqBubbleRemoved;
        const displayed = actualDelivery + (v.eqBubbleErrorApplied ? 0.35 : 0);
        v.eqDisplayedDeliveryMl = displayed;
        v.eqTitrationEnded = true; v.eqFinalBuretReading = null;
        message = v.eqIndicator === 'methyl-orange'
          ? `甲基橙已变色，但实际只加入约 ${fmt(actualDelivery, 2)} mL，明显早于等当点；请读取终点。`
          : v.eqTitrationMode === 'rapid'
            ? `颜色已持续加深，实际加入约 ${fmt(actualDelivery, 2)} mL，存在过量；请读取终点。`
            : `达到浅粉色终点，实际加入约 ${fmt(actualDelivery, 2)} mL；请读取终点。`;
        break;
      }
      case 'eq-read-final':
        if (v.eqTitrationEnded && Number.isFinite(v.eqDisplayedDeliveryMl)) {
          v.eqFinalBuretReading = num(v.eqInitialBuretReading) + v.eqDisplayedDeliveryMl;
          message = `终点读数 ${fmt(v.eqFinalBuretReading, 2)} mL，表观耗碱 ${fmt(v.eqDisplayedDeliveryMl, 2)} mL。`;
        } else message = '尚未完成滴定，不能取得本次终点体积。';
        break;
      case 'eq-buffer-measure-acid': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空量筒里没有未知酸；请从独立酸瓶实际量取。'; break; }
        v.eqBufferAcidLoaded = ml; v.eqBufferAcidMl = ml; v.eqBufferAcidAdded = false;
        message = `量筒中已有 ${fmt(ml, 2)} mL 未知酸，还需倒入空烧杯。`; break;
      }
      case 'eq-buffer-add-acid': {
        const ml = transferredMl(payload);
        if (ml <= 0 || ml > v.eqBufferAcidLoaded + 1e-9) { message = '请先把未知酸向量筒量取，再倒入烧杯。'; break; }
        v.eqBufferAcidLoaded = roundTo(Math.max(0, v.eqBufferAcidLoaded - ml), 6);
        v.eqBufferAcidMl = ml; v.eqBufferAcidAdded = true; v.eqBufferMeasured = false; v.eqMeasuredBufferPh = null;
        message = `已加入 ${fmt(ml, 2)} mL 未知酸，含 ${fmt(ACTUAL_ACID_CONCENTRATION * ml, 3)} mmol HAc。`; break;
      }
      case 'eq-buffer-measure-base': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空滴定管里没有 NaOH；请从独立试剂瓶装液。'; break; }
        v.eqBufferBaseLoaded = ml; v.eqBufferBaseMl = ml; v.eqBufferBaseAdded = false;
        message = `滴定管中已装 ${fmt(ml, 2)} mL NaOH，还需放入酸液。`; break;
      }
      case 'eq-buffer-add-base': {
        const ml = transferredMl(payload);
        if (ml <= 0 || ml > v.eqBufferBaseLoaded + 1e-9) { message = '请先给空滴定管装入 NaOH，再实际放出所需体积。'; break; }
        v.eqBufferBaseLoaded = roundTo(Math.max(0, v.eqBufferBaseLoaded - ml), 6);
        v.eqBufferBaseMl = ml; v.eqBufferBaseAdded = true; v.eqBufferMeasured = false; v.eqMeasuredBufferPh = null;
        message = `已加入 ${fmt(ml, 2)} mL 当前 NaOH；先完成中和，再形成 HAc/Ac⁻ 缓冲对。`; break;
      }
      case 'eq-buffer-dilute':
        v.eqBufferDiluted = true; v.eqBufferMeasured = false; v.eqMeasuredBufferPh = null;
        message = '已定容至 100.0 mL 并充分混匀；定容不改变两组分物质的量之比。'; break;
      case 'eq-calibrate-ph':
        v.eqPhCalibrated = true; v.eqBufferMeasured = false; v.eqMeasuredBufferPh = null;
        message = 'pH 计已用标准缓冲液校准，消除了本模型的零点偏差。'; break;
      case 'eq-measure-buffer': {
        if (!v.eqBufferAcidAdded || !v.eqBufferBaseAdded) { message = '酸和 NaOH 尚未都加入，不能把当前读数作为所配缓冲液结果。'; break; }
        v.eqMeasuredBufferPh = bufferReadingAt(v); v.eqBufferMeasured = true;
        message = `pH 计记录为 ${fmt(v.eqMeasuredBufferPh, 2)}。${!v.eqBufferDiluted ? '未定容混匀的局部加碱使读数偏高。' : ''}${!v.eqPhCalibrated ? '未校准另有 +0.06 pH 偏差。' : ''}`;
        break;
      }
      case 'eq-sample-measure-vinegar': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '移液管还是空的；请从原醋瓶实际吸液。'; break; }
        v.eqSampleVinegarLoaded = ml; v.eqSampleTransferred = false;
        message = `移液管中已有 ${fmt(ml, 2)} mL 原醋，还需放入容量瓶。`; break;
      }
      case 'eq-sample-pipette-vinegar': {
        const ml = transferredMl(payload);
        if (ml <= 0 || ml > v.eqSampleVinegarLoaded + 1e-9) { message = '不能凭空转移原醋；先用空移液管吸液再放液。'; break; }
        v.eqSampleVinegarLoaded = roundTo(Math.max(0, v.eqSampleVinegarLoaded - ml), 6);
        v.eqSampleTransferred = true; v.eqSampleDiluted = false; v.eqSampleAliquotTaken = false;
        v.eqSampleTitrationEnded = false; v.eqSampleEndpointMl = null; v.eqSampleTotalAcidity = null; v.eqSampleCalculated = false;
        message = `已把 ${fmt(ml, 2)} mL 白醋放入 100 mL 容量瓶，准备定容。`; break;
      }
      case 'eq-sample-dilute': {
        if (!v.eqSampleTransferred) { message = '还没有取白醋，容量瓶里没有可定容的样品。'; break; }
        v.eqSampleDiluted = true; v.eqSampleAliquotTaken = false;
        v.eqSampleTitrationEnded = false; v.eqSampleEndpointMl = null; v.eqSampleTotalAcidity = null; v.eqSampleCalculated = false;
        message = v.eqSampleFlaskView === 'level'
          ? `平视刻度线定容至 ${fmt(SAMPLE_FLASK_ML, 2)} mL 并摇匀：稀释 ${fmt(SAMPLE_FLASK_ML / SAMPLE_STOCK_ML, 1)} 倍，稀释液 c(HAc)=${fmt(sampleDilutedMolarity(v), 4)} mol/L。`
          : `俯视刻度线使加水停在 ${fmt(sampleFlaskVolume(v), 2)} mL：溶质没变，稀释液比账面更浓，c(HAc)=${fmt(sampleDilutedMolarity(v), 4)} mol/L，后面的总酸度会偏高。`;
        break;
      }
      case 'eq-sample-fill-aliquot-pipette': {
        const ml = transferredMl(payload);
        if (!v.eqSampleDiluted) { message = '先定容并摇匀，再从容量瓶吸取稀释液。'; break; }
        if (ml <= 0) { message = '第二支移液管还是空的；请从容量瓶实际吸液。'; break; }
        v.eqSampleAliquotLoaded = ml; v.eqSampleAliquotTaken = false;
        message = `移液管中已有 ${fmt(ml, 2)} mL 稀释液，还需放入锥形瓶。`; break;
      }
      case 'eq-sample-aliquot': {
        const ml = transferredMl(payload);
        if (!v.eqSampleDiluted) { message = '稀释液还没定容摇匀，移取的 25.00 mL 不能代表整瓶样品。'; break; }
        if (ml <= 0 || ml > v.eqSampleAliquotLoaded + 1e-9) { message = '不能直接从容量瓶跳过移液管；先吸液，再放液。'; break; }
        v.eqSampleAliquotLoaded = roundTo(Math.max(0, v.eqSampleAliquotLoaded - ml), 6);
        v.eqSampleAliquotTaken = true; v.eqSampleTitrationEnded = false; v.eqSampleEndpointMl = null; v.eqSampleTotalAcidity = null; v.eqSampleCalculated = false;
        message = `已移取 ${fmt(ml, 2)} mL 稀释液入锥形瓶并加 2 滴酚酞，溶液无色。`; break;
      }
      case 'eq-sample-fill-buret': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空滴定管不会自动产生 NaOH；请从独立试剂瓶装液。'; break; }
        v.eqSampleNaOhLoaded = roundTo(Math.min(50, v.eqSampleNaOhLoaded + ml), 6);
        message = `滴定管现有 ${fmt(v.eqSampleNaOhLoaded, 2)} mL NaOH。`; break;
      }
      case 'eq-sample-titrate': {
        if (!v.eqSampleAliquotTaken) { message = '锥形瓶里还没有稀释液和指示剂，无法进行本次滴定。'; break; }
        const delivered = payload?.ml == null ? null : num(payload.ml, null);
        if (Number.isFinite(delivered) && delivered > v.eqSampleNaOhLoaded + 1e-9) { message = '滴定管中的 NaOH 不够；先从独立试剂瓶补充装液。'; break; }
        if (Number.isFinite(delivered)) v.eqSampleNaOhLoaded = roundTo(Math.max(0, v.eqSampleNaOhLoaded - delivered), 6);
        v.eqSampleEndpointMl = Number.isFinite(delivered) ? roundTo(delivered, 2) : sampleEndpointMl(v);
        v.eqSampleTitrationEnded = true;
        v.eqSampleTotalAcidity = null; v.eqSampleCalculated = false;
        message = sampleEndpointLate(v)
          ? `终点耗 NaOH ${fmt(v.eqSampleEndpointMl, 2)} mL，已明显晚于本次等当点，总酸度会偏高。`
          : `微红保持 30 s 不褪，终点耗 NaOH ${fmt(v.eqSampleEndpointMl, 2)} mL（0.1000 mol/L）。`;
        break;
      }
      case 'eq-sample-calculate': {
        if (!v.eqSampleTitrationEnded || !Number.isFinite(v.eqSampleEndpointMl)) { message = '还没有本次终点体积，无法计算总酸度。'; break; }
        v.eqSampleTotalAcidity = sampleAcidityPer100ml(v); v.eqSampleCalculated = true;
        message = `c(原醋)=0.1000×${fmt(v.eqSampleEndpointMl, 2)}×(100.00/25.00)/10.00=${fmt(sampleAcidMolarity(v), 4)} mol/L，总酸度 ${fmt(v.eqSampleTotalAcidity, 2)} g/100mL（M=60.05）。`;
        break;
      }
      case 'eq-vc-add-tablet':
        v.eqVcTablet = true; v.eqVcGround = false; v.eqVcPrepared = false;
        message = '一片 VC 已放入空研钵，还需研碎、溶解和转移。'; break;
      case 'eq-vc-grind':
        if (!v.eqVcTablet) { message = '研钵里没有 VC 片。'; break; }
        v.eqVcGround = true;
        message = 'VC 片已研碎；接下来加水溶解。'; break;
      case 'eq-vc-add-water': {
        const ml = transferredMl(payload);
        if (!v.eqVcGround) { message = '先放片并研碎，再加水。'; break; }
        if (ml <= 0) { message = '请从独立蒸馏水瓶实际量取液体。'; break; }
        v.eqVcWaterMl = roundTo(v.eqVcWaterMl + ml, 6); v.eqVcDissolved = false;
        message = `研钵中已加入 ${fmt(v.eqVcWaterMl, 2)} mL 水。`; break;
      }
      case 'eq-vc-dissolve':
        if (!v.eqVcGround || v.eqVcWaterMl < 50) { message = '先研碎并加入约 60 mL 水，才能搅拌溶解。'; break; }
        v.eqVcDissolved = true; message = 'VC 已在研钵中搅拌溶解，还需把溶液与洗涤液全部转移。'; break;
      case 'eq-vc-transfer': {
        const ml = transferredMl(payload);
        if (!v.eqVcDissolved || ml <= 0) { message = '研钵中没有可转移的已溶解样品。'; break; }
        v.eqVcTransferredMl = roundTo(v.eqVcTransferredMl + ml, 6); v.eqVcPrepared = false;
        message = `已向容量瓶转入 ${fmt(ml, 2)} mL 溶液。`; break;
      }
      case 'eq-vc-rinse':
        if (v.eqVcTransferredMl <= 0) { message = '先转移主溶液，再洗涤研钵。'; break; }
        v.eqVcRinsed = true; message = '研钵已用蒸馏水洗涤；洗涤液也必须并入容量瓶。'; break;
      case 'eq-vc-wash': {
        const ml = transferredMl(payload);
        if (!v.eqVcRinsed || ml <= 0) { message = '请先洗涤研钵，再转移洗涤液。'; break; }
        v.eqVcTransferredMl = roundTo(v.eqVcTransferredMl + ml, 6);
        message = `洗涤液 ${fmt(ml, 2)} mL 已并入容量瓶。`; break;
      }
      case 'eq-vc-fill':
        if (v.eqVcTransferredMl < 50 || !v.eqVcRinsed) { message = '主溶液或研钵洗涤液尚未转移完全。'; break; }
        v.eqVcDiluted = true; v.eqVcMixed = false; message = '容量瓶已加水至 100 mL，还需颠倒摇匀。'; break;
      case 'eq-vc-mix':
        if (!v.eqVcDiluted) { message = '先完成定容再摇匀。'; break; }
        v.eqVcMixed = true; message = '容量瓶已颠倒摇匀，可以转入锥形瓶。'; break;
      case 'eq-vc-to-conical': {
        const ml = transferredMl(payload);
        if (!v.eqVcMixed || ml < 90) { message = '请先将 100 mL 定容液摇匀并实际转入锥形瓶。'; break; }
        v.eqVcPrepared = true; message = `${fmt(ml, 2)} mL VC 溶液已转入锥形瓶。`; break;
      }
      case 'eq-vc-fill-buret': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '请从独立 I₂ 试剂瓶向空滴定管实际装液。'; break; }
        v.eqI2Loaded = roundTo(Math.min(50, v.eqI2Loaded + ml), 6);
        message = `滴定管现有 ${fmt(v.eqI2Loaded, 2)} mL I₂ 标准液。`; break;
      }
      case 'eq-vc-add-starch':
        if (!v.eqVcPrepared) { message = '先完成 VC 取样、研碎、溶解、转移、定容和锥形瓶装样。'; break; }
        v.vc = vcAddStarch(vcOf(v));
        message = '已加入淀粉指示剂；到等当点后过量的一滴碘会让液面立刻变蓝黑。'; break;
      case 'eq-vc-add-i2-coarse': {
        const ml = Math.max(0.01, num(payload?.ml, 0.5));
        if (!v.eqVcPrepared) { message = '锥形瓶里还没有制备好的 VC 溶液。'; break; }
        if (v.eqI2Loaded + 1e-9 < ml) { message = '滴定管里没有足够的 I₂；先从独立试剂瓶真实装液。'; break; }
        v.eqI2Loaded = roundTo(Math.max(0, v.eqI2Loaded - ml), 6);
        const added = vcAddI2(vcOf(v), ml);
        v.vc = added.recorded ? { ...added, recorded: false, recordMl: null } : added;
        message = `加入 ${fmt(ml, 2)} mL I₂（${fmt(I2_MOLARITY, 4)} mol/L），累计 ${fmt(v.vc.addedMl, 2)} mL，等当点约 ${fmt(vcEquivalenceMl(v.vc), 2)} mL；液面：${vcAppearance(v.vc)}。${added.recorded ? '继续加液使原记录作废，请重新记录终点。' : ''}`;
        break;
      }
      case 'eq-vc-add-i2-drop': {
        const ml = Math.max(0.01, num(payload?.ml, VC_DROP_ML));
        if (!v.eqVcPrepared) { message = '锥形瓶里还没有制备好的 VC 溶液。'; break; }
        if (v.eqI2Loaded + 1e-9 < ml) { message = '滴定管里没有足够的 I₂；先从独立试剂瓶真实装液。'; break; }
        v.eqI2Loaded = roundTo(Math.max(0, v.eqI2Loaded - ml), 6);
        const added = vcAddI2(vcOf(v), ml);
        v.vc = added.recorded ? { ...added, recorded: false, recordMl: null } : added;
        message = `加入一滴 ${fmt(ml, 2)} mL I₂，累计 ${fmt(v.vc.addedMl, 2)} mL，等当点约 ${fmt(vcEquivalenceMl(v.vc), 2)} mL，过量 ${fmt(vcOvershootMl(v.vc), 2)} mL；液面：${vcAppearance(v.vc)}。${added.recorded ? '继续加液使原记录作废，请重新记录终点。' : ''}`;
        break;
      }
      case 'eq-vc-record': {
        const recorded = vcRecord(vcOf(v));
        v.vc = recorded;
        message = `终点体积记录为 ${fmt(recorded.recordMl, 2)} mL，按 V×c×M 得 VC ${fmt(vcMassMg(recorded), 1)} mg（标示量约 ${fmt(vcTrueMassMg(recorded), 1)} mg）${recorded.starch ? '' : '；没有淀粉，终点是凭浅黄猜的'}${vcOvershootMl(recorded) > VC_DROP_ML ? `；已超过等当点 ${fmt(vcOvershootMl(recorded), 2)} mL，含量偏大` : ''}。`;
        break;
      }
      default: message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: equilibriumInstrument,
  scores: {
    operation: (v) => clamp(Math.round(100
      - (v.eqBuretRinse === 'naoh' ? 0 : 16)
      - (v.eqBubbleRemoved ? 0 : 10)
      - (v.eqIndicator === 'phenolphthalein' ? 0 : 12)
      - (v.eqTitrationMode === 'dropwise' ? 0 : 7)
      - (v.eqBufferDiluted ? 0 : 10)
      - (v.eqPhCalibrated ? 0 : 4)
      - (v.eqSampleFlaskView === 'level' ? 0 : 12)
      - (sampleEndpointLate(v) ? 8 : 0)
      - (vcOf(v).starch ? 0 : 10)
      - (vcOvershoot(v) > VC_DROP_ML ? 12 : 0)), 0, 100),
    data: (v) => {
      const acid = experimentalAcidConcentration(v);
      const acidPenalty = Number.isFinite(acid) ? Math.min(22, Math.abs(acid - ACTUAL_ACID_CONCENTRATION) / ACTUAL_ACID_CONCENTRATION * 180) : 22;
      const phPenalty = Number.isFinite(v.eqMeasuredBufferPh) ? Math.min(18, Math.abs(v.eqMeasuredBufferPh - PKA_ACETIC) * 24) : 18;
      const sampleTrue = SAMPLE_TRUE_MOLARITY * ACETIC_MOLAR_MASS / 10;
      const acidity = sampleAcidityPer100ml(v);
      const samplePenalty = Number.isFinite(acidity) ? Math.min(30, Math.abs(acidity - sampleTrue) / sampleTrue * 150) : 30;
      const vcTrue = vcTrueMassMg(vcOf(v));
      const vcMass = vcMassMgOf(v);
      const vcPenalty = Number.isFinite(vcMass) ? Math.min(30, Math.abs(vcMass - vcTrue) / vcTrue * 150) : 30;
      return clamp(Math.round(100 - acidPenalty - phPenalty - samplePenalty - vcPenalty), 0, 100);
    },
  },
};

const METALS = {
  na: { name: 'Na', molarMass: 22.99, electrons: 1, flame: '黄色', unpolishedYield: 0.78 },
  ca: { name: 'Ca', molarMass: 40.08, electrons: 2, flame: '砖红色', unpolishedYield: 0.55 },
};

const HALOGEN_PAIRS = {
  'cl2-br': { oxidant: 'Cl₂', halide: 'Br⁻', product: 'Br₂', oxidantE: 1.36, productE: 1.09, color: '橙黄色 Br₂' },
  'cl2-i': { oxidant: 'Cl₂', halide: 'I⁻', product: 'I₂', oxidantE: 1.36, productE: 0.54, color: '棕褐色 I₂' },
  'br2-i': { oxidant: 'Br₂', halide: 'I⁻', product: 'I₂', oxidantE: 1.09, productE: 0.54, color: '棕褐色 I₂' },
  'br2-cl': { oxidant: 'Br₂', halide: 'Cl⁻', product: 'Cl₂', oxidantE: 1.09, productE: 1.36, color: '无新卤素特征色' },
  'i2-br': { oxidant: 'I₂', halide: 'Br⁻', product: 'Br₂', oxidantE: 0.54, productE: 1.09, color: '无新卤素特征色' },
  'i2-cl': { oxidant: 'I₂', halide: 'Cl⁻', product: 'Cl₂', oxidantE: 0.54, productE: 1.36, color: '无新卤素特征色' },
};

function hydrogenTheory(values) {
  const metal = METALS[values.elMetal] || METALS.na;
  const metalMmol = num(values.elMetalMass, 0.023) / metal.molarMass * 1000;
  return metalMmol * metal.electrons / 2;
}

function halogenResult(values) {
  const pair = HALOGEN_PAIRS[values.elHalogenPair] || HALOGEN_PAIRS['cl2-br'];
  const oxidant = num(values.elOxidantMmol, 0.5);
  const halide = 1.00;
  const potential = pair.oxidantE - pair.productE;
  const extent = potential > 0 ? Math.min(oxidant, halide / 2) : 0;
  const excess = potential > 0 ? Math.max(0, oxidant - halide / 2) : 0;
  return { pair, oxidant, halide, potential, extent, product: extent, excess };
}

function complexResult(values) {
  const system = values.elComplexSystem === 'cu-nh3' ? 'cu-nh3' : 'fe-scn';
  const metalMmol = 0.100;
  const concentration = system === 'fe-scn' ? 0.100 : 1.00;
  const requiredRatio = system === 'fe-scn' ? 1 : 4;
  const ligandMmol = num(values.elLigandMl, 1) * concentration;
  const ratio = ligandMmol / metalMmol;
  const rawFraction = clamp(ratio / requiredRatio * 0.98, 0, 0.98);
  const fraction = values.elAdditionOrder === 'dropwise' ? rawFraction : rawFraction * 0.85;
  const freeFraction = clamp(1 - fraction, 0.02, 1);
  let color;
  if (system === 'fe-scn') {
    color = ratio <= 0 ? 'Fe³⁺ 溶液浅黄色' : fraction < 0.35 ? '浅红色，配位不足' : '血红色 FeSCN²⁺';
  } else {
    color = ratio < 2 ? '浅蓝色 Cu(OH)₂ 沉淀为主' : ratio < 3.6 ? '沉淀部分溶解并出现蓝色' : '深蓝色 [Cu(NH₃)₄]²⁺';
  }
  const standardCell = system === 'fe-scn' ? 0.77 - 0.54 : 0.34 - (-0.76);
  const correction = (system === 'fe-scn' ? R_NERNST : R_NERNST / 2) * Math.log10(freeFraction);
  const potential = standardCell + correction;
  return { system, metalMmol, concentration, requiredRatio, ligandMmol, ratio, fraction, freeFraction, color, standardCell, correction, potential };
}

function co2Observation(values) {
  const finalAmount = num(values.elCaCo3Final, 0);
  if (!values.elCo2Added) return 'not-tested';
  if (finalAmount <= 0.001) return 'clear';
  if (num(values.elCo2Mmol) > 1) return 'redissolving';
  return 'turbid';
}

function elementsInstrument(values, state) {
  const stage = state?.activeStage ?? 0;
  if (stage === 0) {
    const metal = METALS[values.elMetal] || METALS.na;
    const theory = hydrogenTheory(values);
    const points = Array.from({ length: 31 }, (_, index) => {
      const mass = 0.01 + index * 0.003;
      return { x: mass, y: mass / metal.molarMass * 1000 * metal.electrons / 2 };
    });
    return {
      title: 's 区金属：水反应计量与焰色证据',
      status: values.elWaterReacted && values.elFlameTested ? '反应与焰色均已记录' : '等待反应或检验',
      visual: 'elements',
      metrics: [
        { label: '金属与表面', value: `${metal.name} / ${values.elPolished ? '已打磨' : '未打磨'}` },
        { label: '理论 n(H₂)', value: `${fmt(theory, 3)} mmol` },
        { label: '量气记录 n(H₂)', value: `${fmt(values.elH2Measured, 3)} mmol`, tone: values.elPolished ? 'mint' : 'coral' },
        { label: '焰色', value: values.elFlameColor || '未检验', tone: values.elFlameTested ? 'mint' : 'coral' },
      ],
      table: {
        headers: ['证据环节', '当前观察/计算', '结论边界'],
        rows: [
          ['电子守恒', `${metal.name} 失 ${metal.electrons} e⁻；2H₂O+2e⁻→H₂+2OH⁻`, 'n(H₂)=n(金属)×失电子数/2'],
          ['水反应与气体检验', values.elGasTested ? `气体检验呈 H₂ 特征；收集 ${fmt(values.elH2Measured, 3)} mmol` : '尚未完成气体检验', '气泡需气体检验，实际收集量还受表面与损失影响'],
          ['焰色试验', values.elFlameTested ? values.elFlameColor : '未检验', values.elWireCleaned ? '洁净金属丝降低污染' : '未清洗金属丝可能引入钠黄光污染'],
        ],
      },
      curve: {
        title: '所选金属质量与理论产氢量', xLabel: '金属质量 / g', yLabel: '理论 n(H₂) / mmol',
        series: finiteSeries([{ name: metal.name, color: '#ef8a62', points }]),
        markers: [{ x: num(values.elMetalMass, 0.023), y: theory, label: '当前称量' }],
      },
      note: '理论产量假定水足量且金属完全反应；未打磨只降低本模型的实际收集量，不改变电子守恒所给理论上限。',
    };
  }
  if (stage === 1) {
    const points = Array.from({ length: 31 }, (_, index) => {
      const co2 = index * 0.1;
      return { x: co2, first: Math.min(co2, 1), final: co2 <= 1 ? co2 : Math.max(0, 2 - co2) };
    });
    return {
      title: '碳氮氧族代表气体的连续反应与检验',
      status: values.elCo2Added && values.elAmmoniaTested && values.elOxygenTested ? '三组气体证据已记录' : '尚有气体检验未完成',
      visual: 'elements',
      metrics: [
        { label: 'CO₂ / 第一阶段 CaCO₃', value: `${fmt(num(values.elCo2Mmol, 0.8), 2)} / ${fmt(values.elCaCo3Initial, 2)} mmol` },
        { label: '过量后剩余 CaCO₃', value: `${fmt(values.elCaCo3Final, 2)} mmol`, tone: num(values.elCo2Mmol) >= 2 ? 'coral' : 'mint' },
        { label: 'NH₄Cl 白烟记录', value: `${fmt(values.elNh4ClMmol, 2)} mmol` },
        { label: 'O₂ 理论 / 检出', value: `${fmt(values.elO2Theoretical, 2)} / ${fmt(values.elO2Measured, 2)} mmol` },
      ],
      table: {
        headers: ['目标气体', '反应与当前现象', '检验注意'],
        rows: [
          ['CO₂', values.elCo2Added ? `先生成 ${fmt(values.elCaCo3Initial, 2)} mmol CaCO₃，最终余 ${fmt(values.elCaCo3Final, 2)} mmol` : '未通入石灰水', '过量 CO₂ 可使 CaCO₃ 转为可溶 Ca(HCO₃)₂，澄清不能单独否定 CO₂'],
          ['NH₃ 与 HCl', values.elAmmoniaTested ? `NH₃+HCl→NH₄Cl(s)，白烟记录 ${fmt(values.elNh4ClMmol, 2)} mmol` : '未检验', '白烟是固体微粒；顺序不当造成气体损失或酸雾干扰'],
          ['O₂', values.elOxygenTested ? `带火星木条${num(values.elO2Measured) >= 0.5 ? '复燃' : '未明显复燃'}` : '未检验', 'MnO₂ 改变达到理论产量的速率，不改变 2H₂O₂→2H₂O+O₂ 的计量'],
        ],
      },
      curve: {
        title: 'CO₂ 连续通入石灰水的两阶段沉淀量', xLabel: 'CO₂ / mmol', yLabel: 'CaCO₃ / mmol',
        series: finiteSeries([
          { name: '第一阶段生成量', color: '#5b8def', points: points.map((p) => ({ x: p.x, y: p.first })) },
          { name: '考虑过量的最终量', color: '#e6a23c', points: points.map((p) => ({ x: p.x, y: p.final })) },
        ]),
        markers: [{ x: num(values.elCo2Mmol, 0.8), y: values.elCaCo3Final ?? 0, label: '当前最终量' }],
      },
      note: '石灰水固定含 1.00 mmol Ca(OH)₂；报告中的“第一阶段产量”是后续溶解前的理论量，不能与最终剩余量混淆。',
    };
  }
  if (stage === 2) {
    const result = halogenResult(values);
    const points = Array.from({ length: 31 }, (_, index) => {
      const x = index * 0.05;
      return { x, y: result.potential > 0 ? Math.min(x, 0.5) : 0 };
    });
    return {
      title: '卤素置换：标准电势与限量计量',
      status: values.elHalogenObserved ? '颜色与计量已记录' : values.elHalogenMixed ? '已混合，等待观察' : '等待混合',
      visual: 'elements',
      metrics: [
        { label: '反应对', value: `${result.pair.oxidant} + ${result.pair.halide}` },
        { label: 'E°cell', value: `${fmt(result.potential, 2)} V`, tone: result.potential > 0 ? 'mint' : 'coral' },
        { label: `理论 ${result.pair.product} 产量`, value: `${fmt(result.product, 3)} mmol` },
        { label: '颜色证据', value: values.elHalogenColor || '未观察' },
      ],
      table: {
        headers: ['电对', 'E° / V', '在当前反应中的意义'],
        rows: [
          ['Cl₂ + 2e⁻ ⇌ 2Cl⁻', '1.36', values.elHalogenPair.startsWith('cl2') ? 'Cl₂ 为氧化剂' : '比较基准'],
          ['Br₂ + 2e⁻ ⇌ 2Br⁻', '1.09', values.elHalogenPair === 'br2-i' ? 'Br₂ 可氧化 I⁻' : '与另一电对求差'],
          ['I₂ + 2e⁻ ⇌ 2I⁻', '0.54', values.elHalogenPair.endsWith('-i') ? 'I⁻ 为还原剂' : 'I₂ 氧化性较弱'],
        ],
      },
      curve: {
        title: '固定 1.00 mmol 卤离子时的理论置换量', xLabel: `${result.pair.oxidant} / mmol`, yLabel: `${result.pair.product} / mmol`,
        series: finiteSeries([{ name: result.potential > 0 ? '正向置换' : '标准条件下不置换', color: '#8e6cc8', points }]),
        markers: [{ x: result.oxidant, y: result.product, label: '当前投料' }],
      },
      note: '每 1 mol 卤素单质氧化剂消耗 2 mol 卤离子并生成 1 mol 另一卤素；卤离子固定 1.00 mmol，过量氧化剂不继续增加产物。',
    };
  }
  const complex = complexResult(values);
  const isFe = complex.system === 'fe-scn';
  const maxVolume = isFe ? 3 : 1.2;
  const points = Array.from({ length: 31 }, (_, index) => {
    const volume = index * maxVolume / 30;
    const ratio = volume * complex.concentration / complex.metalMmol;
    const raw = clamp(ratio / complex.requiredRatio * 0.98, 0, 0.98);
    return { x: volume, y: raw * (values.elAdditionOrder === 'dropwise' ? 1 : 0.85) * 100 };
  });
  return {
    title: '过渡金属配位对氧化还原电势的影响',
    status: values.elRedoxRecorded ? '配位与氧化还原数据已记录' : '等待配位或电势记录',
    visual: 'elements',
    metrics: [
      { label: '配位体系', value: isFe ? 'Fe³⁺—SCN⁻' : 'Cu²⁺—NH₃' },
      { label: '配体 / 金属物质的量比', value: fmt(complex.ratio, 2) },
      { label: '目标配位比例达成', value: `${fmt(complex.fraction * 100, 1)}%`, tone: complex.fraction >= 0.85 ? 'mint' : 'coral' },
      { label: '表观氧化还原电势', value: `${fmt(complex.potential, 3)} V` },
    ],
    table: {
      headers: ['证据链层次', isFe ? 'Fe³⁺—SCN⁻ / I⁻' : 'Cu²⁺—NH₃ / Zn', '当前证据'],
      rows: [
        ['结构 → 性质', isFe ? 'SCN⁻ 提供配位原子，与 Fe³⁺ 形成有色配合物' : 'NH₃ 孤对电子配位，过量时形成四氨合铜(Ⅱ)', `目标化学计量比 1:${complex.requiredRatio}`],
        ['反应 → 现象', isFe ? 'Fe³⁺+SCN⁻⇌FeSCN²⁺' : 'Cu²⁺ 先遇局部碱生成沉淀，过量氨形成 [Cu(NH₃)₄]²⁺', complex.color],
        ['配位 → 氧化还原', isFe ? '2Fe³⁺+2I⁻→2Fe²⁺+I₂；标准 E°cell=0.23 V' : 'Cu²⁺+Zn→Cu+Zn²⁺；标准 E°cell=1.10 V', `配位降低自由金属离子，电势修正 ${fmt(complex.correction, 3)} V`],
        ['加入顺序', values.elAdditionOrder === 'dropwise' ? '向金属盐中逐滴加配体并混匀' : '反向快速加入', values.elAdditionOrder === 'dropwise' ? '局部浓度较均匀' : '局部过量/混合损失使有效配位记录降低'],
      ],
    },
    curve: {
      title: '配体用量与目标配位比例达成度', xLabel: `${isFe ? '0.10 mol/L SCN⁻' : '1.0 mol/L NH₃'} / mL`, yLabel: '配位达成 / %',
      series: finiteSeries([{ name: isFe ? 'FeSCN²⁺' : '[Cu(NH₃)₄]²⁺', color: isFe ? '#d95555' : '#3976c6', points }]),
      markers: [{ x: num(values.elLigandMl, 1), y: complex.fraction * 100, label: '当前加入量' }],
    },
    note: '配位比例是加入配体与金属的物质的量之比；颜色提供配位证据，氧化还原电势再说明自由金属离子浓度被配位改变。',
  };
}

export const ELEMENTS_CAPSTONE = {
  id: 'elements-capstone',
  module: 'elements',
  title: '元素化合物转化与检验证据链',
  subtitle: '用计量、电势、配位和受控现象连接 s 区、p 区与过渡元素',
  english: 'Representative Elements: Reactions, Stoichiometry and Evidence-Based Tests',
  task: '在限定试剂下完成四组代表性转化：s 区金属与水/焰色，CO₂/NH₃/O₂ 检验，卤素置换计量，以及 FeSCN 或 CuNH₃ 配位—氧化还原联动。记录理论量和实际操作现象。',
  estimatedMinutes: 34,
  summary: {
    question: '怎样把元素结构、物质性质、具体反应、可见现象和检验结论连成可复核的证据链，而不是只背颜色？',
    connections: [
      { title: '价电子到产氢计量', text: 'Na 与 Ca 的价电子数不同，电子守恒直接给出不同产氢比；表面状态只影响实际观察与收集。', lessonIds: ['hydrogen-s-block', 'periodic-trends'] },
      { title: '连续反应影响检验', text: 'CO₂ 先使石灰水生成 CaCO₃，过量又可溶解沉淀；NH₃ 与 HCl 的白烟则是 NH₄Cl 固体。', lessonIds: ['carbon-nitrogen-oxygen', 'precipitation'] },
      { title: '电势与配位共同定向', text: '卤素置换由标准电势差判断方向并受计量限制；过渡金属配位改变自由离子浓度和氧化还原电势。', lessonIds: ['halogens-nonmetals', 'transition-metals', 'coordination'] },
    ],
    formulas: [
      { expression: 'n(H₂) = n(metal) × 失电子数 / 2', condition: '水足量、金属完全反应的理论上限；Na 失 1 e⁻，Ca 失 2 e⁻。' },
      { expression: 'Ca(OH)₂+CO₂→CaCO₃+H₂O；CaCO₃+CO₂+H₂O⇌Ca²⁺+2HCO₃⁻', condition: '先记录第一阶段沉淀量，持续通入过量 CO₂ 时再考虑沉淀溶解。' },
      { expression: 'NH₃(g)+HCl(g)→NH₄Cl(s)', condition: '白烟来自固体微粒；该质子转移过程中氮氧化态不变。' },
      { expression: 'E°(Cl₂/Cl⁻)=1.36 V，E°(Br₂/Br⁻)=1.09 V，E°(I₂/I⁻)=0.54 V', condition: '标准条件下，较高电势电对的氧化型可氧化较低电势电对的还原型；产量另受 1:2 计量约束。' },
      { expression: 'Fe³⁺+SCN⁻⇌FeSCN²⁺；Cu²⁺+4NH₃⇌[Cu(NH₃)₄]²⁺', condition: '配位降低自由金属离子浓度；颜色与氧化还原电势需结合用量和加入顺序解释。' },
    ],
    checkpoints: ['理论产氢量与实际收集量分开报告', 'CO₂ 第一阶段与过量溶解阶段分开记录', '白烟、复燃和焰色都只是证据链的一环', '卤素反应先判方向再按限量试剂计算', '配位报告必须写配体/金属比并联系自由离子浓度'],
  },
  materials: [
    { name: 'Na 或 Ca 微量样品、蒸馏水、量气装置与焰色金属丝', detail: 'Na 0.010—0.100 g 或 Ca 0.010—0.100 g；水固定 50 mL，足量。金属可打磨，金属丝可清洗。' },
    { name: '1.00 mmol Ca(OH)₂ 石灰水、CO₂、NH₃、HCl、2.00 mmol H₂O₂ 与 MnO₂', detail: 'CO₂ 可通入 0—3.00 mmol；NH₃/HCl 各 1.00 mmol；气体均为演示用量，不作未知物系统分离。' },
    { name: 'Cl₂/Br₂/I₂ 示范液与对应卤离子', detail: '每次卤离子固定 1.00 mmol，氧化剂 0—1.50 mmol；标准电势仅用于方向与理论量。' },
    { name: '0.100 mmol Fe³⁺ 或 Cu²⁺、SCN⁻/NH₃、I⁻ 或 Zn', detail: 'SCN⁻ 为 0.10 mol/L，NH₃ 为 1.0 mol/L；配体体积受限，配位后记录表观氧化还原电势。' },
  ],
  safety: ['Na、Ca 与水反应只使用规定微量并在防护条件下演示，远离火焰；氢气检验避免大量积聚。', 'Cl₂、Br₂、NH₃ 和 HCl 具有刺激或腐蚀性，在通风橱中使用微型封闭装置，不直接闻气体。', 'H₂O₂ 与过渡金属盐避免接触皮肤，含重金属及卤素废液分类回收。'],
  initial: {
    elMetal: 'na', elMetalMass: 0.023, elMetalWeighed: false, elPolished: false,
    elWaterLoaded: 0, elMetalLoaded: false, elWaterReacted: false, elHydrogenCollected: false,
    elH2Theoretical: null, elH2Measured: null, elGasTested: false,
    elWireCleaned: false, elFlameSampleLoaded: false, elFlameTested: false, elFlameColor: '',
    elLimewaterLoaded: false, elCo2Connected: false,
    elCo2Mmol: 0.8, elCo2Added: false, elCaCo3Initial: null, elCaCo3Final: null,
    elGasSequence: 'controlled', elAmmoniaRodLoaded: false, elHclRodLoaded: false,
    elAmmoniaTested: false, elNh4ClMmol: null,
    elCatalyst: 'mno2', elH2o2Loaded: 0, elCatalystLoaded: false, elOxygenAssembled: false,
    elOxygenGenerated: false, elOxygenCollected: false, elOxygenTested: false,
    elO2Theoretical: null, elO2Measured: null,
    elHalogenPair: 'cl2-br', elOxidantMmol: 0.5,
    elHalideLoaded: false, elOxidantCylinderMl: 0, elOxidantLoaded: false, elOrganicLoaded: false,
    elHalogenMixed: false, elHalogenObserved: false,
    elHalogenProductMmol: null, elHalogenCellPotential: null, elHalogenColor: '',
    elComplexSystem: 'fe-scn', elLigandMl: 1, elAdditionOrder: 'dropwise',
    elMetalSolutionLoaded: false, elLigandCylinderMl: 0, elLigandAdded: false,
    elComplexMixed: false, elElectrodesInserted: false,
    elComplexRatio: null, elComplexFraction: null, elComplexColor: '', elComplexObserved: false,
    elRedoxRecorded: false, elRedoxPotential: null,
  },
  stages: [
    {
      id: 'el-s-block', title: '阶段 1｜s 区金属与水、产氢计量和焰色',
      brief: '选择 Na 或 Ca 并称量，可打磨表面后与水反应，检验 H₂，再做洁净度可控的焰色试验。',
      help: '理论量按电子守恒计算。未打磨仍可继续，但氧化膜和表面覆盖会降低本模型收集量；未清洗金属丝会干扰焰色。',
      operations: [
        select('el-select-metal', 'elMetal', 's 区金属', [
          { value: 'na', label: 'Na（ns¹，失 1 e⁻）' }, { value: 'ca', label: 'Ca（ns²，失 2 e⁻）' },
        ]),
        number('el-set-metal-mass', 'elMetalMass', '目标金属质量', 0.01, 0.1, 0.001, 'g'),
        action('el-weigh-metal', '把金属放到天平上称量并记录'),
        action('el-polish-metal', '用砂纸打磨已称量的金属表面'),
        action('el-add-water', '从蒸馏水瓶向量取 50 mL 水到空反应烧杯'),
        action('el-load-metal', '把金属样品装入空反应烧杯'),
        action('el-react-water', '搅拌金属—水反应并观察气泡'),
        action('el-collect-hydrogen', '连接集气管并实际收集反应气体'),
        action('el-test-hydrogen', '用安全微量气体检验确认 H₂'),
        action('el-clean-wire', '清洗并灼烧焰色金属丝至无色'),
        action('el-load-flame-sample', '用洁净金属丝蘸取反应后样品'),
        action('el-test-flame', '把蘸样金属丝送入火焰并记录焰色'),
      ],
      done: (v) => Boolean(v.elWaterReacted && Number.isFinite(v.elH2Theoretical) && Number.isFinite(v.elH2Measured) && v.elGasTested && v.elFlameTested),
    },
    {
      id: 'el-gases', title: '阶段 2｜CO₂、NH₃/HCl 与 O₂ 的反应检验',
      brief: '控制 CO₂ 通入量观察石灰水两阶段变化，检验 NH₃ 与 HCl 白烟，并比较 H₂O₂ 分解的 O₂ 理论量与检出。',
      help: '先记录 CaCO₃ 第一阶段生成量，再解释过量 CO₂ 导致的溶解。气体加入顺序不当会损失反应物或产生干扰；MnO₂ 不改变 O₂ 理论量。',
      operations: [
        number('el-set-co2', 'elCo2Mmol', '通入 CO₂ 总量', 0.1, 3, 0.1, 'mmol'),
        action('el-load-limewater', '从石灰水试剂瓶向量取到空检验管'),
        action('el-connect-co2', '把 CO₂ 气源导管接入石灰水检验管'),
        action('el-pass-co2', '打开气路通入 CO₂ 并记录两阶段'),
        select('el-select-gas-sequence', 'elGasSequence', 'NH₃/HCl 检验顺序', [
          { value: 'controlled', label: '分别蘸取后同时靠近，控制扩散' },
          { value: 'hcl-first', label: '先大量释放 HCl，再加入 NH₃' },
          { value: 'nh3-first', label: '先让 NH₃ 长时间逸出，再加入 HCl' },
        ]),
        action('el-load-ammonia-rod', '用第一根玻璃棒蘸取 NH₃ 源'),
        action('el-load-hcl-rod', '用第二根玻璃棒蘸取 HCl 源'),
        action('el-test-ammonia', '让两根蘸样玻璃棒靠近并记录白烟'),
        select('el-select-catalyst', 'elCatalyst', 'H₂O₂ 分解条件', [
          { value: 'mno2', label: '加入少量 MnO₂' }, { value: 'none', label: '不加催化剂，短时观察' },
        ]),
        action('el-load-h2o2', '从 H₂O₂ 试剂瓶向量取到空气体发生器'),
        action('el-add-catalyst', '用药匙向发生器加入少量 MnO₂'),
        action('el-assemble-oxygen', '连接气体发生器与空集气瓶'),
        action('el-generate-oxygen', '振荡发生器，使 H₂O₂ 分解'),
        action('el-collect-oxygen', '把生成的气体实际收集到集气瓶'),
        action('el-test-oxygen', '把带火星木条伸入集气瓶检验 O₂'),
      ],
      done: (v) => Boolean(v.elCo2Added && Number.isFinite(v.elCaCo3Initial) && Number.isFinite(v.elCaCo3Final) && v.elAmmoniaTested && v.elOxygenTested),
    },
    {
      id: 'el-halogens', title: '阶段 3｜卤素置换方向与计量',
      brief: '选择卤素单质—卤离子组合，改变氧化剂用量，依据标准电势判断方向并观察颜色、计算理论置换量。',
      help: '固定卤离子 1.00 mmol。E°cell>0 时正向置换，产物为 min(n氧化剂, n卤离子/2)；反向组合没有新产物也是有效数据。',
      operations: [
        select('el-select-halogen-pair', 'elHalogenPair', '氧化剂与卤离子', [
          { value: 'cl2-br', label: 'Cl₂ + Br⁻' }, { value: 'cl2-i', label: 'Cl₂ + I⁻' },
          { value: 'br2-i', label: 'Br₂ + I⁻' }, { value: 'br2-cl', label: 'Br₂ + Cl⁻（反向检验）' },
          { value: 'i2-br', label: 'I₂ + Br⁻（反向检验）' }, { value: 'i2-cl', label: 'I₂ + Cl⁻（反向检验）' },
        ]),
        number('el-set-oxidant', 'elOxidantMmol', '目标氧化剂用量', 0, 1.5, 0.05, 'mmol'),
        action('el-load-halide', '向空分液试管加入 1.00 mmol 卤离子溶液'),
        action('el-measure-oxidant', '从卤素单质瓶向量取氧化剂到空量筒'),
        action('el-add-oxidant', '把量取的氧化剂全部转入分液试管'),
        action('el-add-organic', '加入 2.00 mL 有机萃取剂'),
        action('el-mix-halogens', '塞住试管并振荡混合两相'),
        action('el-observe-halogen', '记录有机层/溶液颜色与理论产量'),
      ],
      done: (v) => Boolean(v.elHalogenMixed && v.elHalogenObserved && Number.isFinite(v.elHalogenProductMmol) && Number.isFinite(v.elHalogenCellPotential)),
    },
    {
      id: 'el-transition', title: '阶段 4｜过渡金属配位与氧化还原',
      brief: '选择 FeSCN 或 CuNH₃ 体系，控制配体用量与加入顺序，观察颜色，再记录配位后的表观氧化还原电势。',
      help: 'Fe³⁺:SCN⁻ 目标比 1:1；Cu²⁺:NH₃ 目标比 1:4，Cu 体系还会先出现浅蓝色沉淀。逐滴加入优于反向快速加入。',
      operations: [
        select('el-select-complex', 'elComplexSystem', '配位—氧化还原体系', [
          { value: 'fe-scn', label: 'Fe³⁺ + SCN⁻；随后检验 Fe³⁺/I⁻' },
          { value: 'cu-nh3', label: 'Cu²⁺ + NH₃；随后检验 Cu²⁺/Zn' },
        ]),
        number('el-set-ligand', 'elLigandMl', '配体溶液体积', 0, 3, 0.1, 'mL'),
        select('el-select-addition-order', 'elAdditionOrder', '加入顺序与混合', [
          { value: 'dropwise', label: '向金属盐中逐滴加入配体并混匀' },
          { value: 'reverse', label: '将金属盐快速倒入大量局部配体层' },
        ]),
        action('el-load-metal-solution', '从金属盐瓶向量取 0.100 mmol 金属离子到空试管'),
        action('el-measure-ligand', '从独立配体瓶向量取到空移液管'),
        action('el-add-ligand', '按设定顺序把移液管中的配体加入金属盐'),
        action('el-mix-complex', '振荡反应试管使配位体系混匀'),
        action('el-observe-complex', '记录配位颜色或沉淀—溶解现象'),
        action('el-insert-electrodes', '把洁净电极插入配位后的溶液'),
        action('el-record-redox', '用电位计测量并记录表观氧化还原电势'),
      ],
      done: (v) => Boolean(v.elLigandAdded && v.elComplexObserved && Number.isFinite(v.elComplexRatio) && v.elRedoxRecorded && Number.isFinite(v.elRedoxPotential)),
    },
  ],
  report: [
    {
      id: 'el-report-hydrogen', label: '所选金属完全反应的理论 n(H₂)', type: 'number', unit: 'mmol', min: 0, max: 10, step: 0.001,
      expected: hydrogenTheory, tolerance: 0.002, category: 'calculation',
      explanation: (v) => `${(METALS[v.elMetal] || METALS.na).name} 的 n=m/M，每 mol 金属失 ${(METALS[v.elMetal] || METALS.na).electrons} mol e⁻，每生成 1 mol H₂ 得 2 mol e⁻，故乘失电子数后再除以 2。`,
    },
    {
      id: 'el-report-caco3-first', label: 'CO₂ 检验第一阶段理论生成 CaCO₃', type: 'number', unit: 'mmol', min: 0, max: 1, step: 0.01,
      expected: (v) => Math.min(num(v.elCo2Mmol, 0.8), 1), tolerance: 0.011, category: 'calculation',
      explanation: '第一阶段 Ca(OH)₂ 与 CO₂ 按 1:1，取 min[n(CO₂),1.00 mmol]。过量 CO₂ 后续溶解 CaCO₃，不改变这里要求的第一阶段生成量。',
    },
    {
      id: 'el-report-co2-observation', label: '按当前 CO₂ 总量，最终石灰水现象应如何解释', type: 'select',
      options: [
        { value: 'turbid', label: 'CO₂ 不足或适量，CaCO₃ 保持浑浊' },
        { value: 'redissolving', label: 'CO₂ 已超过第一阶段，部分 CaCO₃ 溶解' },
        { value: 'clear', label: 'CO₂ 足量过量，CaCO₃ 基本转为可溶 Ca(HCO₃)₂' },
        { value: 'not-tested', label: '尚未通入 CO₂，不能作现象结论' },
      ],
      expected: co2Observation, category: 'interpretation',
      explanation: '最终现象要分 n(CO₂)≤1、1<n(CO₂)<2 和 n(CO₂)≥2 mmol 三区；澄清可能来自过量，不可据此否定 CO₂。',
    },
    {
      id: 'el-report-halogen-amount', label: '当前卤素组合的理论置换产物量', type: 'number', unit: 'mmol', min: 0, max: 1, step: 0.001,
      expected: (v) => halogenResult(v).product, tolerance: 0.002, category: 'calculation',
      explanation: (v) => {
        const r = halogenResult(v);
        return r.potential > 0 ? `E°cell=${fmt(r.potential, 2)} V>0，按 X₂+2Y⁻→2X⁻+Y₂，产物=min(氧化剂,1.00/2)=${fmt(r.product, 3)} mmol。` : `E°cell=${fmt(r.potential, 2)} V<0，所写方向标准条件下不利，理论新产物为 0。`;
      },
    },
    {
      id: 'el-report-halogen-direction', label: '当前卤素反应的标准条件方向', type: 'select',
      options: [{ value: 'forward', label: '正向置换有利，氧化剂得电子' }, { value: 'none', label: '所写方向不利，无明显新卤素生成' }],
      expected: (v) => halogenResult(v).potential > 0 ? 'forward' : 'none', category: 'interpretation',
      explanation: '比较氧化型所在电对与产物电对的标准电势：Cl₂/Cl⁻ 1.36 V、Br₂/Br⁻ 1.09 V、I₂/I⁻ 0.54 V，电势差为正才有利。',
    },
    {
      id: 'el-report-complex-ratio', label: '当前加入的配体/金属物质的量比', type: 'number', unit: '', min: 0, max: 40, step: 0.01,
      expected: (v) => complexResult(v).ratio, tolerance: 0.015, category: 'calculation',
      explanation: (v) => {
        const c = complexResult(v);
        return `金属固定 0.100 mmol，配体为 ${fmt(c.ligandMmol, 3)} mmol，故比值为 ${fmt(c.ratio, 2)}；目标比分别为 Fe³⁺:SCN⁻=1:1 或 Cu²⁺:NH₃=1:4。`;
      },
    },
    {
      id: 'el-report-redox', label: '配位后所选氧化还原体系的表观理论电势', type: 'number', unit: 'V', min: -1, max: 2, step: 0.001,
      expected: (v) => complexResult(v).potential, tolerance: 0.002, category: 'calculation',
      explanation: (v) => {
        const c = complexResult(v);
        return `由标准电势差 ${fmt(c.standardCell, 2)} V 加自由金属离子降低的 Nernst 修正 ${fmt(c.correction, 3)} V；加入顺序影响本次有效配位记录。`;
      },
    },
    {
      id: 'el-report-evidence', label: '哪项最符合本实验的结构—性质—反应—现象—检验证据链', type: 'select',
      options: [
        { value: 'multi', label: '用计量/电势作理论预测，再以气体、颜色、沉淀和电势多种证据交叉核对，并注明过量与操作条件' },
        { value: 'single', label: '只要出现一种特征颜色，就能排除其他因素并确认全部产物和产量' },
        { value: 'rate', label: '催化剂和表面状态会改变理论产量，因此无需区分速率与化学计量' },
      ],
      expected: 'multi', category: 'interpretation',
      explanation: (v) => `本次证据链包括 ${(METALS[v.elMetal] || METALS.na).name} 的电子守恒与焰色、CO₂ 两阶段沉淀、NH₄Cl 白烟、卤素电势与限量、以及配位颜色和自由离子电势；每项证据都有适用边界。`,
    },
  ],
  operate(values, stageId, operation, payload) {
    const v = { ...values };
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'el-weigh-metal':
        v.elMetalWeighed = true; v.elPolished = false; v.elMetalLoaded = false; v.elWaterReacted = false;
        message = `天平稳定读数为 ${fmt(v.elMetalMass, 3)} g；把同一份金属打磨后转入反应烧杯。`;
        break;
      case 'el-polish-metal':
        if (!v.elMetalWeighed) { message = '先把独立金属样品放到天平上称量。'; break; }
        v.elPolished = true; message = '已称量金属的表面打磨完成，氧化膜与覆盖物对水接触的影响已减小。'; break;
      case 'el-add-water': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '反应烧杯还是空的，请从蒸馏水瓶实际量取。'; break; }
        v.elWaterLoaded = ml; v.elWaterReacted = false; v.elHydrogenCollected = false;
        message = `空烧杯已加入 ${fmt(ml, 1)} mL 蒸馏水，还需装入已称量金属。`;
        break;
      }
      case 'el-load-metal':
        if (!v.elMetalWeighed) { message = '先称量独立金属样品。'; break; }
        if (!v.elWaterLoaded) { message = '先向量取蒸馏水，金属不能放进预想的烧杯。'; break; }
        v.elMetalLoaded = true; v.elWaterReacted = false; v.elHydrogenCollected = false;
        message = '已把称量并处理过的同一份金属放入反应烧杯。';
        break;
      case 'el-react-water': {
        if (!v.elMetalLoaded || !v.elWaterLoaded) { message = '反应烧杯还缺金属或蒸馏水，不能凭空产气。'; break; }
        const metal = METALS[v.elMetal] || METALS.na;
        const theory = hydrogenTheory(v);
        v.elH2Theoretical = theory; v.elH2Measured = null; v.elWaterReacted = true;
        v.elHydrogenCollected = false; v.elGasTested = false;
        message = `${metal.name} 与水反应并出现气泡，理论 H₂ ${fmt(theory, 3)} mmol；还需连接集气管实际收集。`;
        break;
      }
      case 'el-collect-hydrogen': {
        if (!v.elWaterReacted) { message = '尚未进行金属—水反应，没有可收集的气体。'; break; }
        const metal = METALS[v.elMetal] || METALS.na;
        const efficiency = v.elPolished ? 0.98 : metal.unpolishedYield;
        v.elH2Measured = v.elH2Theoretical * efficiency;
        v.elHydrogenCollected = true; v.elGasTested = false;
        message = `实际收集 H₂ ${fmt(v.elH2Measured, 3)} mmol。${v.elPolished ? '表面已处理，仅有少量收集损失。' : '未打磨使反应不完全并增加收集损失。'}`;
        break;
      }
      case 'el-test-hydrogen':
        if (v.elHydrogenCollected) { v.elGasTested = true; message = '微量收集气体呈现氢气检验特征，结合水反应和电子守恒确认 H₂。'; }
        else message = '空集气管不能检验；先反应并实际集气。';
        break;
      case 'el-clean-wire':
        v.elWireCleaned = true; v.elFlameSampleLoaded = false; v.elFlameTested = false; v.elFlameColor = '';
        message = '金属丝已清洗并灼烧至无色，还需蘸取反应后样品。'; break;
      case 'el-load-flame-sample':
        if (!v.elWaterReacted) { message = '还没有反应后样品可供蘸取。'; break; }
        v.elFlameSampleLoaded = true; v.elFlameTested = false; v.elFlameColor = '';
        message = '金属丝已实际蘸取反应后样品，可以送入火焰。'; break;
      case 'el-test-flame': {
        if (!v.elFlameSampleLoaded) { message = '金属丝上没有样品，先蘸取再灼烧。'; break; }
        const metal = METALS[v.elMetal] || METALS.na;
        v.elFlameTested = true;
        v.elFlameColor = !v.elWireCleaned && v.elMetal === 'ca' ? '黄色背景中见砖红色（钠污染）' : metal.flame;
        message = `焰色记录：${v.elFlameColor}。焰色提供元素辅助证据，不能单独给出产氢量。`;
        break;
      }
      case 'el-load-limewater': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空检验管里还没有石灰水，请从独立试剂瓶量取。'; break; }
        v.elLimewaterLoaded = true; v.elCo2Added = false;
        message = `检验管已加入 ${fmt(ml, 1)} mL 石灰水（含 1.00 mmol Ca(OH)₂），还需连接 CO₂ 气路。`;
        break;
      }
      case 'el-connect-co2':
        if (!v.elLimewaterLoaded) { message = '先把石灰水加入空检验管，再连接气路。'; break; }
        v.elCo2Connected = true; v.elCo2Added = false;
        message = 'CO₂ 气源导管已接入石灰水检验管，可以受控通气。'; break;
      case 'el-pass-co2': {
        if (!v.elLimewaterLoaded || !v.elCo2Connected) { message = '石灰水或 CO₂ 气路尚未准备好，不能记录两阶段现象。'; break; }
        const co2 = num(v.elCo2Mmol, 0.8);
        v.elCaCo3Initial = Math.min(co2, 1);
        v.elCaCo3Final = co2 <= 1 ? co2 : Math.max(0, 2 - co2);
        v.elCo2Added = true;
        const phenomenon = v.elCaCo3Final <= 0.001 ? '先浑浊后澄清' : co2 > 1 ? '先浑浊，继续通入后部分澄清' : '白色浑浊';
        message = `第一阶段生成 CaCO₃ ${fmt(v.elCaCo3Initial, 2)} mmol；最终余 ${fmt(v.elCaCo3Final, 2)} mmol，现象为${phenomenon}。过量 CO₂ 可生成可溶 Ca(HCO₃)₂。`;
        break;
      }
      case 'el-load-ammonia-rod':
        v.elAmmoniaRodLoaded = true; v.elAmmoniaTested = false;
        message = '第一根玻璃棒已蘸取 NH₃ 源，另一根还需蘸取 HCl。'; break;
      case 'el-load-hcl-rod':
        v.elHclRodLoaded = true; v.elAmmoniaTested = false;
        message = '第二根玻璃棒已蘸取 HCl 源，可以让两根玻璃棒受控靠近。'; break;
      case 'el-test-ammonia': {
        if (!v.elAmmoniaRodLoaded || !v.elHclRodLoaded) { message = '两根玻璃棒还没有分别蘸取 NH₃ 与 HCl，不会凭空出现白烟。'; break; }
        const efficiency = v.elGasSequence === 'controlled' ? 1 : v.elGasSequence === 'hcl-first' ? 0.82 : 0.70;
        v.elNh4ClMmol = efficiency;
        v.elAmmoniaTested = true;
        message = v.elGasSequence === 'controlled'
          ? '两种气体受控相遇，产生明显 NH₄Cl 白色固体微粒，记录 1.00 mmol。'
          : `可见白烟但定量记录仅 ${fmt(v.elNh4ClMmol, 2)} mmol；${v.elGasSequence === 'hcl-first' ? '酸雾与 HCl 损失干扰判断。' : 'NH₃ 预先逸出造成反应物损失。'}`;
        break;
      }
      case 'el-load-h2o2': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '气体发生器还是空的，请从 H₂O₂ 试剂瓶实际量取。'; break; }
        v.elH2o2Loaded = ml; v.elOxygenGenerated = false; v.elOxygenCollected = false;
        message = `发生器已加入含 2.00 mmol H₂O₂ 的 ${fmt(ml, 1)} mL 溶液；催化剂需另取。`;
        break;
      }
      case 'el-add-catalyst':
        if (!v.elH2o2Loaded) { message = '先向量取 H₂O₂，再决定是否加入 MnO₂。'; break; }
        v.elCatalystLoaded = true; v.elOxygenGenerated = false; v.elOxygenCollected = false;
        message = '少量 MnO₂ 已从独立样品瓶加入发生器。'; break;
      case 'el-assemble-oxygen':
        if (!v.elH2o2Loaded) { message = '空发生器不能直接集气，先加入 H₂O₂。'; break; }
        v.elOxygenAssembled = true; v.elOxygenCollected = false;
        message = '发生器与空集气瓶已连接，可以开始分解并集气。'; break;
      case 'el-generate-oxygen':
        if (!v.elH2o2Loaded || !v.elOxygenAssembled) { message = 'H₂O₂ 或集气装置尚未准备好。'; break; }
        if (v.elCatalyst === 'mno2' && !v.elCatalystLoaded) { message = '选择了 MnO₂ 催化，但还没有从样品瓶实际加入。'; break; }
        v.elO2Theoretical = 1.00;
        v.elO2Measured = null;
        v.elOxygenGenerated = true; v.elOxygenCollected = false; v.elOxygenTested = false;
        message = 'H₂O₂ 已开始分解，理论 O₂ 为 1.00 mmol；还需把气体收集到集气瓶。';
        break;
      case 'el-collect-oxygen':
        if (!v.elOxygenGenerated) { message = '尚未分解 H₂O₂，空集气瓶里没有生成的 O₂。'; break; }
        v.elO2Measured = v.elCatalyst === 'mno2' ? 0.98 : 0.18;
        v.elOxygenCollected = true; v.elOxygenTested = false;
        message = `本次短时实际收集 ${fmt(v.elO2Measured, 2)} mmol O₂。催化剂不改变理论量。`;
        break;
      case 'el-test-oxygen':
        if (v.elOxygenCollected) {
          v.elOxygenTested = true;
          message = v.elO2Measured >= 0.5 ? '带火星木条复燃，支持气体为 O₂。' : '短时气体量不足，木条未明显复燃；不能据此把理论产量改为零。';
        } else message = '空集气瓶不能检验；先分解并实际收集 O₂。';
        break;
      case 'el-load-halide': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空分液试管里还没有卤离子溶液。'; break; }
        v.elHalideLoaded = true; v.elHalogenMixed = false; v.elHalogenObserved = false;
        message = `已加入 ${fmt(ml, 1)} mL 卤离子溶液（1.00 mmol），氧化剂需另取。`;
        break;
      }
      case 'el-measure-oxidant': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空量筒里没有卤素氧化剂，请从独立试剂瓶量取。'; break; }
        v.elOxidantCylinderMl = ml;
        v.elOxidantMmol = ml * 0.1;
        v.elOxidantLoaded = false; v.elHalogenMixed = false; v.elHalogenObserved = false;
        message = `实际量取 ${fmt(ml, 2)} mL 氧化剂，即 ${fmt(v.elOxidantMmol, 3)} mmol；还需转入分液试管。`;
        break;
      }
      case 'el-add-oxidant': {
        const ml = transferredMl(payload);
        if (ml <= 0 || v.elOxidantCylinderMl <= 0) { message = '氧化剂量筒是空的，先实际量取。'; break; }
        if (!v.elHalideLoaded) { message = '先把卤离子溶液加入空分液试管。'; break; }
        v.elOxidantCylinderMl = Math.max(0, v.elOxidantCylinderMl - ml);
        v.elOxidantLoaded = true; v.elHalogenMixed = false; v.elHalogenObserved = false;
        message = '氧化剂已转入卤离子试管，还需加入独立有机萃取剂并振荡。';
        break;
      }
      case 'el-add-organic': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '请从独立有机溶剂瓶实际加入萃取剂。'; break; }
        v.elOrganicLoaded = true; v.elHalogenMixed = false; v.elHalogenObserved = false;
        message = `已加入 ${fmt(ml, 1)} mL 有机萃取剂，可以塞住试管振荡。`;
        break;
      }
      case 'el-mix-halogens': {
        if (!v.elHalideLoaded || !v.elOxidantLoaded || !v.elOrganicLoaded) { message = '分液试管还缺卤离子、氧化剂或有机萃取剂。'; break; }
        const result = halogenResult(v);
        v.elHalogenProductMmol = result.product; v.elHalogenCellPotential = result.potential;
        v.elHalogenMixed = true; v.elHalogenObserved = false; v.elHalogenColor = '';
        message = result.potential > 0
          ? `两相已振荡混合，E°cell=${fmt(result.potential, 2)} V；理论生成 ${result.pair.product} ${fmt(result.product, 3)} mmol。`
          : `两相已振荡混合，E°cell=${fmt(result.potential, 2)} V，所写方向不利；仍可记录无新产物。`;
        break;
      }
      case 'el-observe-halogen': {
        if (!v.elHalogenMixed) { message = '尚未混合卤素反应物，没有本次颜色记录。'; break; }
        const result = halogenResult(v);
        v.elHalogenObserved = true;
        v.elHalogenColor = result.potential <= 0 ? '保持原色，无新卤素特征色' : result.excess > 0.35 ? `${result.pair.color}，但过量 ${result.pair.oxidant} 干扰比色` : result.pair.color;
        message = `现象记录：${v.elHalogenColor}。理论产物 ${fmt(result.product, 3)} mmol。`;
        break;
      }
      case 'el-load-metal-solution': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空试管里还没有金属盐溶液，请从独立试剂瓶量取。'; break; }
        v.elMetalSolutionLoaded = true; v.elLigandAdded = false; v.elComplexMixed = false;
        v.elComplexObserved = false; v.elRedoxRecorded = false; v.elRedoxPotential = null;
        message = `已加入 ${fmt(ml, 1)} mL 金属盐溶液（0.100 mmol 金属离子），配体需另取。`;
        break;
      }
      case 'el-measure-ligand': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空移液管里没有配体，请从独立配体瓶实际量取。'; break; }
        if (!v.elMetalSolutionLoaded) { message = '先把金属盐溶液加入空试管。'; break; }
        v.elLigandCylinderMl = ml; v.elLigandMl = ml;
        v.elLigandAdded = false; v.elComplexMixed = false; v.elComplexObserved = false;
        message = `实际量取配体 ${fmt(ml, 2)} mL，还需按所选顺序加入金属盐。`;
        break;
      }
      case 'el-add-ligand': {
        const ml = transferredMl(payload);
        if (ml <= 0 || v.elLigandCylinderMl <= 0) { message = '配体移液管是空的，先实际量取。'; break; }
        v.elLigandCylinderMl = Math.max(0, v.elLigandCylinderMl - ml);
        v.elLigandMl = ml;
        const result = complexResult(v);
        v.elLigandAdded = true; v.elComplexRatio = result.ratio; v.elComplexFraction = result.fraction; v.elComplexColor = result.color;
        v.elComplexMixed = false; v.elComplexObserved = false; v.elRedoxRecorded = false; v.elRedoxPotential = null;
        message = `已实际加入 ${fmt(result.ligandMmol, 3)} mmol 配体，配体/金属=${fmt(result.ratio, 2)}；还需振荡混匀。${v.elAdditionOrder === 'reverse' ? '反向快速加入造成局部过量，本次有效配位记录降低。' : ''}`;
        break;
      }
      case 'el-mix-complex':
        if (!v.elLigandAdded) { message = '还没有把配体加入金属盐，不能空管振荡出配位现象。'; break; }
        v.elComplexMixed = true; v.elComplexObserved = false; v.elRedoxRecorded = false;
        message = `配位体系已振荡混匀：${complexResult(v).color}。`;
        break;
      case 'el-observe-complex':
        if (v.elComplexMixed) { v.elComplexObserved = true; message = `已记录配位证据：${complexResult(v).color}。颜色需与配位比和加入顺序共同解释。`; }
        else message = '尚未加入配体并混匀，不能记录本次配位现象。';
        break;
      case 'el-insert-electrodes':
        if (!v.elComplexMixed) { message = '先完成配体加入和混匀，再插入电极。'; break; }
        v.elElectrodesInserted = true; v.elRedoxRecorded = false; v.elRedoxPotential = null;
        message = '洁净电极已插入配位后的溶液，可以连接电位计读数。'; break;
      case 'el-record-redox': {
        if (!v.elComplexMixed || !v.elElectrodesInserted) { message = '尚未完成配位或插入电极，不能记录“配位后”电势。'; break; }
        const result = complexResult(v);
        v.elRedoxPotential = result.potential; v.elRedoxRecorded = true;
        message = `表观氧化还原电势记录为 ${fmt(result.potential, 3)} V；配位使自由金属离子降低，修正 ${fmt(result.correction, 3)} V。`;
        break;
      }
      default: message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: elementsInstrument,
  scores: {
    operation: (v) => clamp(Math.round(100
      - (v.elPolished ? 0 : 12)
      - (v.elWireCleaned ? 0 : 7)
      - (v.elGasSequence === 'controlled' ? 0 : 8)
      - (v.elCatalyst === 'mno2' ? 0 : 4)
      - (v.elAdditionOrder === 'dropwise' ? 0 : 10)
      - (v.elHalogenObserved ? 0 : 6)
      - (v.elComplexObserved ? 0 : 6)), 0, 100),
    data: (v) => {
      const theory = hydrogenTheory(v);
      const hydrogenLoss = Number.isFinite(v.elH2Measured) && theory > 0 ? Math.max(0, 1 - v.elH2Measured / theory) : 1;
      const hydrogenPenalty = Math.min(18, hydrogenLoss * 30);
      const flamePenalty = v.elWireCleaned ? 0 : 8;
      const gasPenalty = (v.elGasSequence === 'controlled' ? 0 : 7) + (v.elCatalyst === 'mno2' ? 0 : 8) + (num(v.elCo2Mmol) >= 2 ? 5 : 0);
      const halogen = halogenResult(v);
      const halogenPenalty = halogen.excess > 0.35 ? 6 : 0;
      const complex = complexResult(v);
      const complexPenalty = Math.min(18, Math.abs(complex.ratio - complex.requiredRatio) / complex.requiredRatio * 12) + (v.elAdditionOrder === 'dropwise' ? 0 : 7);
      return clamp(Math.round(100 - hydrogenPenalty - flamePenalty - gasPenalty - halogenPenalty - complexPenalty), 0, 100);
    },
  },
};
