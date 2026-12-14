const range = (key, label, min, max, step, unit = '') => ({ type: 'range', key, label, min, max, step, unit });

export const PHASE_LESSONS = [
  {
    id: 'phase-equilibrium', module: 'phase', model: 'vapor', visualMode: 'chart', lensKeys: ['micro', 'thermo'], duration: 12,
    title: '相变、蒸气压与相平衡', subtitle: '从分子出入液面到水的相图',
    prerequisites: ['ideal-gas'], tags: ['蒸气压', '相平衡', '相图'],
    question: '密闭容器里的液体看起来不再蒸发时，分子真的停下来了吗？',
    concept: '蒸发与冷凝始终同时进行，达到相平衡时两者速率相等。饱和蒸气压由物质和温度决定；沸腾、凝固和相图则把温度、压力与各相的稳定性联系起来。',
    equation: 'ln(p₂/p₁) = −ΔHvap/R × (1/T₂ − 1/T₁)',
    task: '改变温度与外界压力，比较水的饱和蒸气压、预计沸点和当前稳定相，并观察气液平衡线。',
    modelNote: '模型用 Antoine 方程估算 0—120 ℃ 水的饱和蒸气压，外压等于饱和蒸气压时判为气液平衡。它不描述固相、过冷、临界现象和成核过程，也不代替本章自由实验台的实测数据。',
    defaults: { temperature: 80, externalPressure: 101.3 },
    controls: [
      range('temperature', '温度', 0, 120, 1, '℃'),
      range('externalPressure', '外界压力', 0.6, 220, 0.1, 'kPa'),
    ],
    prediction: {
      prompt: '20 ℃ 时水的饱和蒸气压约为 2.34 kPa。若把外压缓慢降到 2.34 kPa，水会怎样？',
      options: ['开始沸腾', '立即凝固', '蒸气压变为零'], answer: 0,
      why: '液体蒸气压等于外界压力时发生沸腾，因此减压可以使水在远低于 100 ℃ 时沸腾；是否凝固要看固液平衡，不能由沸腾直接判断。',
    },
    lenses: {
      micro: '液体表面能量较高的分子可以逸出，蒸气分子也会返回液面；平衡是双向过程速率相等，不是分子运动停止。',
      thermo: '蒸气压随温度升高而增大，相变伴随能量转移；Clapeyron–Clausius 方程在温差不太大、摩尔汽化焓近似不变时连接两态。',
    },
    learning: { objectives: [], sections: [], example: {}, pitfalls: [] },
    practice: [],
    reflection: {
      skill: '气液动态平衡',
      prompt: '恒温密闭容器中有水和水蒸气，已经达到平衡。把活塞向上拉、体积增大后，最终饱和蒸气压怎样变化？',
      options: ['保持不变，水继续蒸发以恢复平衡', '随体积同比例减小', '永远变为零'],
      answer: 0,
      why: '只要温度不变且仍有液相存在，最终气液两相平衡时的饱和蒸气压不变。体积增大先使蒸气变稀，随后净蒸发补充蒸气。',
      misconceptions: {
        1: '这里不能把定量理想气体的等温关系直接套到可继续蒸发的气液共存体系。',
        2: '平衡不是蒸气消失，而是蒸发和冷凝仍在进行且速率相等。',
      },
    },
  },
];
