export const ELEMENTS = {
  H: { name: '氢', color: '#bdceca', radius: 0.28, atomicNumber: 1 },
  C: { name: '碳', color: '#455761', radius: 0.4, atomicNumber: 6 },
  N: { name: '氮', color: '#5878e8', radius: 0.42, atomicNumber: 7 },
  O: { name: '氧', color: '#ed725e', radius: 0.44, atomicNumber: 8 },
  Na: { name: '钠', color: '#8874df', radius: 0.48, atomicNumber: 11 },
  Cl: { name: '氯', color: '#45bd78', radius: 0.5, atomicNumber: 17 },
  Cu: { name: '铜', color: '#e89a68', radius: 0.5, atomicNumber: 29 },
  Zn: { name: '锌', color: '#a8bac8', radius: 0.5, atomicNumber: 30 },
  Fe: { name: '铁', color: '#d69a75', radius: 0.5, atomicNumber: 26 },
};

export const MOLECULES = {
  water: {
    name: '水',
    formula: 'H₂O',
    geometry: '角形（V 形）',
    angle: '104.5°',
    atoms: [
      { element: 'O', position: [0, 0.35, 0] },
      { element: 'H', position: [-1.12, -0.55, 0] },
      { element: 'H', position: [1.12, -0.55, 0] },
    ],
    bonds: [[0, 1], [0, 2]],
    note: '氧原子有两对孤对电子；图中仅展示原子与成键关系。',
  },
  co2: {
    name: '二氧化碳',
    formula: 'CO₂',
    geometry: '直线形',
    angle: '180°',
    atoms: [
      { element: 'C', position: [0, 0, 0] },
      { element: 'O', position: [-1.65, 0, 0] },
      { element: 'O', position: [1.65, 0, 0] },
    ],
    bonds: [[0, 1], [0, 2]],
    note: '双键在模型中用单根连接杆简化表示，连接杆粗细不代表键级。',
  },
  methane: {
    name: '甲烷',
    formula: 'CH₄',
    geometry: '四面体形',
    angle: '109.5°',
    atoms: [
      { element: 'C', position: [0, 0, 0] },
      { element: 'H', position: [1, 1, 1] },
      { element: 'H', position: [-1, -1, 1] },
      { element: 'H', position: [-1, 1, -1] },
      { element: 'H', position: [1, -1, -1] },
    ],
    bonds: [[0, 1], [0, 2], [0, 3], [0, 4]],
    note: '四个 C—H 键指向四面体的四个顶点。',
  },
  ammonia: {
    name: '氨',
    formula: 'NH₃',
    geometry: '三角锥形',
    angle: '约 107°',
    atoms: [
      { element: 'N', position: [0, 0.55, 0] },
      { element: 'H', position: [-1.1, -0.55, 0.7] },
      { element: 'H', position: [1.1, -0.55, 0.7] },
      { element: 'H', position: [0, -0.55, -1.1] },
    ],
    bonds: [[0, 1], [0, 2], [0, 3]],
    note: '氮原子的一对孤对电子未画成原子；它使分子构型不是平面三角形。',
  },
};
