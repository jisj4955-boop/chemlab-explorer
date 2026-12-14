const TAU = Math.PI * 2;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const COLORS = {
  carbon: '#f4c76c',
  oxygen: '#ef8f91',
  hydrogen: '#f4f0df',
  ion: '#83dbe2',
  green: '#79cfa5',
  text: '#edf4f6',
  muted: '#a9bfca',
};

const SCENES = [
  { title: '01｜原子诞生', caption: '电子不是轨道线条，而是一团明暗起伏的概率云。' },
  { title: '02｜成键与晶体', caption: '电子云重叠：近处连成石墨层，远处浮现金刚石晶格。' },
  { title: '03｜燃烧与气体运动', caption: '氧分子越过能垒，碳成为 CO₂；暖色光波把能量带向气室。' },
  { title: '04｜溶解与酸碱平衡', caption: 'CO₂ ⇌ H₂CO₃ ⇌ HCO₃⁻ ⇌ CO₃²⁻，组成随 pH 持续互转。' },
  { title: '05｜沉淀与晶体生长', caption: 'Ca²⁺ 与 CO₃²⁻ 形成晶核；晶体长大，表面也仍有离子离开。' },
  { title: '06｜进入生命，回到大气', caption: '光点驱动光合作用，碳进入糖；呼吸再把它送回气体星云。' },
];

function rng(seed) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function rgba(hex, alpha) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${value >> 16},${(value >> 8) & 255},${value & 255},${alpha})`;
}

function dot(ctx, x, y, radius, color, alpha = 1, glow = 0) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
  }
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function sphere(ctx, x, y, radius, color, alpha = 1) {
  const gradient = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, 1, x, y, radius);
  gradient.addColorStop(0, COLORS.hydrogen);
  gradient.addColorStop(0.22, color);
  gradient.addColorStop(1, rgba(color, 0.25));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = gradient;
  ctx.shadowColor = rgba(color, 0.65);
  ctx.shadowBlur = radius * 0.8;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function bond(ctx, a, b, color = COLORS.ion, alpha = 0.35, width = 1.2) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
  ctx.restore();
}

function text(ctx, value, x, y, size = 16, color = COLORS.text, align = 'left', alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${Math.max(16, size)}px "Times New Roman", Times, KaiTi, "Kaiti SC", STKaiti, "楷体", serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.restore();
}

/** 按字形实际墨迹包围盒居中，避免不同字体的 side bearing 让字偏到一边。 */
function centeredText(ctx, value, cx, cy, size = 16, color = COLORS.text, alpha = 1, halo = null) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${Math.max(16, size)}px "Times New Roman", Times, KaiTi, "Kaiti SC", STKaiti, "楷体", serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText(value);
  const left = metrics.actualBoundingBoxLeft ?? 0;
  const right = metrics.actualBoundingBoxRight ?? metrics.width;
  const ascent = metrics.actualBoundingBoxAscent ?? size * 0.34;
  const descent = metrics.actualBoundingBoxDescent ?? 0;
  const x = cx - (left + right) / 2 + left;
  const y = cy + (ascent - descent) / 2;
  if (halo) {
    ctx.lineWidth = size * 0.12;
    ctx.strokeStyle = halo;
    ctx.lineJoin = 'round';
    ctx.strokeText(value, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.restore();
}

function polygon(ctx, points, fill, stroke, alpha = 1) {
  if (!points.length) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  points.slice(1).forEach((point) => ctx.lineTo(point[0], point[1]));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

export class CarbonJourneyField {
  constructor(container) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'carbon-journey-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', '跟随一颗碳粒子，连续经历原子、成键、燃烧、溶解、沉淀和生命循环');
    this.container.replaceChildren(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.time = 0;
    this.last = 0;
    this.raf = 0;
    this.width = 0;
    this.height = 0;
    this.sceneDuration = 4.6;
    this.transitionDuration = 1.15;
    this.random = rng(20261213);
    this.stars = Array.from({ length: 95 }, () => ({
      x: this.random(), y: this.random(), r: 0.4 + this.random() * 1.5, phase: this.random() * TAU,
    }));
    this.cloud = Array.from({ length: 170 }, () => {
      const angle = this.random() * TAU;
      const radius = Math.sqrt(this.random());
      return { angle, radius, size: 0.6 + this.random() * 1.7, phase: this.random() * TAU };
    });
    this.gas = Array.from({ length: 30 }, () => ({
      x: this.random() * 660 - 330,
      y: this.random() * 390 - 195,
      vx: (this.random() - 0.5) * 42,
      vy: (this.random() - 0.5) * 42,
      oxygen: this.random() > 0.66,
      phase: this.random() * TAU,
    }));
    this.water = Array.from({ length: 12 }, (_, index) => ({
      angle: index / 12 * TAU + this.random() * 0.25,
      radius: 105 + this.random() * 120,
      speed: 0.05 + this.random() * 0.08,
    }));
    this.graphite = [];
    for (let layer = -1; layer <= 1; layer += 1) {
      for (let row = -2; row <= 2; row += 1) {
        for (let col = -3; col <= 3; col += 1) {
          const x = (col + (Math.abs(row) % 2) * 0.5) * 34;
          const y = row * 29 + layer * 62;
          if (Math.abs(x) + Math.abs(row * 15) > 145) continue;
          this.graphite.push({ x, y, layer, row, col });
        }
      }
    }
    this.diamond = [];
    for (let x = -1; x <= 1; x += 1) {
      for (let y = -1; y <= 1; y += 1) {
        for (let z = -1; z <= 1; z += 1) {
          if ((x + y + z) % 2 === 0) this.diamond.push({ x, y, z });
        }
      }
    }
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.tick = this.tick.bind(this);
    this.raf = requestAnimationFrame(this.tick);
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.dpr = dpr;
  }

  tick(timestamp) {
    const delta = this.last ? Math.min(0.05, Math.max(0, (timestamp - this.last) / 1000)) : 0;
    this.last = timestamp;
    this.time += delta;
    this.draw();
    this.raf = requestAnimationFrame(this.tick);
  }

  drawBackground(ctx, w, h) {
    const gradient = ctx.createRadialGradient(w * 0.72, h * 0.45, 0, w * 0.72, h * 0.45, Math.max(w, h) * 0.72);
    gradient.addColorStop(0, '#10233a');
    gradient.addColorStop(0.42, '#081426');
    gradient.addColorStop(1, '#040913');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (const star of this.stars) {
      const drift = Math.sin(this.time * 0.12 + star.phase) * 4;
      const alpha = 0.16 + 0.28 * (0.5 + 0.5 * Math.sin(this.time * 0.8 + star.phase));
      dot(ctx, star.x * w + drift, star.y * h, star.r, COLORS.ion, alpha, 3);
    }
  }

  drawNarrative(ctx, index, next, blend, mobile) {
    const x = mobile ? 22 : this.width * 0.515;
    const y = mobile ? 22 : 34;
    const align = 'left';
    const lineWidth = mobile ? this.width - 44 : this.width * 0.43;
    const drawOne = (sceneIndex, alpha, offset, captionAlpha = 1) => {
      if (alpha <= 0.001) return;
      const scene = SCENES[sceneIndex];
      text(ctx, scene.title, x, y + 18 + offset, 23, COLORS.text, align, alpha);
      if (captionAlpha <= 0.001) return;
      ctx.save();
      ctx.font = '16px "Times New Roman", Times, KaiTi, "Kaiti SC", STKaiti, "楷体", serif';
      const lines = [];
      let line = '';
      for (const character of scene.caption) {
        if (line && ctx.measureText(line + character).width > lineWidth) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
      if (line) lines.push(line);
      ctx.restore();
      lines.slice(0, 2).forEach((captionLine, lineIndex) => {
        text(ctx, captionLine, x, y + 51 + lineIndex * 21 + offset, 16, COLORS.muted, align, captionAlpha * 0.96);
      });
    };
    const captionIn = Math.min(1, Math.max(0, (blend - 0.42) / 0.16));
    const captionOut = Math.min(1, Math.max(0, (0.58 - blend) / 0.16));
    drawOne(index, (1 - blend) ** 2.2, -12 * blend, captionOut);
    drawOne(next, blend ** 2.2, 12 * (1 - blend), captionIn);
    const progressY = y + 96;
    const cycle = (this.time % (SCENES.length * this.sceneDuration)) / (SCENES.length * this.sceneDuration);
    ctx.save();
    ctx.strokeStyle = rgba(COLORS.ion, 0.18);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, progressY);
    ctx.lineTo(x + lineWidth, progressY);
    ctx.stroke();
    ctx.strokeStyle = rgba(COLORS.carbon, 0.75);
    ctx.beginPath();
    ctx.moveTo(x, progressY);
    ctx.lineTo(x + lineWidth * cycle, progressY);
    ctx.stroke();
    ctx.restore();
  }

  drawAtom(ctx, progress, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const spread = lerp(34, 112, smooth(progress * 1.4));
    for (const particle of this.cloud) {
      const angle = particle.angle + this.time * 0.035;
      const radius = spread * particle.radius;
      const x = Math.cos(angle) * radius * 1.15;
      const y = Math.sin(angle) * radius * 0.78;
      const flicker = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 2.2 + particle.phase));
      dot(ctx, x, y, particle.size, COLORS.ion, flicker * smooth(progress * 2), 5);
    }
    for (let index = 0; index < 6; index += 1) {
      const angle = index / 6 * TAU + this.time * 0.08;
      dot(ctx, Math.cos(angle) * 12, Math.sin(angle) * 9, 4.2, index % 2 ? COLORS.carbon : COLORS.hydrogen, 0.85, 8);
    }
    text(ctx, '6p⁺ · 6n⁰', 24, 19, 16, COLORS.carbon, 'left', 0.8);
    text(ctx, '|ψ|²', -118, -92, 20, COLORS.ion, 'left', 0.72);
    ctx.restore();
  }

  drawBonding(ctx, progress, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const assemble = smooth(progress * 1.45);
    const nodes = this.graphite.map((node) => ({
      ...node,
      px: node.x * lerp(1.75, 1, assemble),
      py: node.y * lerp(1.65, 1, assemble),
    }));
    for (let a = 0; a < nodes.length; a += 1) {
      for (let b = a + 1; b < nodes.length; b += 1) {
        if (nodes[a].layer !== nodes[b].layer) continue;
        const distance = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
        if (distance < 36) bond(ctx, [nodes[a].px, nodes[a].py], [nodes[b].px, nodes[b].py], COLORS.carbon, 0.22 * assemble, 1);
      }
    }
    for (const node of nodes) {
      sphere(ctx, node.px, node.py, node.layer === 0 ? 4.8 : 3.5, COLORS.carbon, 0.42 + assemble * 0.45);
      if (node.layer === 0 && this.cloud[node.col + 3]) {
        const cloud = this.cloud[node.col + 3];
        dot(ctx, node.px, node.py, 8 + cloud.radius * 5, COLORS.ion, 0.05, 10);
      }
    }
    const diamondNodes = this.diamond.map((node) => ({
      x: 180 + (node.x - node.y) * 24,
      y: -115 + (node.x + node.y) * 14 - node.z * 25,
      z: node.z,
    }));
    diamondNodes.forEach((node, index) => {
      diamondNodes.slice(index + 1).forEach((other) => {
        if (Math.hypot(node.x - other.x, node.y - other.y) < 42) bond(ctx, [node.x, node.y], [other.x, other.y], COLORS.ion, 0.16, 0.8);
      });
      dot(ctx, node.x, node.y, 3.4, COLORS.carbon, 0.42, 5);
    });
    text(ctx, '石墨 · 层状', -150, 132, 16, COLORS.carbon, 'left', 0.8);
    text(ctx, '金刚石 · 空间晶格', 92, -174, 16, COLORS.ion, 'left', 0.72);
    ctx.restore();
  }

  drawCombustion(ctx, progress, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (const particle of this.gas) {
      const wrap = (value, range) => ((value + range / 2) % range + range) % range - range / 2;
      const x = wrap(particle.x + this.time * particle.vx, 660);
      const y = wrap(particle.y + this.time * particle.vy, 390);
      if (Math.hypot(x, y) < 88) continue;
      if (particle.oxygen) {
        bond(ctx, [x - 7, y], [x + 7, y], COLORS.oxygen, 0.35, 2);
        sphere(ctx, x - 7, y, 4, COLORS.oxygen, 0.55);
        sphere(ctx, x + 7, y, 4, COLORS.oxygen, 0.55);
      } else {
        dot(ctx, x, y, 3.2, COLORS.ion, 0.5, 4);
      }
    }
    ctx.save();
    ctx.strokeStyle = rgba(COLORS.carbon, 0.42 * (1 - smooth(progress * 1.7)));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-145, 35);
    ctx.quadraticCurveTo(0, -125, 145, 35);
    ctx.stroke();
    ctx.restore();
    text(ctx, '活化能', -28, -105, 16, COLORS.carbon, 'left', 1 - smooth(progress * 1.7));
    const reaction = smooth((progress - 0.12) / 0.45);
    const left = [lerp(160, -62, reaction), lerp(-82, 0, reaction)];
    const right = [lerp(207, 62, reaction), lerp(-82, 0, reaction)];
    bond(ctx, [0, 0], left, COLORS.oxygen, 0.25 + reaction * 0.55, 2.4);
    bond(ctx, [0, 0], right, COLORS.oxygen, 0.25 + reaction * 0.55, 2.4);
    sphere(ctx, ...left, 11, COLORS.oxygen, 0.95);
    sphere(ctx, ...right, 11, COLORS.oxygen, 0.95);
    const release = smooth((progress - 0.4) / 0.5);
    for (let ring = 0; ring < 3; ring += 1) {
      const radius = 45 + ((release * 170 + ring * 55) % 180);
      ctx.save();
      ctx.globalAlpha *= (1 - radius / 240) * release * 0.55;
      ctx.strokeStyle = COLORS.carbon;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    text(ctx, 'O=C=O', -31, 39, 18, COLORS.hydrogen, 'left', reaction);
    ctx.restore();
  }

  drawSolution(ctx, progress, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const ph = 0.5 + 0.5 * Math.sin(this.time * 0.45);
    for (const molecule of this.water) {
      const angle = molecule.angle + this.time * molecule.speed;
      const x = Math.cos(angle) * molecule.radius;
      const y = Math.sin(angle) * molecule.radius * 0.68;
      dot(ctx, x, y, 15, COLORS.ion, 0.035 + ph * 0.025, 16);
      sphere(ctx, x, y, 4.5, COLORS.oxygen, 0.5);
      sphere(ctx, x - 7, y + 6, 2.5, COLORS.hydrogen, 0.7);
      sphere(ctx, x + 7, y + 6, 2.5, COLORS.hydrogen, 0.7);
    }
    const species = Math.floor(this.time / 2.1) % 4;
    const oxygenCount = species === 0 ? 2 : 3;
    for (let index = 0; index < oxygenCount; index += 1) {
      const angle = oxygenCount === 2 ? index * Math.PI : index / 3 * TAU - Math.PI / 2;
      const x = Math.cos(angle) * 63;
      const y = Math.sin(angle) * 63;
      bond(ctx, [0, 0], [x, y], COLORS.oxygen, 0.65, 2.2);
      sphere(ctx, x, y, 10, COLORS.oxygen, 0.92);
      if (species === 1 && index === 0) sphere(ctx, x + 13, y - 8, 5, COLORS.hydrogen, 0.9);
      if (species === 2 && index === 0) sphere(ctx, x + 13, y - 8, 5, COLORS.hydrogen, 0.9);
    }
    const names = ['CO₂(aq)', 'H₂CO₃', 'HCO₃⁻', 'CO₃²⁻'];
    text(ctx, names[species], -42, 105, 22, species > 1 ? COLORS.ion : COLORS.hydrogen, 'left', 0.9);
    text(ctx, `pH ${(6.4 + ph * 1.5).toFixed(1)}`, 92, -112, 17, ph > 0.5 ? COLORS.ion : COLORS.oxygen, 'left', 0.8);
    const protonAngle = this.time * 0.9;
    sphere(ctx, Math.cos(protonAngle) * 95, Math.sin(protonAngle) * 58, 4.5, COLORS.hydrogen, 0.9);
    ctx.restore();
  }

  drawPrecipitation(ctx, progress, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const growth = smooth(progress * 1.2);
    const approach = smooth(progress * 1.8);
    for (let index = 0; index < 3; index += 1) {
      const angle = index / 3 * TAU - Math.PI / 2;
      const x = Math.cos(angle) * 61;
      const y = Math.sin(angle) * 61;
      bond(ctx, [0, 0], [x, y], COLORS.oxygen, 0.55 * (1 - growth * 0.5), 2);
      sphere(ctx, x, y, 9, COLORS.oxygen, 0.82);
    }
    const calcium = [lerp(185, 82, approach), lerp(-126, -72, approach)];
    sphere(ctx, ...calcium, 9, COLORS.ion, 0.9);
    text(ctx, 'Ca²⁺', calcium[0] + 13, calcium[1] - 8, 16, COLORS.ion, 'left', 0.85);
    const layers = 0.4 + growth * 3.2;
    const nodes = [];
    for (let i = -3; i <= 3; i += 1) {
      for (let j = -3; j <= 3; j += 1) {
        const layer = Math.max(Math.abs(i), Math.abs(j));
        if (layer > layers) continue;
        const x = (i - j) * 30;
        const y = (i + j) * 18;
        const alphaIn = clamp(layers - layer + 0.4);
        nodes.push({ i, j, x, y, alphaIn });
      }
    }
    nodes.forEach((node, index) => {
      nodes.slice(index + 1).forEach((other) => {
        if (Math.abs(node.i - other.i) + Math.abs(node.j - other.j) === 1) {
          bond(ctx, [node.x, node.y], [other.x, other.y], COLORS.ion, 0.18 * node.alphaIn, 1);
        }
      });
      const color = (node.i + node.j) % 3 === 0 ? COLORS.carbon : (node.i + node.j) % 3 === 1 ? COLORS.oxygen : COLORS.ion;
      dot(ctx, node.x, node.y, 4.2, color, node.alphaIn * 0.72, 5);
    });
    polygon(ctx, [[-125, 0], [0, -76], [125, 0], [0, 76]], rgba(COLORS.ion, 0.035), rgba(COLORS.hydrogen, 0.38), growth);
    for (let index = 0; index < 4; index += 1) {
      const angle = index / 4 * TAU + 0.4;
      const distance = 90 + ((this.time * 18 + index * 24) % 95);
      dot(ctx, Math.cos(angle) * distance, Math.sin(angle) * distance * 0.6, 3.5, COLORS.ion, 0.35 + 0.25 * Math.sin(this.time + index), 5);
    }
    text(ctx, 'CaCO₃(s) ⇌ Ca²⁺ + CO₃²⁻', -135, 130, 17, COLORS.muted, 'left', 0.86);
    ctx.restore();
  }

  drawLife(ctx, progress, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const leaf = (side) => {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = rgba(COLORS.green, 0.12 + progress * 0.12);
      ctx.strokeStyle = rgba(COLORS.green, 0.6);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 110);
      ctx.bezierCurveTo(25, 20, 145, 10, 180, -82);
      ctx.bezierCurveTo(82, -80, 12, -18, 0, 110);
      ctx.fill();
      ctx.stroke();
      bond(ctx, [0, 110], [155, -56], COLORS.green, 0.45, 1.3);
      ctx.restore();
    };
    leaf(1);
    leaf(-1);
    const ring = [];
    for (let index = 0; index < 8; index += 1) {
      const angle = index / 8 * TAU;
      ring.push([-126 + Math.cos(angle) * 35, -85 + Math.sin(angle) * 35]);
    }
    ring.forEach((point, index) => {
      bond(ctx, point, ring[(index + 1) % ring.length], COLORS.green, 0.55, 2);
      dot(ctx, ...point, 3, COLORS.carbon, 0.65, 4);
    });
    sphere(ctx, -126, -85, 7 + Math.sin(this.time * 2) * 0.8, COLORS.ion, 0.95);
    text(ctx, 'Mg²⁺ · 叶绿素', -188, -139, 16, COLORS.green, 'left', 0.9);
    for (let index = 0; index < 7; index += 1) {
      const travel = (this.time * 0.28 + index / 7) % 1;
      dot(ctx, lerp(-245, -126, travel), lerp(-205, -85, travel), 3.2, COLORS.carbon, 0.35 + travel * 0.6, 8);
    }
    const sugar = [];
    for (let index = 0; index < 6; index += 1) {
      const angle = index / 6 * TAU;
      const point = [Math.cos(angle) * 64, Math.sin(angle) * 48];
      sugar.push(point);
      bond(ctx, [0, 0], point, COLORS.carbon, 0.2 + progress * 0.35, 1.5);
      sphere(ctx, ...point, index % 2 ? 6 : 7, index % 2 ? COLORS.oxygen : COLORS.carbon, 0.78);
    }
    sugar.forEach((point, index) => bond(ctx, point, sugar[(index + 1) % sugar.length], COLORS.hydrogen, 0.28, 1.2));
    text(ctx, '糖 · 碳进入生命', -74, 91, 17, COLORS.hydrogen, 'left', 0.9 * smooth(progress * 2));
    const respiration = smooth((progress - 0.5) / 0.45);
    for (let index = 0; index < 5; index += 1) {
      const angle = index / 5 * TAU + this.time * 0.08;
      const distance = 70 + respiration * (85 + index * 14);
      sphere(ctx, Math.cos(angle) * distance, Math.sin(angle) * distance * 0.65, 5, COLORS.oxygen, respiration * 0.6);
    }
    text(ctx, '呼吸 → CO₂ → 大气', 62, -126, 17, COLORS.muted, 'left', respiration * 0.9);
    ctx.restore();
  }

  drawScene(ctx, index, progress, alpha) {
    if (alpha <= 0.001) return;
    if (index === 0) this.drawAtom(ctx, progress, alpha);
    else if (index === 1) this.drawBonding(ctx, progress, alpha);
    else if (index === 2) this.drawCombustion(ctx, progress, alpha);
    else if (index === 3) this.drawSolution(ctx, progress, alpha);
    else if (index === 4) this.drawPrecipitation(ctx, progress, alpha);
    else this.drawLife(ctx, progress, alpha);
  }

  drawCarbon(ctx) {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.4);
    dot(ctx, 0, 0, 24 + pulse * 5, COLORS.carbon, 0.045, 24);
    sphere(ctx, 0, 0, 10.5 + pulse * 0.8, COLORS.carbon, 1);
    centeredText(ctx, 'C', 0, 0, 16, '#17202b', 0.92, 'rgba(255, 249, 235, .82)');
  }

  draw() {
    const ctx = this.ctx;
    if (!ctx || !this.width || !this.height) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawBackground(ctx, this.width, this.height);
    const mobile = this.width < 700;
    const total = SCENES.length * this.sceneDuration;
    const cycleTime = this.time % total;
    const index = Math.floor(cycleTime / this.sceneDuration);
    const local = cycleTime - index * this.sceneDuration;
    const next = (index + 1) % SCENES.length;
    const blend = smooth((local - (this.sceneDuration - this.transitionDuration)) / this.transitionDuration);
    const focalX = mobile ? this.width * 0.5 : this.width * 0.72;
    const focalY = mobile ? this.height * 0.59 : this.height * 0.53;
    const scale = clamp(Math.min(this.width, this.height) / 510, 0.64, 1.18);
    ctx.save();
    ctx.translate(focalX, focalY);
    ctx.scale(scale, scale);
    this.drawScene(ctx, index, local / this.sceneDuration, 1 - blend);
    this.drawScene(ctx, next, 0, blend);
    this.drawCarbon(ctx);
    ctx.restore();
    this.drawNarrative(ctx, index, next, blend, mobile);
    const legendX = mobile ? 22 : this.width * 0.515;
    const legendY = this.height - 22;
    text(ctx, 'C 暖金   O 柔红   H 乳白   离子 淡青', legendX, legendY, 16, COLORS.muted, 'left', 0.72);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.canvas.remove();
  }
}
