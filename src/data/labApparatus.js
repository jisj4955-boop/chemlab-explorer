/**
 * 通用实验台的器材清单：每个阶段给出一组真实器材，每个操作归属于其中一件器材。
 * 台面初始为空，器材要从架上摆上去；选中台面上的器材后，右侧才出现它能做的操作。
 */
const APPARATUS = {
  'gases::balance': [
    { id: 'balance', kind: 'balance', name: '电子天平（0.0001 g）', short: '电子天平', note: '先放空称量舟去皮，再称样品。', operations: ['tare', 'weigh'] },
  ],
  'gases::preparation': [
    { id: 'reactor', kind: 'tube', name: '空反应发生器（试管＋单孔塞导管）', short: '反应发生器', note: '先微热查气密性，再连接空的集气装置。', operations: ['check-airtight', 'connect'] },
    { id: 'trough', kind: 'trough', name: '空水槽＋集气量筒', short: '水槽集气筒', note: '先用洗瓶润洗，再从蒸馏水瓶装水排气。', operations: ['rinse'] },
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '拖到空水槽建立连接，按住倾倒并由你决定松手。', operations: ['fill-water'] },
  ],
  'gases::reaction': [
    { id: 'balance', kind: 'balance', name: '已称样品的电子天平', short: '样品天平', note: '用药匙把称好的镁样分三次转入空反应器。', operations: [] },
    { id: 'cylinder', kind: 'cylinder', name: '空 50 mL 量筒', short: '空量筒', note: '先从盐酸瓶量取，再把量筒中的酸全部转入反应器。', operations: ['add-acid'] },
    { id: 'acid', kind: 'bottle', reagent: true, name: '稀盐酸试剂瓶', short: '稀盐酸', note: '先设定浓度，再拖瓶到量筒建立倾倒连接。', operations: ['acid-concentration', 'measure-acid'] },
    { id: 'reactor', kind: 'tube', name: '空反应发生器', short: '反应发生器', note: '先转镁、再倒酸，用玻璃棒搅拌反应并等待集气。', operations: ['transfer-mg', 'react'] },
    { id: 'trough', kind: 'trough', name: '已装水的集气装置', short: '集气装置', note: '把反应器与集气装置接上，等气泡和液面稳定。', operations: ['collect-gas'] },
  ],
  'gases::readings': [
    { id: 'gauge', kind: 'box', name: '温度计＋气压计', short: '温压计', note: '仪表显示 298.15 K、101.325 kPa；自己抄入读数再记录。', operations: ['gas-temperature', 'gas-pressure', 'read-conditions'] },
    { id: 'trough', kind: 'trough', name: '集气量筒', short: '集气量筒', note: '液面相平后平视读体积；平行组要重新取样、量酸、反应和集气。', operations: ['gas-first-volume', 'read-volume', 'parallel-collect', 'gas-second-volume', 'parallel-trial'] },
    { id: 'balance', kind: 'balance', name: '电子天平与空称量纸', short: '平行组天平', note: '重新取同等质量镁样，再转入反应器。', operations: ['parallel-sample'] },
    { id: 'acid', kind: 'bottle', reagent: true, name: '稀盐酸试剂瓶', short: '平行组盐酸', note: '平行组重新量取同样浓度和体积的盐酸。', operations: ['parallel-measure-acid'] },
    { id: 'cylinder', kind: 'cylinder', name: '空量筒', short: '平行组量筒', note: '量好酸以后全部转入反应器。', operations: ['parallel-add-acid'] },
    { id: 'reactor', kind: 'tube', name: '空反应发生器', short: '平行组反应器', note: '重新装样、加酸、搅拌反应，再连接集气。', operations: ['parallel-transfer', 'parallel-react'] },
  ],

  'phase::phase-surface': [
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '先倒入专用量筒，自己读准约 25 mL。', operations: ['ph-measure-water'] },
    { id: 'ethanol', kind: 'bottle', reagent: true, name: '乙醇试剂瓶', short: '乙醇', note: '用另一支量筒量取约 25 mL，远离明火。', operations: ['ph-measure-ethanol'] },
    { id: 'water-cylinder', kind: 'cylinder', name: '空量筒（水用）', short: '水量筒', note: '从试剂瓶取水，视线与弯月面底部齐平。', operations: ['ph-fill-water-cell'] },
    { id: 'ethanol-cylinder', kind: 'cylinder', name: '空量筒（乙醇用）', short: '乙醇量筒', note: '与水用量筒分开，避免互相污染。', operations: ['ph-fill-ethanol-cell'] },
    { id: 'water-cell', kind: 'tube', name: '空水样管', short: '水样管', note: '自己倒入量好的水，再插毛细管读高。', operations: ['ph-insert-water-capillary'] },
    { id: 'ethanol-cell', kind: 'tube', name: '空乙醇样管', short: '乙醇样管', note: '自己倒入量好的乙醇，使用另一根毛细管。', operations: ['ph-insert-ethanol-capillary'] },
    { id: 'capillaries', kind: 'rack', name: '两根毛细管（内半径 0.300 mm）', short: '毛细管', note: '先冲洗干燥，再分别插入水和乙醇。', operations: ['ph-clean-capillaries'] },
    { id: 'ruler', kind: 'box', name: '毫米直尺与计算记录板', short: '直尺', note: '视线与弯月面底部齐平，逐根读高再计算。', operations: ['ph-read-water-height', 'ph-read-ethanol-height', 'ph-calculate-surface'] },
  ],
  'phase::phase-vapor': [
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '先向量筒倒约 30 mL，自己读数。', operations: ['ph-measure-vapor-water'] },
    { id: 'vapor-cylinder', kind: 'cylinder', name: '空量筒', short: '量筒', note: '量好的水再由你转入耐压内管。', operations: ['ph-fill-vapor-cell'] },
    { id: 'vapor-cell', kind: 'bath', name: '空耐压内管＋加热水浴', short: '蒸气压装置', note: '先装水再密封；每一档都要加热并等待气液平衡。', operations: ['ph-select-vapor-temperature', 'ph-heat-vapor-cell'] },
    { id: 'stopper', kind: 'tube', name: '密封塞与导管', short: '密封塞', note: '把密封塞拖到内管上完成密闭。', operations: ['ph-seal-vapor-cell'] },
    { id: 'manometer', kind: 'box', name: '压力计与温度显示器', short: '压力计', note: '先接压力计，再逐档读取温度与蒸气压。', operations: ['ph-connect-vapor-gauge', 'ph-read-vapor-pressure'] },
  ],
  'phase::phase-boiling': [
    { id: 'calc', kind: 'box', name: 'Clausius–Clapeyron 拟合台', short: '拟合台', note: '只用阶段 2 自己的五组数据拟合 ΔHvap。', operations: ['ph-fit-vapor-enthalpy'] },
    { id: 'boiling-water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '先在空量筒里量取约 40 mL。', operations: ['ph-measure-boiling-water'] },
    { id: 'boiling-cylinder', kind: 'cylinder', name: '空量筒', short: '量筒', note: '读好体积后，再把水倒进空沸腾瓶。', operations: ['ph-fill-boiling-cell'] },
    { id: 'boil-cell', kind: 'flask', name: '空减压沸腾瓶', short: '沸腾瓶', note: '台面取出时不含水；自己装水、抽气、加热并读沸点。', operations: ['ph-heat-reduced-boiling', 'ph-read-reduced-boiling'] },
    { id: 'pump', kind: 'box', name: '手动真空泵（80／50／30 kPa）', short: '真空泵', note: '每换一档都重新拖到已装水的沸腾瓶上抽气。', operations: ['ph-select-boiling-pressure', 'ph-pump-to-pressure'] },
  ],
  'phase::phase-supercool': [
    { id: 'freeze-water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '先在空量筒中量取 20.0 mL。', operations: ['ph-measure-freeze-water'] },
    { id: 'freeze-cylinder', kind: 'cylinder', name: '空量筒', short: '量筒', note: '量好以后自己转入洁净凝固管。', operations: ['ph-fill-freeze-tube'] },
    { id: 'freeze-tube', kind: 'tube', name: '空洁净凝固管', short: '凝固管', note: '自己装水，过冷后投冰晶并跟踪温度曲线。', operations: ['ph-cool-supercooled-water', 'ph-seed-ice-crystal', 'ph-track-freezing-curve', 'ph-select-freezing-reading', 'ph-record-freezing-result', 'ph-select-triple-point'] },
    { id: 'cold-bath', kind: 'bath', name: '冰盐浴', short: '冰盐浴', note: '把装水的凝固管拖入浴中，保持静止避免提前成核。', operations: ['ph-place-freeze-bath'] },
    { id: 'ice', kind: 'dish', reagent: true, name: '洁净冰晶', short: '冰晶', note: '过冷读数完成后，用药匙取一小份投入凝固管。', operations: [] },
  ],

  'solutions::sol-weigh': [
    { id: 'balance', kind: 'balance', name: '电子天平（0.0001 g）', short: '电子天平', note: '差减法：先称瓶＋样，倾出后再称瓶＋残余。', operations: ['check-level', 'weigh-bottle', 'weigh-residual'] },
    { id: 'bottle', kind: 'bottle', reagent: true, name: '称量瓶（白色粉末样品）', short: '称量瓶', note: '瓶口靠烧杯壁缓缓倾出，不要洒。', operations: ['pour-sample'] },
    { id: 'beaker', kind: 'beaker', name: '空烧杯', short: '空烧杯', note: '接收从称量瓶转出的第一份样品。', operations: [] },
  ],
  'solutions::sol-flask': [
    { id: 'beaker', kind: 'beaker', name: '空烧杯＋玻璃棒', short: '空烧杯', note: '台面取出时不含液体；先加水溶解第一份样品。', operations: ['dissolve-sample', 'wash-beaker'] },
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '溶解、洗涤和定容都从这瓶取水。', operations: ['add-dissolve-water', 'rinse-beaker', 'fill-to-near'] },
    { id: 'flask', kind: 'volumetric', name: '空 250.0 mL 容量瓶', short: '空容量瓶', note: '引流转移、加水到离刻度 1~2 cm、盖塞颠倒摇匀。', operations: ['sol-rinse-choice', 'sol-meniscus-mode', 'transfer-to-flask', 'invert-mix'] },
    { id: 'dropper', kind: 'dropper', name: '胶头滴管', short: '胶头滴管', note: '最后一两毫升用滴管逐滴加到刻度线。', operations: ['dropper-to-line'] },
  ],
  'solutions::sol-freeze': [
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '先在空量筒中量取约 50.00 mL。', operations: ['measure-freeze-water'] },
    { id: 'cylinder', kind: 'cylinder', name: '空 50 mL 量筒', short: '空量筒', note: '量好的水再由你全部转入凝固点管。', operations: ['charge-water'] },
    { id: 'bath', kind: 'bath', name: '空凝固点管＋冰水浴', short: '空凝固点管', note: '台面取出时不含水；装水、测纯水后，再加入同批平行样。', operations: ['add-sample', 'dissolve-freeze-sample'] },
    { id: 'freeze-sample', kind: 'bottle', reagent: true, name: '同批白色粉末平行样', short: '平行样品', note: '另取同批样品作凝固点测定，不把已配成溶液的第一份样品凭空拿回来。', operations: [] },
    { id: 'thermo', kind: 'thermometer', name: '温度计（0.1 ℃）', short: '温度计', note: '先测纯水凝固点，再测溶液，读数方式自己选。', operations: ['sol-freeze-reading', 'measure-pure-fp', 'measure-solution-fp'] },
  ],
  'solutions::sol-verify': [
    { id: 'flask', kind: 'volumetric', reagent: true, name: '阶段 2 配好的标准溶液', short: '标准溶液', note: '这是你前面亲手配好的溶液，先移入空移液管。', operations: ['fill-pipette'] },
    { id: 'pipette', kind: 'pipette', name: '空 25.00 mL 移液管', short: '空移液管', note: '先从容量瓶吸取溶液，再放入蒸发皿。', operations: ['pipette-aliquot'] },
    { id: 'dish', kind: 'dish', name: '空蒸发皿＋水浴', short: '空蒸发皿', note: '接收 25.00 mL 溶液，水浴蒸干并冷却。', operations: ['evaporate-sample'] },
    { id: 'balance', kind: 'balance', name: '电子天平', short: '电子天平', note: '蒸干、冷却后把蒸发皿放到天平上称残渣。', operations: ['evaporate-weigh'] },
  ],

  'thermo::thermo-calibration': [
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '先向量筒倒约 100 mL，自己读数。', operations: ['measure-calibration-water'] },
    { id: 'cylinder', kind: 'cylinder', name: '空 100 mL 量筒', short: '空量筒', note: '量好的水全部转入空量热计。', operations: ['charge-calorimeter'] },
    { id: 'calorimeter', kind: 'calorimeter', name: '空量热计（带加热电阻）', short: '空量热计', note: '先装水，再通电加热并记录 U、I、t 与初末温。', operations: ['run-calibration'] },
    { id: 'logger', kind: 'box', name: '数据采集与处理', short: '数据采集', note: '热损失怎么校正由你选，结果会带进后面计算。', operations: ['thermo-calibration-correction'] },
  ],
  'thermo::thermo-reaction': [
    { id: 'x-solution', kind: 'bottle', reagent: true, name: 'X 溶液试剂瓶', short: 'X 溶液', note: '独立量取约 50 mL。', operations: ['measure-x'] },
    { id: 'y-solution', kind: 'bottle', reagent: true, name: 'Y 溶液试剂瓶', short: 'Y 溶液', note: '用另一支量筒独立量取约 50 mL。', operations: ['measure-y'] },
    { id: 'x-cylinder', kind: 'cylinder', name: '空量筒（X 用）', short: 'X 量筒', note: '量好的 X 溶液全部倒入量热计。', operations: ['add-x'] },
    { id: 'y-cylinder', kind: 'cylinder', name: '空量筒（Y 用）', short: 'Y 量筒', note: '量好的 Y 溶液全部倒入量热计。', operations: ['add-y'] },
    { id: 'calorimeter', kind: 'calorimeter', name: '空量热计', short: '空量热计', note: '两种反应液都倒入后，亲手搅拌并采集温度。', operations: ['mix-reactants', 'collect-thermogram'] },
    { id: 'logger', kind: 'box', name: '数据采集与处理', short: '数据采集', note: '反应段的热损失校正方式。', operations: ['thermo-reaction-correction'] },
  ],
  'thermo::thermo-pack': [
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '称水时直接加入空杯；量水时先加入空量筒。', operations: ['thermo-pack-water', 'add-pack-water', 'measure-pack-water'] },
    { id: 'cylinder', kind: 'cylinder', name: '空 100 mL 量筒', short: '空量筒', note: '量筒取水法中，量好后全部倒入杯中。', operations: ['charge-pack-water'] },
    { id: 'cup', kind: 'calorimeter', name: '空量热杯', short: '空量热杯', note: '取水、转盐、搅拌和测温都在这里做；下一组先倒空。', operations: ['transfer-pack-salt', 'dissolve-salt', 'read-pack-temperature', 'empty-pack-cup'] },
    { id: 'salt', kind: 'bottle', reagent: true, name: '独立盐样品瓶', short: '盐样品', note: '冷敷用 NH₄NO₃，热敷用 CaCl₂；用药匙取样。', operations: ['thermo-pack-salt'] },
    { id: 'balance', kind: 'balance', name: '台秤（0.1 g）', short: '台秤', note: '先输入准备称取的质量，再亲手取盐和称水。', operations: ['thermo-pack-mass', 'weigh-pack-water', 'weigh-pack-salt'] },
    { id: 'waste', kind: 'beaker', name: '空废液杯', short: '废液杯', note: '每一组读完温度后，把旧溶液倒到这里再配下一组。', operations: [] },
  ],
  'thermo::thermo-analysis': [
    { id: 'logger', kind: 'box', name: '数据整理台', short: '数据整理', note: '检查称量、物质的量、热容与 ΔT 是否齐全。', operations: ['prepare-analysis'] },
  ],

  'equilibrium::eq-color': [
    { id: 'rack', kind: 'rack', reagent: true, name: '四瓶独立 FeSCN²⁺ 标准液', short: '标准液', note: '选编号后，从对应标准液移约 3 mL 到空比色皿。', operations: ['standard-index', 'load-standard'] },
    { id: 'cuvette', kind: 'cuvette', name: '空比色皿', short: '空比色皿', note: '自己装标准液；润洗、擦外壁和装液分开完成。', operations: ['cuvette-care', 'measure-standard', 'empty-cuvette'] },
    { id: 'spectro', kind: 'spectrometer', name: '分光光度计', short: '分光光度计', note: '装好当前标准液后再测吸光度。', operations: [] },
    { id: 'waste', kind: 'beaker', name: '空废液杯', short: '废液杯', note: '每测完一个标准点，倒空比色皿再装下一种。', operations: [] },
  ],
  'equilibrium::eq-mix': [
    { id: 'fe-solution', kind: 'bottle', reagent: true, name: '0.00200 mol/L Fe(NO₃)₃ 试剂瓶', short: 'Fe(NO₃)₃', note: '用专用量筒量取约 5.00 mL。', operations: ['measure-fe'] },
    { id: 'scn-solution', kind: 'bottle', reagent: true, name: '0.00200 mol/L KSCN 试剂瓶', short: 'KSCN', note: '用另一支量筒量取约 5.00 mL。', operations: ['measure-scn'] },
    { id: 'fe-cylinder', kind: 'cylinder', name: '空量筒（Fe³⁺ 用）', short: 'Fe³⁺ 量筒', note: '量好后全部倒入空混合管。', operations: ['add-fe'] },
    { id: 'scn-cylinder', kind: 'cylinder', name: '空量筒（SCN⁻ 用）', short: 'SCN⁻ 量筒', note: '量好后全部倒入空混合管。', operations: ['add-scn'] },
    { id: 'tube', kind: 'tube', name: '空混合试管', short: '空混合管', note: '两种溶液都真实倒入后，再用玻璃棒混合。', operations: ['mix-solutions'] },
    { id: 'spectro', kind: 'spectrometer', name: '分光光度计', short: '分光光度计', note: '什么时候读数由你决定，会影响表观 Kc。', operations: ['mix-wait', 'read-mixture'] },
  ],
  'equilibrium::eq-temp': [
    { id: 'bath', kind: 'bath', name: '恒温水浴', short: '恒温水浴', note: '选温度、选恒温程序，然后执行恒温。', operations: ['eq-temp-select', 'eq-hold', 'equilibrate-sample'] },
    { id: 'spectro', kind: 'spectrometer', name: '分光光度计', short: '分光光度计', note: '读该温度下的平衡吸光度。', operations: ['read-temp'] },
  ],
  'equilibrium::eq-no2': [
    { id: 'bulbs', kind: 'tube', name: '连通双球泡（NO₂）', short: '双球泡', note: '架好后分别记录冰水球和热水球的颜色。', operations: ['no2-setup-baths', 'no2-observe-split'] },
    { id: 'bath', kind: 'bath', name: '冰水／热水浴', short: '冰水热水浴', note: '整体升温或降温后再记一次颜色。', operations: ['no2-whole', 'no2-observe-whole'] },
  ],

  'kinetics::kc-order': [
    { id: 'bath', kind: 'bath', name: '恒温水浴', short: '恒温水浴', note: '恒温控制方式自己选。', operations: ['kc-thermostat'] },
    { id: 'ki', kind: 'bottle', reagent: true, name: '独立 KI 配方液', short: 'KI 溶液', note: '选择本组浓度后，先量取约 5.00 mL。', operations: ['kc-iodide-select', 'kc-measure-iodide'] },
    { id: 'persulfate', kind: 'bottle', reagent: true, name: '独立 K₂S₂O₈ 配方液', short: '过硫酸钾', note: '选择本组浓度后，用另一支量筒量取。', operations: ['kc-persulfate-select', 'kc-measure-persulfate'] },
    { id: 'thio', kind: 'bottle', reagent: true, name: 'Na₂S₂O₃＋淀粉混合液', short: '硫代硫酸钠', note: '每组独立量取 2.00 mL，不能预装在反应管里。', operations: ['kc-measure-thiosulfate'] },
    { id: 'ki-cylinder', kind: 'cylinder', name: '空量筒（KI 用）', short: 'KI 量筒', note: '量好后全部转入反应管。', operations: ['kc-add-iodide'] },
    { id: 's2o8-cylinder', kind: 'cylinder', name: '空量筒（K₂S₂O₈ 用）', short: '过硫酸钾量筒', note: '量好后全部转入反应管。', operations: ['kc-add-persulfate'] },
    { id: 'thio-pipette', kind: 'pipette', name: '空 2.00 mL 移液管', short: '空移液管', note: '接取硫代硫酸钠—淀粉液后全部放出。', operations: ['kc-add-thiosulfate'] },
    { id: 'tube', kind: 'tube', name: '空反应试管', short: '空反应管', note: '三种液体都加入后亲手搅拌；下一组先倒空。', operations: ['kc-start-run', 'kc-reset-tube'] },
    { id: 'timer', kind: 'box', name: '秒表与变蓝读数台', short: '秒表', note: '混合后开始计时，自己记录变蓝时间。', operations: ['kc-collect-run'] },
    { id: 'waste', kind: 'beaker', name: '空废液杯', short: '废液杯', note: '每组记录后倒到这里，再配下一组。', operations: [] },
  ],
  'kinetics::kc-temperature': [
    { id: 'bath', kind: 'bath', name: '恒温水浴', short: '恒温水浴', note: '选一个水浴温度并恒温。', operations: ['kc-temperature-select'] },
    { id: 'ki', kind: 'bottle', reagent: true, name: 'KI 配方液（[I⁻]₀=0.080）', short: 'KI 溶液', note: '每个温度点重新量取约 5.00 mL。', operations: ['kc-temp-measure-iodide'] },
    { id: 'persulfate', kind: 'bottle', reagent: true, name: 'K₂S₂O₈ 配方液（[S₂O₈²⁻]₀=0.040）', short: '过硫酸钾', note: '每个温度点重新量取约 5.00 mL。', operations: ['kc-temp-measure-persulfate'] },
    { id: 'thio', kind: 'bottle', reagent: true, name: 'Na₂S₂O₃＋淀粉混合液', short: '硫代硫酸钠', note: '每个温度点重新量取 2.00 mL。', operations: ['kc-temp-measure-thiosulfate'] },
    { id: 'ki-cylinder', kind: 'cylinder', name: '空 KI 量筒', short: 'KI 量筒', note: '量好后转入反应管。', operations: ['kc-temp-add-iodide'] },
    { id: 's2o8-cylinder', kind: 'cylinder', name: '空过硫酸钾量筒', short: '过硫酸钾量筒', note: '量好后转入反应管。', operations: ['kc-temp-add-persulfate'] },
    { id: 'thio-pipette', kind: 'pipette', name: '空 2.00 mL 移液管', short: '空移液管', note: '接取指示混合液后全部放出。', operations: ['kc-temp-add-thiosulfate'] },
    { id: 'tube', kind: 'tube', name: '空反应试管', short: '空反应管', note: '每个温度点重新配样，上一组先倒空。', operations: ['kc-start-temperature', 'kc-temp-reset-tube'] },
    { id: 'timer', kind: 'box', name: '秒表与变蓝读数台', short: '秒表', note: '恒温并混合后记录变蓝时间。', operations: ['kc-collect-temperature'] },
    { id: 'waste', kind: 'beaker', name: '空废液杯', short: '废液杯', note: '接收上一组反应液。', operations: [] },
  ],
  'kinetics::kc-catalyst': [
    { id: 'ki', kind: 'bottle', reagent: true, name: 'KI 配方液', short: 'KI 溶液', note: '对照和催化组分别重新量取。', operations: ['kc-catalyst-measure-iodide'] },
    { id: 'persulfate', kind: 'bottle', reagent: true, name: 'K₂S₂O₈ 配方液', short: '过硫酸钾', note: '两组使用同一浓度，分别量取。', operations: ['kc-catalyst-measure-persulfate'] },
    { id: 'thio', kind: 'bottle', reagent: true, name: 'Na₂S₂O₃＋淀粉混合液', short: '硫代硫酸钠', note: '两组分别量取 2.00 mL。', operations: ['kc-catalyst-measure-thiosulfate'] },
    { id: 'ki-cylinder', kind: 'cylinder', name: '空 KI 量筒', short: 'KI 量筒', note: '转入当前这一组反应管。', operations: ['kc-catalyst-add-iodide'] },
    { id: 's2o8-cylinder', kind: 'cylinder', name: '空过硫酸钾量筒', short: '过硫酸钾量筒', note: '转入当前这一组反应管。', operations: ['kc-catalyst-add-persulfate'] },
    { id: 'thio-pipette', kind: 'pipette', name: '空 2.00 mL 移液管', short: '空移液管', note: '转入当前这一组反应管。', operations: ['kc-catalyst-add-thiosulfate'] },
    { id: 'tube', kind: 'tube', name: '空反应试管', short: '空反应管', note: '对照和催化组不能共用一杯旧溶液。', operations: ['kc-start-control', 'kc-start-catalyzed', 'kc-catalyst-reset-tube'] },
    { id: 'catalyst', kind: 'dropper', reagent: true, name: '独立 CuSO₄ 溶液滴管', short: 'CuSO₄ 滴管', note: '只在催化组中加 2 滴。', operations: ['kc-add-catalyst'] },
    { id: 'timer', kind: 'box', name: '秒表与变蓝读数台', short: '秒表', note: '分别记录对照和催化组变蓝时间。', operations: ['kc-measure-control', 'kc-measure-catalyzed'] },
    { id: 'waste', kind: 'beaker', name: '空废液杯', short: '废液杯', note: '两组之间先倒空。', operations: [] },
  ],
  'kinetics::kc-predict': [
    { id: 'calc', kind: 'box', name: '计算与预测台', short: '计算台', note: '用你求出的 k 预测新配方的 Δt。', operations: ['kc-predicted-time'] },
    { id: 'ki', kind: 'bottle', reagent: true, name: 'KI 新配方液（[I⁻]₀=0.160）', short: 'KI 新配方', note: '预测后亲手量取新配方。', operations: ['kc-predict-measure-iodide'] },
    { id: 'persulfate', kind: 'bottle', reagent: true, name: 'K₂S₂O₈ 新配方液（[S₂O₈²⁻]₀=0.080）', short: '过硫酸钾新配方', note: '与 KI 分开量取。', operations: ['kc-predict-measure-persulfate'] },
    { id: 'thio', kind: 'bottle', reagent: true, name: 'Na₂S₂O₃＋淀粉混合液', short: '硫代硫酸钠', note: '量取 2.00 mL。', operations: ['kc-predict-measure-thiosulfate'] },
    { id: 'ki-cylinder', kind: 'cylinder', name: '空 KI 量筒', short: 'KI 量筒', note: '量好后转入反应管。', operations: ['kc-predict-add-iodide'] },
    { id: 's2o8-cylinder', kind: 'cylinder', name: '空过硫酸钾量筒', short: '过硫酸钾量筒', note: '量好后转入反应管。', operations: ['kc-predict-add-persulfate'] },
    { id: 'thio-pipette', kind: 'pipette', name: '空 2.00 mL 移液管', short: '空移液管', note: '量好后转入反应管。', operations: ['kc-predict-add-thiosulfate'] },
    { id: 'tube', kind: 'tube', name: '空反应试管', short: '空反应管', note: '亲手配好新配方再混合计时。', operations: ['kc-start-prediction', 'kc-predict-reset-tube'] },
    { id: 'waste', kind: 'beaker', name: '空废液杯', short: '废液杯', note: '重配新配方前接收旧反应液。', operations: [] },
    { id: 'timer', kind: 'box', name: '秒表与变蓝读数台', short: '秒表', note: '记录实测变蓝时间并与预测比较。', operations: ['kc-run-prediction'] },
  ],

  'precipitation::pp-ksp': [
    { id: 'agno3', kind: 'bottle', reagent: true, name: '独立 AgNO₃ 稀溶液试剂瓶', short: 'AgNO₃', note: '先向量取进空试管。', operations: ['pp-charge-agno3'] },
    { id: 'nacl', kind: 'dropper', reagent: true, name: '独立 NaCl 滴加液', short: 'NaCl', note: '逐滴加入银盐溶液。', operations: ['pp-add-nacl-ksp'] },
    { id: 'tube', kind: 'tube', name: '空沉淀试管', short: '空试管', note: '两种试剂都加入后再用玻璃棒搅拌。', operations: ['pp-make-agcl', 'pp-age'] },
    { id: 'funnel', kind: 'funnel', name: '过滤装置与接收管', short: '过滤装置', note: '滤去固体，只取澄清饱和液。', operations: ['pp-filter'] },
    { id: 'electrode', kind: 'box', name: '银电极电位计', short: '银电极', note: '测 [Ag⁺]，换算 Ksp。', operations: ['pp-measure-ag'] },
  ],
  'precipitation::pp-chain': [
    { id: 'agno3', kind: 'bottle', reagent: true, name: '独立 AgNO₃ 试剂瓶', short: 'AgNO₃', note: '本组从空离心管开始装液。', operations: ['pp-charge-chain-agno3'] },
    { id: 'tube', kind: 'tube', name: '空离心管', short: '空离心管', note: '先生成 AgCl，再记录整条转化链。', operations: ['pp-record-chain'] },
    { id: 'nacl', kind: 'dropper', reagent: true, name: 'NaCl 滴管', short: 'NaCl', note: '第一步生成白色 AgCl。', operations: ['pp-add-nacl'] },
    { id: 'kbr', kind: 'dropper', reagent: true, name: 'KBr 滴管', short: 'KBr', note: '第二步转为淡黄色 AgBr。', operations: ['pp-add-kbr'] },
    { id: 'ki', kind: 'dropper', reagent: true, name: 'KI 滴管', short: 'KI', note: '第三步转为黄色 AgI。', operations: ['pp-add-ki'] },
    { id: 'na2s', kind: 'dropper', reagent: true, name: 'Na₂S 滴管', short: 'Na₂S', note: '最后转为黑色 Ag₂S。', operations: ['pp-add-na2s'] },
  ],
  'precipitation::pp-direction': [
    { id: 'calc', kind: 'box', name: '计算台', short: '计算台', note: 'K=Ksp(前者)/Ksp(后者)，正反方向都算一遍。', operations: ['pp-calc-agcl-agbr', 'pp-calc-agcl-agi', 'pp-calc-agbr-agi', 'pp-calc-reverse', 'pp-judge-complete'] },
  ],
  'precipitation::pp-commonion': [
    { id: 'nacl-stock', kind: 'bottle', reagent: true, name: '0.100 mol/L NaCl 母液瓶', short: 'NaCl 母液', note: '先量取 10.0 mL。', operations: ['pp-measure-nacl-stock'] },
    { id: 'pipette', kind: 'pipette', name: '空 10.00 mL 移液管', short: '空移液管', note: '吸入母液后全部转入容量瓶。', operations: ['pp-transfer-nacl-stock'] },
    { id: 'flask', kind: 'volumetric', name: '空 100 mL 容量瓶', short: '空容量瓶', note: '母液转移后加水定容、摇匀。', operations: ['pp-setup-nacl', 'pp-mix-nacl'] },
    { id: 'agcl', kind: 'bottle', reagent: true, name: 'AgCl 固体样品瓶', short: 'AgCl 固体', note: '用药匙取入空试管。', operations: [] },
    { id: 'tube', kind: 'tube', name: '空同离子实验管', short: '空实验管', note: '加入 AgCl 固体和配好的 NaCl 液。', operations: ['pp-add-agcl-commonion', 'pp-load-commonion', 'pp-dilute'] },
    { id: 'electrode', kind: 'box', name: '银电极电位计', short: '银电极', note: '测同离子环境中的 [Ag⁺]。', operations: ['pp-measure-commonion'] },
    { id: 'calc', kind: 'box', name: '计算台', short: '计算台', note: '对比两种环境的溶解度。', operations: ['pp-calc-solubility'] },
  ],

  'redox::rd-cell': [
    { id: 'znso4', kind: 'bottle', reagent: true, name: '1.00 mol/L ZnSO₄ 试剂瓶', short: 'ZnSO₄', note: '亲手倒入空锌半电池，约 50 mL。', operations: ['rd-charge-zinc'] },
    { id: 'cuso4', kind: 'bottle', reagent: true, name: 'CuSO₄ 试剂瓶（三档）', short: 'CuSO₄', note: '选当前浓度，再倒入空铜半电池；换档先倒空。', operations: ['rd-select-copper', 'rd-charge-copper'] },
    { id: 'zinc-cell', kind: 'beaker', name: '空锌半电池', short: '空锌半电池', note: '先装 ZnSO₄，再插入 Zn 片。', operations: [] },
    { id: 'copper-cell', kind: 'beaker', name: '空铜半电池', short: '空铜半电池', note: '先装当前档 CuSO₄，再插入 Cu 片。', operations: ['rd-empty-copper-cell'] },
    { id: 'waste', kind: 'beaker', name: '含铜废液杯', short: '废液杯', note: '换浓度前接收旧铜液，不能倒回试剂瓶。', operations: [] },
    { id: 'electrodes', kind: 'plate', name: '锌片与铜片', short: '电极片', note: '先用砂纸打磨，再插入各自盐溶液。', operations: ['rd-polish-electrodes', 'rd-insert-electrodes'] },
    { id: 'bridge', kind: 'tube', name: '盐桥', short: '盐桥', note: '不连盐桥内电路断开，电压表读数为 0。', operations: ['rd-connect-bridge'] },
    { id: 'voltmeter', kind: 'box', name: '电压表', short: '电压表', note: '接好再读，换浓度后重读会覆盖旧记录。', operations: ['rd-connect-meter', 'rd-read-cell'] },
  ],
  'redox::rd-electrolysis': [
    { id: 'electrolyte', kind: 'bottle', reagent: true, name: 'CuSO₄ 电解液试剂瓶', short: 'CuSO₄ 电解液', note: '先亲手倒入空电解槽约 100 mL。', operations: ['rd-charge-electrolysis'] },
    { id: 'cell', kind: 'beaker', name: '空电解槽＋阳极', short: '空电解槽', note: '装液后，把称过初值的阴极放入槽内再通电。', operations: ['rd-place-cathode'] },
    { id: 'cathode', kind: 'plate', name: '阴极铜片', short: '阴极铜片', note: '打磨、洗涤都在这块极片上做。', operations: ['rd-polish-cathode', 'rd-wash-cathode'] },
    { id: 'balance', kind: 'balance', name: '电子天平', short: '电子天平', note: '称初值 m₁ 和复称 m₂。', operations: ['rd-weigh-initial', 'rd-weigh-final'] },
    { id: 'oven', kind: 'box', name: '烘箱', short: '烘箱', note: '复称前必须烘干，否则水膜算进 Δm。', operations: ['rd-dry-cathode', 'rd-dry-final'] },
    { id: 'power', kind: 'box', name: '恒流直流电源', short: '直流电源', note: 'I=0.500 A，t=1800 s。', operations: ['rd-select-current', 'rd-run-electrolysis'] },
  ],
  'redox::rd-na': [
    { id: 'calc', kind: 'box', name: '计算台', short: '计算台', note: '由 F 算 Nₐ，提交后系统用阶段 2 的 F 核对。', operations: ['rd-enter-na', 'rd-submit-na'] },
  ],
  'redox::rd-vc': [
    { id: 'tablet', kind: 'bottle', reagent: true, name: 'VC 片样品瓶', short: 'VC 片', note: '取一片放入空研钵。', operations: ['rd-vc-add-tablet'] },
    { id: 'mortar', kind: 'mortar', name: '空研钵＋研杵', short: '空研钵', note: '研碎、溶解、洗涤都在这里完成。', operations: ['rd-vc-grind', 'rd-vc-add-water', 'rd-vc-dissolve', 'rd-vc-transfer', 'rd-vc-rinse', 'rd-vc-wash'] },
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水试剂瓶', short: '蒸馏水', note: '溶解、洗涤和定容从这瓶取水。', operations: [] },
    { id: 'flask', kind: 'volumetric', name: '空 100 mL 容量瓶', short: '空容量瓶', note: '接收 VC 溶液和全部洗液，再定容、摇匀。', operations: ['rd-vc-fill', 'rd-vc-mix', 'rd-vc-to-conical'] },
    { id: 'conical', kind: 'flask', name: '空锥形瓶', short: '空锥形瓶', note: '接收全部待测液，加淀粉后滴定。', operations: ['rd-vc-starch', 'rd-vc-add-050', 'rd-vc-add-drop', 'rd-vc-record'] },
    { id: 'starch', kind: 'dropper', reagent: true, name: '淀粉指示剂', short: '淀粉指示剂', note: '滴定前加入。', operations: [] },
    { id: 'i2', kind: 'bottle', reagent: true, name: '0.0500 mol/L I₂ 标准液瓶', short: 'I₂ 标准液', note: '先真实装入空滴定管。', operations: ['rd-vc-fill-buret'] },
    { id: 'buret', kind: 'buret', name: '空 50 mL 滴定管', short: '空滴定管', note: '自行装入 I₂，再大步或逐滴加入样品液。', operations: [] },
  ],

  'acids::eq-buffer': [
    { id: 'acid', kind: 'bottle', reagent: true, name: '未知醋酸独立试剂瓶', short: '未知醋酸', note: '先向量筒量取，不能直接把酸记成已加入。', operations: ['eq-buffer-measure-acid'] },
    { id: 'pipette', kind: 'cylinder', name: '空量筒', short: '空量筒', note: '设定体积，从独立酸瓶量取未知酸。', operations: ['eq-buffer-acid-volume', 'eq-buffer-add-acid'] },
    { id: 'naoh', kind: 'bottle', reagent: true, name: 'NaOH 独立试剂瓶', short: 'NaOH', note: '先向空滴定管装液。', operations: ['eq-buffer-measure-base'] },
    { id: 'buret', kind: 'buret', name: '空 NaOH 滴定管', short: '空碱滴定管', note: '设定体积，装液后放入酸液。', operations: ['eq-buffer-base-volume', 'eq-buffer-add-base'] },
    { id: 'flask', kind: 'volumetric', name: '空 100.0 mL 容量瓶', short: '空容量瓶', note: '酸和碱都实际加入后定容到刻度线并混匀。', operations: ['eq-buffer-dilute'] },
    { id: 'phmeter', kind: 'box', name: 'pH 计', short: 'pH 计', note: '先用标准缓冲液校准，再测自己的缓冲液。', operations: ['eq-calibrate-ph', 'eq-measure-buffer'] },
  ],
  'acids::eq-sample': [
    { id: 'vinegar', kind: 'bottle', reagent: true, name: '市售白醋独立样品瓶', short: '原醋', note: '先向 10 mL 空移液管吸液。', operations: ['eq-sample-measure-vinegar'] },
    { id: 'pipette', kind: 'pipette', name: '空 10.00 mL 移液管', short: '10 mL 空移液管', note: '吸取原醋后再放入空容量瓶。', operations: ['eq-sample-pipette-vinegar'] },
    { id: 'flask', kind: 'volumetric', name: '空 100 mL 容量瓶', short: '空容量瓶', note: '定容视线自己选，加水到刻度线摇匀。', operations: ['eq-sample-select-flask-view', 'eq-sample-dilute'] },
    { id: 'aliquot-pipette', kind: 'pipette', name: '空 25.00 mL 移液管', short: '25 mL 空移液管', note: '从容量瓶吸取稀释液，不直接由容量瓶倒进锥形瓶。', operations: ['eq-sample-fill-aliquot-pipette'] },
    { id: 'conical', kind: 'flask', name: '空锥形瓶', short: '空锥形瓶', note: '接收移液管中的 25.00 mL 稀释液，加 2 滴酚酞。', operations: ['eq-sample-aliquot'] },
    { id: 'naoh', kind: 'bottle', reagent: true, name: '0.1000 mol/L NaOH 独立试剂瓶', short: 'NaOH', note: '先向空滴定管真实装液。', operations: ['eq-sample-fill-buret'] },
    { id: 'buret', kind: 'buret', name: '空 50 mL NaOH 滴定管', short: '空碱滴定管', note: '终点怎么判断由你选，滴定消耗真实余量。', operations: ['eq-sample-select-endpoint', 'eq-sample-titrate'] },
    { id: 'calc', kind: 'box', name: '计算台', short: '计算台', note: '按记录体积算总酸度，再和标签核对。', operations: ['eq-sample-calculate'] },
  ],
  'acids::eq-vc': [
    { id: 'tablet', kind: 'bottle', reagent: true, name: 'VC 片独立样品瓶', short: 'VC 片', note: '用药匙取一片放入空研钵。', operations: ['eq-vc-add-tablet'] },
    { id: 'mortar', kind: 'dish', name: '空研钵', short: '空研钵', note: '研碎、溶解并转移样品。', operations: ['eq-vc-grind', 'eq-vc-add-water', 'eq-vc-dissolve', 'eq-vc-transfer', 'eq-vc-rinse', 'eq-vc-wash'] },
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水独立试剂瓶', short: '蒸馏水', note: '用于溶解、洗涤和定容。', operations: [] },
    { id: 'flask', kind: 'volumetric', name: '空 100 mL 容量瓶', short: '空容量瓶', note: '接收主溶液和洗涤液后定容摇匀。', operations: ['eq-vc-fill', 'eq-vc-mix'] },
    { id: 'conical', kind: 'flask', name: '空锥形瓶', short: '空锥形瓶', note: '接收全部 VC 定容液。', operations: ['eq-vc-to-conical', 'eq-vc-add-starch'] },
    { id: 'i2', kind: 'bottle', reagent: true, name: '0.0500 mol/L I₂ 独立试剂瓶', short: 'I₂ 标准液', note: '先向空滴定管真实装液。', operations: ['eq-vc-fill-buret'] },
    { id: 'buret', kind: 'buret', name: '空 50 mL I₂ 滴定管', short: '空碘滴定管', note: '大步 0.50 mL 或一滴 0.05 mL，最后记录终点体积。', operations: ['eq-vc-add-i2-coarse', 'eq-vc-add-i2-drop', 'eq-vc-record'] },
  ],

  'atomic-structure::at-flame': [
    { id: 'hcl', kind: 'bottle', reagent: true, name: '6 mol/L 盐酸独立试剂瓶', short: '盐酸', note: '把铂丝环拖到瓶口蘸盐酸；没有蘸酸不能灼烧洗净。', operations: ['at-dip-acid'] },
    { id: 'samples', kind: 'rack', reagent: true, name: '七瓶独立氯化物固体样品', short: '固体样品组', note: '选当前样品，再用药匙取一匙固体到铂丝环。', operations: ['at-select-sample', 'at-load-sample'] },
    { id: 'loop', kind: 'wireloop', name: '铂丝环', short: '铂丝环', note: '先蘸盐酸灼烧至无色，再蘸当前固体样品灼烧。', operations: ['at-clean-wire', 'at-burn-sample'] },
    { id: 'record', kind: 'box', name: '蓝色钴玻璃与焰色观察记录台', short: '观察记录', note: '观察钾必须透过蓝色钴玻璃；灼烧当前样品后再记录焰色。', operations: ['at-select-view', 'at-observe-flame'] },
  ],
  'atomic-structure::at-spectrum': [
    { id: 'spectro', kind: 'spectrometer', name: '分光计（氢灯）', short: '分光计', note: '先用标准谱线校准，再逐条对准读数。', operations: ['at-calibrate-spectro', 'at-select-line', 'at-align-line', 'at-read-line'] },
  ],
  'atomic-structure::at-rydberg': [
    { id: 'calc', kind: 'box', name: '里德伯计算台', short: '计算台', note: '每条谱线算一个 R，需要该谱线的波长读数。', operations: ['at-calc-r3', 'at-calc-r4', 'at-calc-r5', 'at-calc-r6'] },
  ],
  'atomic-structure::at-bohr': [
    { id: 'calc', kind: 'box', name: '证据链答题台', short: '答题台', note: '用你自己的 R 平均值回答玻尔模型的四问。', operations: ['at-answer-fingerprint', 'at-answer-discrete', 'at-answer-visible', 'at-answer-limit'] },
  ],

  'bonding::bd-solubility': [
    { id: 'bottles', kind: 'rack', reagent: true, name: '五瓶无标签白色粉末', short: '样品瓶组', note: '选瓶后用药匙取约 0.2 g。', operations: ['bd-select-bottle', 'bd-load-sample'] },
    { id: 'tube', kind: 'tube', name: '空试管', short: '空试管', note: '接收粉末和水，摇匀后观察。', operations: ['bd-shake-sample'] },
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水独立试剂瓶', short: '蒸馏水', note: '实际向量筒/试管加入 5 mL。', operations: ['bd-add-water'] },
  ],
  'bonding::bd-conductivity': [
    { id: 'bottles', kind: 'rack', reagent: true, name: '五瓶样品', short: '样品瓶组', note: '选瓶后取到空测试管。', operations: ['bd-select-bottle', 'bd-load-conductivity-sample'] },
    { id: 'tube', kind: 'tube', name: '空导电测试管', short: '空测试管', note: '可溶样品配溶液，不溶样品直接测固体。', operations: [] },
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水独立试剂瓶', short: '蒸馏水', note: '只给可溶样品配测试液。', operations: ['bd-prepare-conductivity'] },
    { id: 'meter', kind: 'box', name: '导电性测试仪', short: '导电仪', note: '电极插入样品后读灯泡。', operations: ['bd-test-conductivity'] },
  ],
  'bonding::bd-thermal': [
    { id: 'bottles', kind: 'rack', reagent: true, name: '五瓶样品', short: '样品瓶组', note: '选瓶后取粉末到空坩埚。', operations: ['bd-select-bottle', 'bd-load-thermal-sample'] },
    { id: 'dish', kind: 'dish', name: '空坩埚', short: '空坩埚', note: '接收样品后放到加热台。', operations: [] },
    { id: 'oven', kind: 'box', name: '程序升温炉', short: '升温炉', note: '先 300 ℃，无变化的瓶再强热到 800 ℃。', operations: ['bd-heat-300', 'bd-heat-800'] },
  ],
  'bonding::bd-acid-id': [
    { id: 'bottles', kind: 'rack', reagent: true, name: '五瓶样品', short: '样品瓶组', note: '选瓶后取粉末到空试管。', operations: ['bd-select-bottle', 'bd-load-acid-sample'] },
    { id: 'tube', kind: 'tube', name: '空酸反应试管', short: '空反应管', note: '接收粉末与稀盐酸，产气通入石灰水。', operations: [] },
    { id: 'acid', kind: 'bottle', reagent: true, name: '稀盐酸独立试剂瓶', short: '稀盐酸', note: '实际量取约 2 mL 加入样品管。', operations: ['bd-add-acid'] },
    { id: 'record', kind: 'box', name: '鉴定记录台', short: '鉴定记录', note: '给五个瓶下鉴定结论和键型判断。', operations: ['bd-id-a', 'bd-id-b', 'bd-id-c', 'bd-id-d', 'bd-id-e', 'bd-bond-a', 'bd-bond-b', 'bd-bond-c', 'bd-bond-d', 'bd-bond-e'] },
  ],

  'crystals::isotope-ms': [
    { id: 'sample', kind: 'bottle', reagent: true, name: '独立氯同位素样品瓶', short: '氯样品', note: '先装入空进样器。', operations: ['prepare-ms-sample'] },
    { id: 'probe', kind: 'tube', name: '空进样器', short: '空进样器', note: '接样后再送进离子源。', operations: ['inject-ms'] },
    { id: 'ms', kind: 'box', name: '质谱仪', short: '质谱仪', note: '校准只影响之后的扫描，旧谱保留原偏移。', operations: ['calibrate-ms', 'scan-ms', 'read-ms'] },
  ],
  'crystals::sodium-pes': [
    { id: 'sodium', kind: 'bottle', reagent: true, name: '独立钠样品瓶', short: '钠样品', note: '用药匙取到空样品室。', operations: ['load-pes-sample'] },
    { id: 'chamber', kind: 'tube', name: '空真空样品室', short: '空样品室', note: '装入钠样品后关闭并抽真空。', operations: ['load-pes'] },
    { id: 'pes', kind: 'box', name: '光电子能谱仪', short: '能谱仪', note: '校准结合能轴后扫描。', operations: ['calibrate-pes', 'scan-pes', 'read-pes'] },
  ],
  'crystals::nacl-xrd': [
    { id: 'nacl', kind: 'bottle', reagent: true, name: 'NaCl 独立粉末瓶', short: 'NaCl 粉末', note: '用药匙取到空样品台。', operations: ['load-xrd-sample'] },
    { id: 'holder', kind: 'dish', name: '空 XRD 样品台', short: '空样品台', note: '装入 NaCl 粉末并压平。', operations: ['press-xrd', 'load-xrd'] },
    { id: 'xrd', kind: 'box', name: 'X 射线衍射仪', short: '衍射仪', note: '校准衍射零点后扫描。', operations: ['calibrate-xrd', 'scan-xrd', 'read-xrd'] },
  ],
  'crystals::density-cell': [
    { id: 'nacl', kind: 'bottle', reagent: true, name: 'NaCl 独立粉末瓶', short: 'NaCl 粉末', note: '装入空密度瓶。', operations: ['load-density-sample'] },
    { id: 'density', kind: 'bottle', name: '空密度瓶', short: '空密度瓶', note: '先后称空瓶和装样总质量，并测量体积。', operations: ['weigh-density-empty', 'weigh-density-loaded', 'measure-density-volume', 'measure-density'] },
    { id: 'balance', kind: 'balance', name: '分析天平', short: '天平', note: '读取空瓶与总质量。', operations: [] },
    { id: 'model', kind: 'box', name: '晶胞共享计数模型', short: '晶胞模型', note: '分别数 Cl⁻ 和 Na⁺ 的晶胞净数。', operations: ['count-cell'] },
  ],

  'coordination::co-ammonia': [
    { id: 'cuso4', kind: 'bottle', reagent: true, name: '0.10 mol/L CuSO₄ 独立试剂瓶', short: 'CuSO₄ 瓶', note: '先向量取 2.00 mL，试管中不预装铜液。', operations: ['co-measure-cu'] },
    { id: 'pipette', kind: 'pipette', name: '空 2 mL 移液管', short: '空移液管', note: '承接 CuSO₄，再全部放入空试管。', operations: ['co-load-cu'] },
    { id: 'tube', kind: 'tube', name: '空反应试管', short: '空试管', note: '先装 CuSO₄，再逐滴加氨水。', operations: [] },
    { id: 'ammonia', kind: 'bottle', reagent: true, name: '2 mol/L 氨水独立试剂瓶', short: '浓氨水瓶', note: '用胶头滴管从瓶中取液，每滴约 0.05 mL。', operations: ['co-ammonia-drop'] },
  ],
  'coordination::co-ratio': [
    { id: 'cuso4', kind: 'bottle', reagent: true, name: '0.10 mol/L CuSO₄ 母液瓶', short: 'CuSO₄ 母液', note: '每份实际量取 10.00 mL。', operations: ['co-ratio-measure-cu'] },
    { id: 'cu-cylinder', kind: 'cylinder', name: '空 CuSO₄ 量筒', short: '空铜液量筒', note: '量取后全部转入容量瓶。', operations: ['co-ratio-add-cu'] },
    { id: 'ammonia', kind: 'bottle', reagent: true, name: '1.0 mol/L 氨水母液瓶', short: '氨水母液', note: '体积 mL 数等于本份目标摩尔比。', operations: ['co-select-ratio', 'co-ratio-measure-ammonia'] },
    { id: 'ammonia-cylinder', kind: 'cylinder', name: '空氨水量筒', short: '空氨水量筒', note: '按实际体积量取，再全部转入容量瓶。', operations: ['co-ratio-add-ammonia'] },
    { id: 'flask', kind: 'flask', name: '空配制瓶', short: '空容量瓶', note: '两种母液在这里混合并摇匀。', operations: ['co-ratio-mix', 'co-ratio-fill-cuvette'] },
    { id: 'cuvette', kind: 'tube', name: '空比色皿', short: '空比色皿', note: '从容量瓶实际装样，测完倒入废液杯。', operations: ['co-ratio-empty'] },
    { id: 'spectro', kind: 'spectrometer', name: '分光光度计（620 nm）', short: '分光光度计', note: '只有装好本份溶液的比色皿才能读数。', operations: ['co-ratio-collect'] },
    { id: 'waste', kind: 'beaker', name: '空废液杯', short: '废液杯', note: '每份测完后倒空比色皿。', operations: [] },
  ],
  'coordination::co-silver': [
    { id: 'agno3', kind: 'bottle', reagent: true, name: '0.10 mol/L AgNO₃ 独立试剂瓶', short: 'AgNO₃ 瓶', note: '分别加入两只空离心管。', operations: ['co-load-agcl-silver', 'co-load-agi-silver'] },
    { id: 'nacl', kind: 'bottle', reagent: true, name: '0.10 mol/L NaCl 独立试剂瓶', short: 'NaCl 瓶', note: '与 AgNO₃ 在空管 A 中现场生成 AgCl。', operations: ['co-load-agcl-chloride'] },
    { id: 'ki', kind: 'bottle', reagent: true, name: '0.10 mol/L KI 独立试剂瓶', short: 'KI 瓶', note: '与 AgNO₃ 在空管 B 中现场生成 AgI。', operations: ['co-load-agi-iodide'] },
    { id: 'tube-a', kind: 'tube', name: '空离心管 A', short: '空管 A', note: '初始无 AgCl，加入两种试剂后搅拌。', operations: ['co-prepare-agcl'] },
    { id: 'tube-b', kind: 'tube', name: '空离心管 B', short: '空管 B', note: '初始无 AgI，加入两种试剂后搅拌。', operations: ['co-prepare-agi'] },
    { id: 'dilute-ammonia', kind: 'bottle', reagent: true, name: '0.1 mol/L 稀氨水独立试剂瓶', short: '稀氨水瓶', note: '先真实滴加并记录不溶现象。', operations: ['co-add-dilute-agcl'] },
    { id: 'conc-ammonia', kind: 'bottle', reagent: true, name: '2 mol/L 浓氨水独立试剂瓶', short: '浓氨水瓶', note: '另取浓氨水比较 AgCl 与 AgI。', operations: ['co-add-ammonia-agcl', 'co-add-ammonia-agi'] },
  ],
  'coordination::co-constant': [
    { id: 'calc', kind: 'box', name: '方向判断与计算台', short: '计算台', note: '三个方向判断题和两个转化常数计算。', operations: ['co-select-edta', 'co-select-fixing', 'co-select-agi', 'co-calc-edta-k', 'co-calc-fixing-k'] },
  ],

  'elements::el-s-block': [
    { id: 'metal', kind: 'bottle', reagent: true, name: 'Na／Ca 独立金属样品瓶', short: '金属样品', note: '选样、称量、打磨后再转移到反应烧杯。', operations: ['el-select-metal', 'el-set-metal-mass', 'el-load-metal'] },
    { id: 'balance', kind: 'balance', name: '电子天平', short: '电子天平', note: '金属样品先放到天平上读数。', operations: ['el-weigh-metal'] },
    { id: 'paper', kind: 'plate', name: '砂纸', short: '砂纸', note: '打磨已称量金属的表面氧化膜。', operations: ['el-polish-metal'] },
    { id: 'water', kind: 'bottle', reagent: true, name: '蒸馏水独立试剂瓶', short: '蒸馏水瓶', note: '反应烧杯起初为空，实际量取 50 mL。', operations: ['el-add-water'] },
    { id: 'beaker', kind: 'beaker', name: '空反应烧杯与集气接口', short: '空反应烧杯', note: '加水、装金属、反应并连接集气。', operations: ['el-react-water', 'el-collect-hydrogen'] },
    { id: 'tube', kind: 'tube', name: '空氢气集气管', short: '空集气管', note: '先实际集气，再做微量检验。', operations: [] },
    { id: 'splint', kind: 'plate', name: '微量气体检验具', short: '气体检验具', note: '只检验已经收集的气体。', operations: ['el-test-hydrogen'] },
    { id: 'loop', kind: 'wireloop', name: '焰色金属丝', short: '焰色丝', note: '清洗灼烧后，还要真正蘸取反应样品。', operations: ['el-clean-wire', 'el-load-flame-sample', 'el-test-flame'] },
  ],
  'elements::el-gases': [
    { id: 'limewater-stock', kind: 'bottle', reagent: true, name: 'Ca(OH)₂ 石灰水独立试剂瓶', short: '石灰水瓶', note: '先向量取到空检验管。', operations: ['el-load-limewater'] },
    { id: 'co2', kind: 'bottle', reagent: true, name: 'CO₂ 独立气源', short: 'CO₂ 气源', note: '连接导管后才能受控通气。', operations: ['el-set-co2', 'el-connect-co2', 'el-pass-co2'] },
    { id: 'limewater', kind: 'tube', name: '空 CO₂ 检验管', short: '空检验管', note: '初始没有石灰水。', operations: [] },
    { id: 'nh3', kind: 'bottle', reagent: true, name: 'NH₃ 独立气源', short: 'NH₃ 源', note: '用第一根玻璃棒蘸取。', operations: ['el-select-gas-sequence', 'el-load-ammonia-rod'] },
    { id: 'hcl', kind: 'bottle', reagent: true, name: 'HCl 独立气源', short: 'HCl 源', note: '用第二根玻璃棒蘸取。', operations: ['el-load-hcl-rod'] },
    { id: 'rod-a', kind: 'stirrer', name: '空玻璃棒 A', short: '玻璃棒 A', note: '蘸 NH₃ 后与玻璃棒 B 靠近。', operations: ['el-test-ammonia'] },
    { id: 'rod-b', kind: 'stirrer', name: '空玻璃棒 B', short: '玻璃棒 B', note: '蘸 HCl，不与 A 共用。', operations: [] },
    { id: 'h2o2', kind: 'bottle', reagent: true, name: 'H₂O₂ 独立试剂瓶', short: 'H₂O₂ 瓶', note: '不含 MnO₂，先向量取到空发生器。', operations: ['el-select-catalyst', 'el-load-h2o2'] },
    { id: 'mno2', kind: 'bottle', reagent: true, name: 'MnO₂ 独立固体瓶', short: 'MnO₂ 瓶', note: '选择催化条件时另取少量加入。', operations: ['el-add-catalyst'] },
    { id: 'generator', kind: 'flask', name: '空气体发生器', short: '空发生器', note: '装 H₂O₂、加催化剂并连接集气瓶。', operations: ['el-assemble-oxygen', 'el-generate-oxygen', 'el-collect-oxygen'] },
    { id: 'gas-jar', kind: 'tube', name: '空氧气集气瓶', short: '空集气瓶', note: '实际收集气体后才能检验。', operations: [] },
    { id: 'splint', kind: 'plate', name: '带火星木条', short: '木条', note: '伸入已集气的瓶子检验 O₂。', operations: ['el-test-oxygen'] },
  ],
  'elements::el-halogens': [
    { id: 'oxidant', kind: 'bottle', reagent: true, name: 'Cl₂／Br₂／I₂ 独立示范液瓶', short: '卤素单质瓶', note: '选体系后单独量取氧化剂。', operations: ['el-select-halogen-pair', 'el-set-oxidant', 'el-measure-oxidant'] },
    { id: 'halide', kind: 'bottle', reagent: true, name: '对应卤离子独立试剂瓶', short: '卤离子瓶', note: '先加入空分液试管，不预混氧化剂。', operations: ['el-load-halide'] },
    { id: 'cylinder', kind: 'cylinder', name: '空氧化剂量筒', short: '空量筒', note: '量取后全部转入分液试管。', operations: ['el-add-oxidant'] },
    { id: 'organic', kind: 'bottle', reagent: true, name: '有机萃取剂独立试剂瓶', short: '有机溶剂瓶', note: '另取 2.00 mL 加入。', operations: ['el-add-organic'] },
    { id: 'tube', kind: 'tube', name: '空分液试管', short: '空分液试管', note: '初始无有机层、无反应物；加齐后振荡。', operations: ['el-mix-halogens', 'el-observe-halogen'] },
  ],
  'elements::el-transition': [
    { id: 'metal-solution', kind: 'bottle', reagent: true, name: 'Fe³⁺／Cu²⁺ 独立金属盐瓶', short: '金属盐瓶', note: '先向量取 0.100 mmol 到空试管。', operations: ['el-select-complex', 'el-load-metal-solution'] },
    { id: 'ligand', kind: 'bottle', reagent: true, name: 'SCN⁻／NH₃ 独立配体瓶', short: '配体瓶', note: '只含配体，不预混金属盐。', operations: ['el-set-ligand', 'el-select-addition-order', 'el-measure-ligand'] },
    { id: 'pipette', kind: 'pipette', name: '空配体移液管', short: '空移液管', note: '实际量取配体后再放入金属盐。', operations: ['el-add-ligand'] },
    { id: 'tube', kind: 'tube', name: '空配位反应试管', short: '空反应试管', note: '加金属盐、加配体并振荡混匀。', operations: ['el-mix-complex', 'el-observe-complex'] },
    { id: 'electrodes', kind: 'probe', name: '洁净测量电极', short: '测量电极', note: '配位混匀后插入溶液。', operations: ['el-insert-electrodes'] },
    { id: 'potentiometer', kind: 'box', name: '电位计', short: '电位计', note: '只有插好电极才能读配位后电势。', operations: ['el-record-redox'] },
  ],
};

const FALLBACK_KIND = 'box';

const AUX_TOOLS = {
  rod: { id: 'rod', kind: 'stirrer', name: '玻璃棒', short: '玻璃棒', note: '拖到烧杯里，再按住液面画圈搅拌。', operations: [] },
  spatula: { id: 'spatula', kind: 'spatula', name: '药匙', short: '药匙', note: '拖到固体瓶上取一勺，再拖到目标上放下。', operations: [] },
  paper: { id: 'paper', kind: 'paper', name: '称量纸', short: '称量纸', note: '先拖到天平盘上，再点归零。', operations: [] },
  sand: { id: 'sand', kind: 'paper', name: '砂纸', short: '砂纸', note: '拖到电极上，按住来回擦。', operations: [] },
  pestle: { id: 'pestle', kind: 'stirrer', name: '研杵', short: '研杵', note: '拖到研钵中，按住研磨固体。', operations: [] },
  lamp: { id: 'lamp', kind: 'burner', name: '酒精灯', short: '酒精灯', note: '先用火柴点燃，再拖到要加热的器皿下。', operations: [] },
  match: { id: 'match', kind: 'match', name: '火柴', short: '火柴', note: '拖到酒精灯上点火。', operations: [] },
  probe: { id: 'probe', kind: 'thermometer', name: '温度计／电极探头', short: '探头', note: '拖到要测的液体或仪器上，等读数稳定。', operations: [] },
  sample: { id: 'sample', kind: 'bottle', reagent: true, name: '固体样品瓶', short: '样品瓶', note: '用药匙取用。', operations: [] },
  wash: { id: 'wash', kind: 'bottle', name: '洗瓶', short: '洗瓶', note: '拖到要冲洗的器材上淋洗。', operations: [] },
  beaker: { id: 'beaker', kind: 'beaker', name: '烧杯', short: '烧杯', note: '接收样品或溶液。', operations: [] },
};

export function getStageApparatus(lab, stage) {
  const key = `${lab.module}::${stage.id}`;
  const base = APPARATUS[key] ?? [{
    id: 'bench',
    kind: FALLBACK_KIND,
    name: `${stage.title}工作台`,
    short: '工作台',
    note: '本阶段的器材与操作都在这张台上。',
    operations: stage.operations.map((operation) => operation.id),
  }];
  const list = EXTRA_TOOLS[key] ? [...base, ...EXTRA_TOOLS[key]] : [...base];
  const have = new Set(list.map((tool) => tool.id));
  for (const operation of stage.operations) {
    const spec = GESTURES[key]?.[operation.id];
    if (!spec) continue;
    const need = [spec.tool];
    if (spec.gesture === 'scoop') need.push(spec.from, spec.to);
    if (spec.gesture === 'fill' && !spec.from) need.push('wash');
    if (spec.gesture === 'heat') need.push('lamp', 'match');
    if (spec.gesture === 'tare') need.push('paper');
    for (const id of need) {
      if (id && !have.has(id) && AUX_TOOLS[id]) {
        list.push({ ...AUX_TOOLS[id] });
        have.add(id);
      }
    }
  }
  return list;
}

export function hasStageApparatus(moduleId, stageId) {
  return Boolean(APPARATUS[`${moduleId}::${stageId}`]);
}

export const STAGE_APPARATUS_KEYS = Object.keys(APPARATUS);

const EXTRA_TOOLS = {};

export const START_ML = {
  'solutions::sol-weigh:bottle': 40,
  'solutions::sol-flask:water': 1000,
  'solutions::sol-freeze:water': 500,
  'solutions::sol-verify:flask': 250,
  'thermo::thermo-calibration:water': 500,
  'thermo::thermo-reaction:x-solution': 250,
  'thermo::thermo-reaction:y-solution': 250,
  'thermo::thermo-pack:water': 1000,
  'equilibrium::eq-color:rack': 100,
  'equilibrium::eq-mix:fe-solution': 100,
  'equilibrium::eq-mix:scn-solution': 100,
  'kinetics::kc-order:ki': 500,
  'kinetics::kc-order:persulfate': 500,
  'kinetics::kc-order:thio': 100,
  'kinetics::kc-temperature:ki': 500,
  'kinetics::kc-temperature:persulfate': 500,
  'kinetics::kc-temperature:thio': 100,
  'kinetics::kc-catalyst:ki': 500,
  'kinetics::kc-catalyst:persulfate': 500,
  'kinetics::kc-catalyst:thio': 100,
  'kinetics::kc-predict:ki': 100,
  'kinetics::kc-predict:persulfate': 100,
  'kinetics::kc-predict:thio': 100,
  'gases::preparation:water': 500,
  'gases::reaction:acid': 50,
  'gases::readings:acid': 50,
  'acids::eq-buffer:acid': 200,
  'acids::eq-buffer:naoh': 200,
  'acids::eq-sample:vinegar': 100,
  'acids::eq-sample:naoh': 200,
  'acids::eq-vc:water': 250,
  'acids::eq-vc:i2': 100,
  'bonding::bd-solubility:water': 100,
  'bonding::bd-conductivity:water': 100,
  'bonding::bd-acid-id:acid': 100,
  'redox::rd-cell:znso4': 200,
  'redox::rd-cell:cuso4': 200,
  'redox::rd-electrolysis:electrolyte': 200,
  'redox::rd-vc:water': 250,
  'redox::rd-vc:i2': 100,
  'precipitation::pp-ksp:agno3': 100,
  'precipitation::pp-chain:agno3': 100,
  'precipitation::pp-commonion:nacl-stock': 100,
  'coordination::co-ammonia:cuso4': 100,
  'coordination::co-ammonia:ammonia': 100,
  'coordination::co-ratio:cuso4': 200,
  'coordination::co-ratio:ammonia': 200,
  'coordination::co-silver:agno3': 100,
  'coordination::co-silver:nacl': 100,
  'coordination::co-silver:ki': 100,
  'coordination::co-silver:dilute-ammonia': 100,
  'coordination::co-silver:conc-ammonia': 100,
  'elements::el-s-block:water': 200,
  'elements::el-gases:limewater-stock': 100,
  'elements::el-gases:h2o2': 100,
  'elements::el-halogens:oxidant': 100,
  'elements::el-halogens:halide': 100,
  'elements::el-halogens:organic': 100,
  'elements::el-transition:metal-solution': 100,
  'elements::el-transition:ligand': 100,
};

export function getStartMl(lab, stage, toolId) {
  return START_ML[`${lab.module}::${stage.id}:${toolId}`] ?? 0;
}

/** 物理手势：都要真的拿工具去碰器材，系统不代做。record 只用于读数、观察、计算这类"记录"步骤。 */
const stir = (to, turns = 5) => ({ gesture: 'stir', tool: 'rod', to, turns });
const shake = (to, count = 10) => ({ gesture: 'shake', to, count });
const heat = (to, ms = 6000) => ({ gesture: 'heat', to, ms });
const measure = (tool, to, ms = 3000) => ({ gesture: 'measure', tool, to, ms });
const scoop = (from, to, portions = 3) => ({ gesture: 'scoop', tool: 'spatula', from, to, portions });
const rub = (tool, to, strokes = 6) => ({ gesture: 'rub', tool, to, strokes });
const use = (tool, to) => ({ gesture: 'use', tool, to });
const tare = (to = 'balance') => ({ gesture: 'tare', to });
const rec = (hint = '自己看现象、读数据，再记录这一步') => ({ gesture: 'record', hint });

const clockPrepGestures = (prefix) => ({
  [`${prefix}-measure-iodide`]: { gesture: 'pour', from: 'ki', to: 'ki-cylinder', stopOnRelease: true, rate: 2, pair: 'KI → 空量筒' },
  [`${prefix}-add-iodide`]: { gesture: 'pour', from: 'ki-cylinder', to: 'tube', mode: 'empty', rate: 5, pair: 'KI 量筒 → 空反应管' },
  [`${prefix}-measure-persulfate`]: { gesture: 'pour', from: 'persulfate', to: 's2o8-cylinder', stopOnRelease: true, rate: 2, pair: 'K₂S₂O₈ → 空量筒' },
  [`${prefix}-add-persulfate`]: { gesture: 'pour', from: 's2o8-cylinder', to: 'tube', mode: 'empty', rate: 5, pair: '过硫酸钾量筒 → 空反应管' },
  [`${prefix}-measure-thiosulfate`]: { gesture: 'pour', from: 'thio', to: 'thio-pipette', stopOnRelease: true, rate: 1, pair: 'Na₂S₂O₃＋淀粉 → 空移液管' },
  [`${prefix}-add-thiosulfate`]: { gesture: 'pour', from: 'thio-pipette', to: 'tube', mode: 'empty', rate: 2, pair: '硫代硫酸钠移液管 → 反应管' },
  [`${prefix}-reset-tube`]: {
    gesture: 'pour', from: 'tube', to: 'waste', mode: 'empty', rate: 12,
    restartStage: prefix !== 'kc-catalyst',
    restartOperations: prefix === 'kc-catalyst' ? [
      'kc-catalyst-measure-iodide', 'kc-catalyst-add-iodide',
      'kc-catalyst-measure-persulfate', 'kc-catalyst-add-persulfate',
      'kc-catalyst-measure-thiosulfate', 'kc-catalyst-add-thiosulfate',
      'kc-add-catalyst', 'kc-start-catalyzed', 'kc-measure-catalyzed', 'kc-catalyst-reset-tube',
    ] : null,
    pair: '旧反应液 → 废液杯',
  },
});

const GESTURES = {
  'gases::balance': { tare: tare(), weigh: scoop('sample', 'balance', 3) },
  'gases::preparation': { 'check-airtight': use('reactor', 'trough'), rinse: use('wash', 'trough'), 'fill-water': { gesture: 'pour', from: 'water', to: 'trough', stopOnRelease: true, rate: 30, pair: '蒸馏水 → 空集气水槽' }, connect: use('reactor', 'trough') },
  'gases::reaction': { 'transfer-mg': scoop('balance', 'reactor', 3), 'measure-acid': { gesture: 'pour', from: 'acid', to: 'cylinder', stopOnRelease: true, rate: 5, pair: '盐酸 → 空量筒' }, 'add-acid': { gesture: 'pour', from: 'cylinder', to: 'reactor', mode: 'empty', rate: 10, pair: '量筒里的盐酸 → 反应器' }, react: stir('reactor', 3), 'collect-gas': measure('reactor', 'trough', 6000) },
  'gases::readings': { 'read-conditions': rec('把温度计和气压计读数填进输入框，再记录'), 'read-volume': rec('液面相平、视线水平，把量筒读数填进输入框再记录'), 'parallel-sample': scoop('sample', 'balance', 3), 'parallel-transfer': scoop('balance', 'reactor', 3), 'parallel-measure-acid': { gesture: 'pour', from: 'acid', to: 'cylinder', stopOnRelease: true, rate: 5, pair: '盐酸 → 平行组空量筒' }, 'parallel-add-acid': { gesture: 'pour', from: 'cylinder', to: 'reactor', mode: 'empty', rate: 10, pair: '平行组量筒 → 反应器' }, 'parallel-react': stir('reactor', 3), 'parallel-collect': measure('reactor', 'trough', 6000), 'parallel-trial': rec('第二组也完成集气后，填写你读到的第二个体积') },
  'phase::phase-surface': {
    'ph-measure-water': { gesture: 'fill', from: 'water', to: 'water-cylinder', rate: 5, window: [24.5, 25.5], overMl: 26.5, stopOnRelease: true, pair: '蒸馏水 → 空量筒' },
    'ph-measure-ethanol': { gesture: 'fill', from: 'ethanol', to: 'ethanol-cylinder', rate: 5, window: [24.5, 25.5], overMl: 26.5, stopOnRelease: true, pair: '乙醇 → 空量筒' },
    'ph-fill-water-cell': { gesture: 'pour', from: 'water-cylinder', to: 'water-cell', mode: 'empty', rate: 10, pair: '量筒里的水 → 空水样管' },
    'ph-fill-ethanol-cell': { gesture: 'pour', from: 'ethanol-cylinder', to: 'ethanol-cell', mode: 'empty', rate: 10, pair: '量筒里的乙醇 → 空乙醇样管' },
    'ph-clean-capillaries': use('wash', 'capillaries'),
    'ph-insert-water-capillary': use('capillaries', 'water-cell'),
    'ph-insert-ethanol-capillary': use('capillaries', 'ethanol-cell'),
    'ph-read-water-height': measure('ruler', 'water-cell', 3500),
    'ph-read-ethanol-height': measure('ruler', 'ethanol-cell', 3500),
    'ph-calculate-surface': rec('用自己的两组毛细高度、密度与内半径算完 γ 再记录'),
  },
  'phase::phase-vapor': {
    'ph-measure-vapor-water': { gesture: 'fill', from: 'water', to: 'vapor-cylinder', rate: 5, window: [29.5, 30.5], overMl: 31.5, stopOnRelease: true, pair: '蒸馏水 → 空量筒' },
    'ph-fill-vapor-cell': { gesture: 'pour', from: 'vapor-cylinder', to: 'vapor-cell', mode: 'empty', rate: 10, pair: '量筒里的水 → 空耐压内管' },
    'ph-seal-vapor-cell': use('stopper', 'vapor-cell'),
    'ph-connect-vapor-gauge': use('manometer', 'vapor-cell'),
    'ph-heat-vapor-cell': heat('vapor-cell', 5000),
    'ph-read-vapor-pressure': measure('manometer', 'vapor-cell', 3000),
  },
  'phase::phase-boiling': {
    'ph-fit-vapor-enthalpy': rec('先算 ln p 与 1/T，完成最小二乘拟合再记录 ΔHvap'),
    'ph-measure-boiling-water': { gesture: 'fill', from: 'boiling-water', to: 'boiling-cylinder', rate: 5, window: [39.5, 40.5], overMl: 42, stopOnRelease: true, pair: '蒸馏水 → 空量筒' },
    'ph-fill-boiling-cell': { gesture: 'pour', from: 'boiling-cylinder', to: 'boil-cell', mode: 'empty', rate: 10, pair: '量筒里的水 → 空沸腾瓶' },
    'ph-pump-to-pressure': use('pump', 'boil-cell'),
    'ph-heat-reduced-boiling': heat('boil-cell', 5000),
    'ph-read-reduced-boiling': measure('probe', 'boil-cell', 3500),
  },
  'phase::phase-supercool': {
    'ph-measure-freeze-water': { gesture: 'fill', from: 'freeze-water', to: 'freeze-cylinder', rate: 5, window: [19.8, 20.2], overMl: 21, stopOnRelease: true, pair: '蒸馏水 → 空量筒' },
    'ph-fill-freeze-tube': { gesture: 'pour', from: 'freeze-cylinder', to: 'freeze-tube', mode: 'empty', rate: 5, pair: '量筒里的水 → 空凝固管' },
    'ph-place-freeze-bath': use('freeze-tube', 'cold-bath'),
    'ph-cool-supercooled-water': measure('probe', 'freeze-tube', 6000),
    'ph-seed-ice-crystal': scoop('ice', 'freeze-tube', 1),
    'ph-track-freezing-curve': measure('probe', 'freeze-tube', 6000),
    'ph-record-freezing-result': rec('对照原始曲线，分别写下最低点与凝固平台'),
  },
  'solutions::sol-weigh': { 'check-level': tare(), 'weigh-bottle': measure('bottle', 'balance', 2500), 'pour-sample': scoop('bottle', 'beaker', 3), 'weigh-residual': measure('bottle', 'balance', 2500) },
  'solutions::sol-flask': { 'add-dissolve-water': { gesture: 'pour', from: 'water', to: 'beaker', stopOnRelease: true, rate: 15, pair: '蒸馏水 → 空烧杯' }, 'dissolve-sample': stir('beaker', 5), 'transfer-to-flask': { gesture: 'pour', from: 'beaker', to: 'flask', mode: 'empty', rate: 40, pair: '烧杯溶液 → 空容量瓶' }, 'rinse-beaker': { gesture: 'pour', from: 'water', to: 'beaker', stopOnRelease: true, rate: 10, pair: '蒸馏水 → 烧杯洗涤' }, 'wash-beaker': { gesture: 'pour', from: 'beaker', to: 'flask', mode: 'empty', rate: 20, pair: '洗涤液 → 容量瓶' }, 'fill-to-near': { gesture: 'pour', from: 'water', to: 'flask', stopOnRelease: true, rate: 10, readoutTotal: true, pair: '蒸馏水 → 容量瓶近刻度' }, 'dropper-to-line': { gesture: 'drop', to: 'flask', dropMl: 0.05, window: [249.9, 250.1], pair: '胶头滴管 → 容量瓶' }, 'invert-mix': shake('flask', 10) },
  'solutions::sol-freeze': { 'measure-freeze-water': { gesture: 'pour', from: 'water', to: 'cylinder', stopOnRelease: true, rate: 10, pair: '蒸馏水 → 空量筒' }, 'charge-water': { gesture: 'pour', from: 'cylinder', to: 'bath', mode: 'empty', rate: 10, pair: '量筒里的水 → 空凝固点管' }, 'measure-pure-fp': measure('thermo', 'bath', 6000), 'add-sample': scoop('freeze-sample', 'bath', 2), 'dissolve-freeze-sample': stir('bath', 5), 'measure-solution-fp': measure('thermo', 'bath', 6000) },
  'solutions::sol-verify': { 'fill-pipette': { gesture: 'pour', from: 'flask', to: 'pipette', stopOnRelease: true, rate: 5, pair: '标准溶液 → 空移液管' }, 'pipette-aliquot': { gesture: 'pour', from: 'pipette', to: 'dish', mode: 'empty', rate: 15, pair: '移液管溶液 → 空蒸发皿' }, 'evaporate-sample': heat('dish', 6000), 'evaporate-weigh': measure('dish', 'balance', 3000) },
  'thermo::thermo-calibration': { 'measure-calibration-water': { gesture: 'pour', from: 'water', to: 'cylinder', stopOnRelease: true, rate: 20, pair: '蒸馏水 → 空量筒' }, 'charge-calorimeter': { gesture: 'pour', from: 'cylinder', to: 'calorimeter', mode: 'empty', rate: 20, pair: '量筒里的水 → 空量热计' }, 'run-calibration': measure('logger', 'calorimeter', 8000) },
  'thermo::thermo-reaction': { 'measure-x': { gesture: 'pour', from: 'x-solution', to: 'x-cylinder', stopOnRelease: true, rate: 10, pair: 'X 溶液 → 空量筒' }, 'measure-y': { gesture: 'pour', from: 'y-solution', to: 'y-cylinder', stopOnRelease: true, rate: 10, pair: 'Y 溶液 → 空量筒' }, 'add-x': { gesture: 'pour', from: 'x-cylinder', to: 'calorimeter', mode: 'empty', rate: 15, pair: 'X 量筒 → 空量热计' }, 'add-y': { gesture: 'pour', from: 'y-cylinder', to: 'calorimeter', mode: 'empty', rate: 15, pair: 'Y 量筒 → 空量热计' }, 'mix-reactants': stir('calorimeter', 3), 'collect-thermogram': measure('logger', 'calorimeter', 8000) },
  'thermo::thermo-pack': { 'add-pack-water': { gesture: 'pour', from: 'water', to: 'cup', stopOnRelease: true, rate: 20, pair: '蒸馏水 → 空量热杯' }, 'weigh-pack-water': measure('cup', 'balance', 2500), 'measure-pack-water': { gesture: 'pour', from: 'water', to: 'cylinder', stopOnRelease: true, rate: 20, pair: '蒸馏水 → 空量筒' }, 'charge-pack-water': { gesture: 'pour', from: 'cylinder', to: 'cup', mode: 'empty', rate: 20, pair: '量筒里的水 → 空量热杯' }, 'weigh-pack-salt': scoop('salt', 'balance', 3), 'transfer-pack-salt': scoop('balance', 'cup', 3), 'dissolve-salt': stir('cup', 5), 'read-pack-temperature': measure('probe', 'cup', 4000), 'empty-pack-cup': { gesture: 'pour', from: 'cup', to: 'waste', mode: 'empty', rate: 25, pair: '旧敷袋溶液 → 废液杯' } },
  'thermo::thermo-analysis': { 'prepare-analysis': rec('检查称量、物质的量、热容与 ΔT 是否齐全，再记录') },
  'equilibrium::eq-color': { 'load-standard': { gesture: 'pour', from: 'rack', to: 'cuvette', stopOnRelease: true, rate: 1, pair: '当前标准液 → 空比色皿' }, 'measure-standard': measure('cuvette', 'spectro', 2500), 'empty-cuvette': { gesture: 'pour', from: 'cuvette', to: 'waste', mode: 'empty', rate: 3, pair: '旧标准液 → 废液杯' } },
  'equilibrium::eq-mix': { 'measure-fe': { gesture: 'pour', from: 'fe-solution', to: 'fe-cylinder', stopOnRelease: true, rate: 2, pair: 'Fe(NO₃)₃ → 空量筒' }, 'measure-scn': { gesture: 'pour', from: 'scn-solution', to: 'scn-cylinder', stopOnRelease: true, rate: 2, pair: 'KSCN → 空量筒' }, 'add-fe': { gesture: 'pour', from: 'fe-cylinder', to: 'tube', mode: 'empty', rate: 5, pair: 'Fe³⁺ 量筒 → 空混合管' }, 'add-scn': { gesture: 'pour', from: 'scn-cylinder', to: 'tube', mode: 'empty', rate: 5, pair: 'SCN⁻ 量筒 → 空混合管' }, 'mix-solutions': stir('tube', 4), 'read-mixture': measure('tube', 'spectro', 2500) },
  'equilibrium::eq-temp': { 'equilibrate-sample': measure('probe', 'bath', 6000), 'read-temp': measure(null, 'spectro', 2500) },
  'equilibrium::eq-no2': { 'no2-setup-baths': use('bulbs', 'bath'), 'no2-observe-split': rec('一球冰水、一球热水，自己记两球颜色对比'), 'no2-observe-whole': rec('整体改变温度后，再记一次颜色') },
  'kinetics::kc-order': { ...clockPrepGestures('kc'), 'kc-start-run': stir('tube', 4), 'kc-collect-run': measure(null, 'timer', 3000) },
  'kinetics::kc-temperature': { ...clockPrepGestures('kc-temp'), 'kc-start-temperature': stir('tube', 4), 'kc-collect-temperature': measure(null, 'timer', 3000) },
  'kinetics::kc-catalyst': { ...clockPrepGestures('kc-catalyst'), 'kc-start-control': stir('tube', 3), 'kc-measure-control': measure(null, 'timer', 3000), 'kc-add-catalyst': { gesture: 'drop', to: 'tube', dropMl: 0.05, drops: 2, pair: 'CuSO₄ → 催化组反应管' }, 'kc-start-catalyzed': stir('tube', 3), 'kc-measure-catalyzed': measure(null, 'timer', 3000) },
  'kinetics::kc-predict': { ...clockPrepGestures('kc-predict'), 'kc-start-prediction': stir('tube', 4), 'kc-run-prediction': measure(null, 'timer', 3000) },
  'acids::eq-buffer': {
    'eq-buffer-measure-acid': { gesture: 'pour', from: 'acid', to: 'pipette', stopOnRelease: true, rate: 10, pair: '未知醋酸 → 空量筒' },
    'eq-buffer-add-acid': { gesture: 'pour', from: 'pipette', to: 'flask', mode: 'empty', rate: 12, pair: '量筒 → 空容量瓶' },
    'eq-buffer-measure-base': { gesture: 'pour', from: 'naoh', to: 'buret', stopOnRelease: true, rate: 10, pair: 'NaOH → 空滴定管' },
    'eq-buffer-add-base': { gesture: 'pour', from: 'buret', to: 'flask', mode: 'empty', rate: 12, pair: '碱滴定管 → 容量瓶' },
    'eq-buffer-dilute': { gesture: 'fill', to: 'flask', rate: 20, window: [99.5, 100.5], overMl: 101.5, pair: '洗瓶 → 容量瓶' },
    'eq-calibrate-ph': measure('probe', 'phmeter', 2500), 'eq-measure-buffer': measure('probe', 'flask', 2500),
  },
  'acids::eq-sample': {
    'eq-sample-measure-vinegar': { gesture: 'pour', from: 'vinegar', to: 'pipette', mode: 'target', targetMl: 10, rate: 6, pair: '原醋 → 10 mL 空移液管' },
    'eq-sample-pipette-vinegar': { gesture: 'pour', from: 'pipette', to: 'flask', mode: 'empty', rate: 6, pair: '原醋移液管 → 空容量瓶' },
    'eq-sample-dilute': { gesture: 'fill', to: 'flask', rate: 20, window: [99.5, 100.5], overMl: 101.5, pair: '洗瓶 → 容量瓶' },
    'eq-sample-fill-aliquot-pipette': { gesture: 'pour', from: 'flask', to: 'aliquot-pipette', mode: 'target', targetMl: 25, rate: 12, pair: '容量瓶 → 25 mL 空移液管' },
    'eq-sample-aliquot': { gesture: 'pour', from: 'aliquot-pipette', to: 'conical', mode: 'empty', rate: 12, pair: '稀释液移液管 → 空锥形瓶' },
    'eq-sample-fill-buret': { gesture: 'pour', from: 'naoh', to: 'buret', mode: 'target', targetMl: 50, rate: 15, pair: 'NaOH → 空滴定管' },
    'eq-sample-titrate': { gesture: 'pour', from: 'buret', to: 'conical', rate: 1.2, stopOnRelease: true, tintAt: 20.75, overAt: 21.25, tintLabel: '出现浅粉', pair: 'NaOH → 锥形瓶' },
    'eq-sample-calculate': rec('自己算完总酸度，再记录'),
  },
  'acids::eq-vc': {
    'eq-vc-add-tablet': scoop('tablet', 'mortar', 1),
    'eq-vc-grind': rub('pestle', 'mortar', 8),
    'eq-vc-add-water': { gesture: 'pour', from: 'water', to: 'mortar', stopOnRelease: true, rate: 15, pair: '蒸馏水 → VC 粉末研钵' },
    'eq-vc-dissolve': stir('mortar', 5),
    'eq-vc-transfer': { gesture: 'pour', from: 'mortar', to: 'flask', mode: 'empty', rate: 20, pair: 'VC 溶液 → 空容量瓶' },
    'eq-vc-rinse': { gesture: 'pour', from: 'water', to: 'mortar', stopOnRelease: true, rate: 10, pair: '蒸馏水 → 研钵洗涤' },
    'eq-vc-wash': { gesture: 'pour', from: 'mortar', to: 'flask', mode: 'empty', rate: 20, pair: '研钵洗液 → 容量瓶' },
    'eq-vc-fill': { gesture: 'fill', to: 'flask', rate: 20, window: [99.5, 100.5], overMl: 101.5, pair: '洗瓶 → 容量瓶定容' },
    'eq-vc-mix': shake('flask', 10),
    'eq-vc-to-conical': { gesture: 'pour', from: 'flask', to: 'conical', mode: 'empty', rate: 25, pair: '全部待测液 → 空锥形瓶' },
    'eq-vc-fill-buret': { gesture: 'pour', from: 'i2', to: 'buret', mode: 'target', targetMl: 50, rate: 15, pair: 'I₂ 标准液 → 空滴定管' },
    'eq-vc-add-starch': { gesture: 'drop', to: 'conical', dropMl: 0.5, drops: 2, pair: '淀粉 → 锥形瓶' },
    'eq-vc-add-i2-coarse': { gesture: 'drop', to: 'conical', dropMl: 0.5, manualDone: true, minDrops: 1, pair: '碘滴定管大步 → 锥形瓶' },
    'eq-vc-add-i2-drop': { gesture: 'drop', to: 'conical', dropMl: 0.05, manualDone: true, minDrops: 1, pair: '碘滴定管一滴 → 锥形瓶' },
    'eq-vc-record': rec('自己读滴定管，记下终点体积'),
  },
  'precipitation::pp-ksp': {
    'pp-charge-agno3': { gesture: 'pour', from: 'agno3', to: 'tube', stopOnRelease: true, rate: 5, pair: 'AgNO₃ 试剂瓶 → 空沉淀试管' },
    'pp-add-nacl-ksp': { gesture: 'drop', to: 'tube', dropMl: 0.1, drops: 3, pair: 'NaCl 滴管 → AgNO₃ 试管' },
    'pp-make-agcl': stir('tube', 3),
    'pp-age': rec('静置陈化，等沉淀沉下去再记录'),
    'pp-filter': { gesture: 'pour', from: 'tube', to: 'funnel', mode: 'empty', rate: 10, pair: '沉淀试管 → 过滤装置与接收管' },
    'pp-measure-ag': measure('funnel', 'electrode', 2500),
  },
  'precipitation::pp-chain': {
    'pp-charge-chain-agno3': { gesture: 'pour', from: 'agno3', to: 'tube', stopOnRelease: true, rate: 5, pair: 'AgNO₃ 试剂瓶 → 空离心管' },
    'pp-add-nacl': { gesture: 'drop', to: 'tube', dropMl: 0.1, drops: 3, pair: 'NaCl 滴管 → AgNO₃ 离心管' },
    'pp-add-kbr': { gesture: 'drop', to: 'tube', dropMl: 0.1, drops: 3, pair: 'KBr 滴管 → AgCl 离心管' },
    'pp-add-ki': { gesture: 'drop', to: 'tube', dropMl: 0.1, drops: 3, pair: 'KI 滴管 → 当前沉淀离心管' },
    'pp-add-na2s': { gesture: 'drop', to: 'tube', dropMl: 0.1, drops: 3, pair: 'Na₂S 滴管 → 当前沉淀离心管' },
    'pp-record-chain': rec('写下颜色序列和每步 Q/Ksp 解释'),
  },
  'precipitation::pp-direction': { 'pp-calc-agcl-agbr': rec('自己算完 K 再记'), 'pp-calc-agcl-agi': rec('自己算完 K 再记'), 'pp-calc-agbr-agi': rec('自己算完 K 再记'), 'pp-calc-reverse': rec('自己算完 K′ 再记') },
  'precipitation::pp-commonion': {
    'pp-measure-nacl-stock': { gesture: 'pour', from: 'nacl-stock', to: 'pipette', stopOnRelease: true, rate: 2, pair: '0.100 M NaCl 母液 → 空移液管' },
    'pp-transfer-nacl-stock': { gesture: 'pour', from: 'pipette', to: 'flask', mode: 'empty', rate: 5, pair: 'NaCl 母液移液管 → 空容量瓶' },
    'pp-setup-nacl': { gesture: 'fill', to: 'flask', rate: 20, window: [99.5, 100.5], overMl: 101.5, pair: '蒸馏水洗瓶 → 母液容量瓶' },
    'pp-mix-nacl': shake('flask', 10),
    'pp-add-agcl-commonion': scoop('agcl', 'tube', 1),
    'pp-load-commonion': { gesture: 'pour', from: 'flask', to: 'tube', stopOnRelease: true, rate: 5, pair: '0.010 M NaCl 容量瓶 → AgCl 空管' },
    'pp-measure-commonion': measure('tube', 'electrode', 2500),
    'pp-calc-solubility': rec('自己算两种环境的溶解度再记'),
    'pp-dilute': { gesture: 'fill', to: 'tube', rate: 5, window: [10, 20], overMl: 25, windowByAddition: true, pair: '蒸馏水洗瓶 → 同离子实验管' },
  },
  'redox::rd-cell': {
    'rd-charge-zinc': { gesture: 'pour', from: 'znso4', to: 'zinc-cell', stopOnRelease: true, rate: 10, pair: 'ZnSO₄ → 空锌半电池' },
    'rd-charge-copper': { gesture: 'pour', from: 'cuso4', to: 'copper-cell', stopOnRelease: true, rate: 10, pair: '当前档 CuSO₄ → 空铜半电池' },
    'rd-empty-copper-cell': { gesture: 'pour', from: 'copper-cell', to: 'waste', mode: 'empty', rate: 15, pair: '旧铜液 → 废液杯' },
    'rd-polish-electrodes': rub('sand', 'electrodes', 6),
    'rd-insert-electrodes': use('electrodes', 'zinc-cell'),
    'rd-connect-bridge': use('bridge', 'electrodes'),
    'rd-connect-meter': use('voltmeter', 'electrodes'),
    'rd-read-cell': rec('自己读电压并记录'),
  },
  'redox::rd-electrolysis': {
    'rd-charge-electrolysis': { gesture: 'pour', from: 'electrolyte', to: 'cell', stopOnRelease: true, rate: 20, pair: 'CuSO₄ 电解液 → 空电解槽' },
    'rd-polish-cathode': rub('sand', 'cathode', 6),
    'rd-dry-cathode': use('cathode', 'oven'),
    'rd-weigh-initial': measure('cathode', 'balance', 2500),
    'rd-place-cathode': use('cathode', 'cell'),
    'rd-run-electrolysis': measure('power', 'cathode', 9000),
    'rd-wash-cathode': use('wash', 'cathode'),
    'rd-dry-final': use('cathode', 'oven'),
    'rd-weigh-final': measure('cathode', 'balance', 2500),
  },
  'redox::rd-na': { 'rd-submit-na': rec('整理好计算过程再提交') },
  'redox::rd-vc': {
    'rd-vc-add-tablet': scoop('tablet', 'mortar', 1),
    'rd-vc-grind': rub('pestle', 'mortar', 8),
    'rd-vc-add-water': { gesture: 'pour', from: 'water', to: 'mortar', stopOnRelease: true, rate: 15, pair: '蒸馏水 → VC 粉末研钵' },
    'rd-vc-dissolve': stir('mortar', 5),
    'rd-vc-transfer': { gesture: 'pour', from: 'mortar', to: 'flask', mode: 'empty', rate: 20, pair: 'VC 溶液 → 空容量瓶' },
    'rd-vc-rinse': { gesture: 'pour', from: 'water', to: 'mortar', stopOnRelease: true, rate: 10, pair: '蒸馏水 → 研钵洗涤' },
    'rd-vc-wash': { gesture: 'pour', from: 'mortar', to: 'flask', mode: 'empty', rate: 20, pair: '研钵洗液 → 容量瓶' },
    'rd-vc-fill': { gesture: 'fill', to: 'flask', rate: 20, window: [99.5, 100.5], overMl: 101.5, pair: '洗瓶 → 容量瓶定容' },
    'rd-vc-mix': shake('flask', 10),
    'rd-vc-to-conical': { gesture: 'pour', from: 'flask', to: 'conical', mode: 'empty', rate: 25, pair: '全部待测液 → 空锥形瓶' },
    'rd-vc-fill-buret': { gesture: 'pour', from: 'i2', to: 'buret', stopOnRelease: true, rate: 15, pair: 'I₂ 标准液 → 空滴定管' },
    'rd-vc-starch': { gesture: 'drop', to: 'conical', dropMl: 0.5, drops: 2, pair: '淀粉 → 锥形瓶' },
    'rd-vc-add-050': { gesture: 'drop', to: 'conical', dropMl: 0.5, manualDone: true, minDrops: 1, pair: '碘滴定管大步 → 锥形瓶' },
    'rd-vc-add-drop': { gesture: 'drop', to: 'conical', dropMl: 0.05, manualDone: true, minDrops: 1, pair: '碘滴定管一滴 → 锥形瓶' },
    'rd-vc-record': rec('自己读消耗 I₂ 体积'),
  },
  'atomic-structure::at-flame': {
    'at-dip-acid': use('loop', 'hcl'),
    'at-clean-wire': heat('loop', 4000),
    'at-load-sample': scoop('samples', 'loop', 1),
    'at-burn-sample': heat('loop', 3000),
    'at-observe-flame': rec('自己观察当前样品的焰色并记录'),
  },
  'atomic-structure::at-spectrum': { 'at-calibrate-spectro': measure(null, 'spectro', 2500), 'at-align-line': measure(null, 'spectro', 2000), 'at-read-line': rec('自己读波长并记录') },
  'atomic-structure::at-rydberg': { 'at-calc-r3': rec('自己算完 R 再记'), 'at-calc-r4': rec('自己算完 R 再记'), 'at-calc-r5': rec('自己算完 R 再记'), 'at-calc-r6': rec('自己算完 R 再记') },
  'bonding::bd-solubility': {
    'bd-load-sample': scoop('bottles', 'tube', 1),
    'bd-add-water': { gesture: 'pour', from: 'water', to: 'tube', mode: 'target', targetMl: 5, rate: 5, pair: '蒸馏水 → 样品空试管' },
    'bd-shake-sample': shake('tube', 10),
  },
  'bonding::bd-conductivity': {
    'bd-load-conductivity-sample': scoop('bottles', 'tube', 1),
    'bd-prepare-conductivity': { gesture: 'pour', from: 'water', to: 'tube', mode: 'target', targetMl: 5, rate: 5, pair: '蒸馏水 → 可溶样品测试管' },
    'bd-test-conductivity': measure('tube', 'meter', 2000),
  },
  'bonding::bd-thermal': {
    'bd-load-thermal-sample': scoop('bottles', 'dish', 1),
    'bd-heat-300': heat('dish', 5000), 'bd-heat-800': heat('dish', 6000),
  },
  'bonding::bd-acid-id': {
    'bd-load-acid-sample': scoop('bottles', 'tube', 1),
    'bd-add-acid': { gesture: 'pour', from: 'acid', to: 'tube', mode: 'target', targetMl: 2, rate: 2, pair: '稀盐酸 → 样品空试管' },
  },
  'crystals::isotope-ms': { 'calibrate-ms': measure(null, 'ms', 2500), 'prepare-ms-sample': use('sample', 'probe'), 'inject-ms': use('probe', 'ms'), 'scan-ms': measure(null, 'ms', 6000), 'read-ms': rec('自己读峰位与丰度') },
  'crystals::sodium-pes': { 'calibrate-pes': measure(null, 'pes', 2500), 'load-pes-sample': scoop('sodium', 'chamber', 1), 'load-pes': use('chamber', 'pes'), 'scan-pes': measure(null, 'pes', 6000), 'read-pes': rec('自己读轨道峰') },
  'crystals::nacl-xrd': { 'calibrate-xrd': measure(null, 'xrd', 2500), 'load-xrd-sample': scoop('nacl', 'holder', 1), 'press-xrd': rub('pestle', 'holder', 6), 'load-xrd': use('holder', 'xrd'), 'scan-xrd': measure(null, 'xrd', 6000), 'read-xrd': rec('自己读 2θ 与 (hkl)') },
  'crystals::density-cell': {
    'weigh-density-empty': measure('density', 'balance', 2500),
    'load-density-sample': scoop('nacl', 'density', 1),
    'weigh-density-loaded': measure('density', 'balance', 2500),
    'measure-density-volume': { gesture: 'fill', to: 'density', rate: 5, window: [9.95, 10.05], overMl: 10.2, pair: '量筒 → 密度瓶等效体积' },
    'measure-density': rec('根据两次称量与体积自己算密度'),
    'count-cell': rec('按共享规则自己数晶胞，再记录'),
  },
  'coordination::co-ammonia': {
    'co-measure-cu': { gesture: 'pour', from: 'cuso4', to: 'pipette', mode: 'target', targetMl: 2, rate: 2, pair: 'CuSO₄ → 空移液管' },
    'co-load-cu': { gesture: 'pour', from: 'pipette', to: 'tube', mode: 'empty', rate: 2, pair: '铜液移液管 → 空试管' },
    'co-ammonia-drop': { gesture: 'drop', from: 'ammonia', to: 'tube', dropMl: 0.05, drops: 1, repeat: true, pair: '浓氨水 → 铜溶液' },
  },
  'coordination::co-ratio': {
    'co-ratio-measure-cu': { gesture: 'pour', from: 'cuso4', to: 'cu-cylinder', mode: 'target', targetMl: 10, rate: 5, pair: 'CuSO₄ 母液 → 空量筒' },
    'co-ratio-add-cu': { gesture: 'pour', from: 'cu-cylinder', to: 'flask', mode: 'empty', rate: 5, pair: '铜液量筒 → 空容量瓶' },
    'co-ratio-measure-ammonia': { gesture: 'pour', from: 'ammonia', to: 'ammonia-cylinder', stopOnRelease: true, rate: 2, pair: '氨水母液 → 空量筒' },
    'co-ratio-add-ammonia': { gesture: 'pour', from: 'ammonia-cylinder', to: 'flask', mode: 'empty', rate: 3, pair: '氨水量筒 → 铜液容量瓶' },
    'co-ratio-mix': shake('flask', 10),
    'co-ratio-fill-cuvette': { gesture: 'pour', from: 'flask', to: 'cuvette', mode: 'empty', rate: 8, pair: '本份溶液 → 空比色皿' },
    'co-ratio-collect': measure('cuvette', 'spectro', 4000),
    'co-ratio-empty': { gesture: 'pour', from: 'cuvette', to: 'waste', mode: 'empty', rate: 8, pair: '测完溶液 → 废液杯' },
  },
  'coordination::co-silver': {
    'co-load-agcl-silver': { gesture: 'pour', from: 'agno3', to: 'tube-a', mode: 'target', targetMl: 5, rate: 5, pair: 'AgNO₃ → 空管 A' },
    'co-load-agcl-chloride': { gesture: 'pour', from: 'nacl', to: 'tube-a', mode: 'target', targetMl: 5, rate: 5, pair: 'NaCl → AgNO₃ 管' },
    'co-prepare-agcl': stir('tube-a', 3),
    'co-add-dilute-agcl': { gesture: 'drop', from: 'dilute-ammonia', to: 'tube-a', dropMl: 0.1, manualDone: true, minDrops: 3, pair: '稀氨水 → AgCl' },
    'co-add-ammonia-agcl': { gesture: 'drop', from: 'conc-ammonia', to: 'tube-a', dropMl: 0.1, manualDone: true, minDrops: 3, pair: '浓氨水 → AgCl' },
    'co-load-agi-silver': { gesture: 'pour', from: 'agno3', to: 'tube-b', mode: 'target', targetMl: 5, rate: 5, pair: 'AgNO₃ → 空管 B' },
    'co-load-agi-iodide': { gesture: 'pour', from: 'ki', to: 'tube-b', mode: 'target', targetMl: 5, rate: 5, pair: 'KI → AgNO₃ 管' },
    'co-prepare-agi': stir('tube-b', 3),
    'co-add-ammonia-agi': { gesture: 'drop', from: 'conc-ammonia', to: 'tube-b', dropMl: 0.1, manualDone: true, minDrops: 3, pair: '浓氨水 → AgI' },
  },
  'coordination::co-constant': { 'co-calc-edta-k': rec('自己算完转化 K 再记'), 'co-calc-fixing-k': rec('自己算完转化 K 再记') },
  'elements::el-s-block': {
    'el-weigh-metal': measure('metal', 'balance', 2500),
    'el-polish-metal': rub('paper', 'metal', 6),
    'el-add-water': { gesture: 'pour', from: 'water', to: 'beaker', mode: 'target', targetMl: 50, rate: 10, pair: '蒸馏水 → 空反应烧杯' },
    'el-load-metal': use('metal', 'beaker'),
    'el-react-water': stir('beaker', 3),
    'el-collect-hydrogen': measure('beaker', 'tube', 4000),
    'el-test-hydrogen': use('splint', 'tube'),
    'el-clean-wire': heat('loop', 4000),
    'el-load-flame-sample': use('loop', 'beaker'),
    'el-test-flame': heat('loop', 3000),
  },
  'elements::el-gases': {
    'el-load-limewater': { gesture: 'pour', from: 'limewater-stock', to: 'limewater', mode: 'target', targetMl: 10, rate: 5, pair: '石灰水 → 空检验管' },
    'el-connect-co2': use('co2', 'limewater'),
    'el-pass-co2': measure('co2', 'limewater', 4000),
    'el-load-ammonia-rod': use('nh3', 'rod-a'),
    'el-load-hcl-rod': use('hcl', 'rod-b'),
    'el-test-ammonia': use('rod-a', 'rod-b'),
    'el-load-h2o2': { gesture: 'pour', from: 'h2o2', to: 'generator', mode: 'target', targetMl: 10, rate: 5, pair: 'H₂O₂ → 空发生器' },
    'el-add-catalyst': scoop('mno2', 'generator', 1),
    'el-assemble-oxygen': use('generator', 'gas-jar'),
    'el-generate-oxygen': shake('generator', 6),
    'el-collect-oxygen': measure('generator', 'gas-jar', 4000),
    'el-test-oxygen': use('splint', 'gas-jar'),
  },
  'elements::el-halogens': {
    'el-load-halide': { gesture: 'pour', from: 'halide', to: 'tube', mode: 'target', targetMl: 10, rate: 5, pair: '卤离子 → 空分液试管' },
    'el-measure-oxidant': { gesture: 'pour', from: 'oxidant', to: 'cylinder', stopOnRelease: true, rate: 2, pair: '卤素单质 → 空量筒' },
    'el-add-oxidant': { gesture: 'pour', from: 'cylinder', to: 'tube', mode: 'empty', rate: 3, pair: '氧化剂量筒 → 卤离子试管' },
    'el-add-organic': { gesture: 'pour', from: 'organic', to: 'tube', mode: 'target', targetMl: 2, rate: 2, pair: '有机萃取剂 → 分液试管' },
    'el-mix-halogens': shake('tube', 10),
    'el-observe-halogen': rec('记录有机层颜色与理论产量'),
  },
  'elements::el-transition': {
    'el-load-metal-solution': { gesture: 'pour', from: 'metal-solution', to: 'tube', mode: 'target', targetMl: 5, rate: 5, pair: '金属盐 → 空反应试管' },
    'el-measure-ligand': { gesture: 'pour', from: 'ligand', to: 'pipette', stopOnRelease: true, rate: 0.5, pair: '配体 → 空移液管' },
    'el-add-ligand': { gesture: 'pour', from: 'pipette', to: 'tube', mode: 'empty', rate: 0.5, pair: '配体移液管 → 金属盐试管' },
    'el-mix-complex': shake('tube', 10),
    'el-observe-complex': rec('记录配位颜色或沉淀—溶解现象'),
    'el-insert-electrodes': use('electrodes', 'tube'),
    'el-record-redox': measure('tube', 'potentiometer', 2000),
  },
};

export function getGesture(lab, stage, opId) {
  return GESTURES[`${lab.module}::${stage.id}`]?.[opId] ?? rec();
}
