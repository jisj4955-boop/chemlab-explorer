const TAU = Math.PI * 2;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const tri = (value) => {
  const wrapped = ((value % 2) + 2) % 2;
  return wrapped <= 1 ? wrapped : 2 - wrapped;
};

const PALETTES = {
  stoichiometry: ['#7ce7d4', '#a4c7ff', '#f2cf8a'],
  gases: ['#8bdcff', '#77edd3', '#ffd27f'],
  phase: ['#91caff', '#bba6ff', '#d9fbff'],
  solutions: ['#6fe4de', '#72b9ff', '#d4b7ff'],
  thermo: ['#ffb26e', '#ff7d79', '#ffd893'],
  equilibrium: ['#7ee0c1', '#9aa7ff', '#f1c780'],
  kinetics: ['#ffc878', '#fd8b8b', '#92e1cf'],
  acids: ['#ff98b6', '#b99aff', '#75ded0'],
  precipitation: ['#9db8ff', '#c4a1ef', '#efd093'],
  redox: ['#ffbc76', '#75d9ff', '#f9df8b'],
  'atomic-structure': ['#9aabff', '#77e4d3', '#e3b0ff'],
  bonding: ['#81ddc5', '#88baff', '#f2b4d0'],
  crystals: ['#8be0db', '#9eaaff', '#e7c386'],
  coordination: ['#d3a1ff', '#75daca', '#f3bd82'],
  elements: ['#e7c77d', '#8cdcc8', '#9ab9ff'],
  society: ['#79d6a4', '#78bde8', '#e7c77d'],
  achievement: ['#f8d588', '#ffedbd', '#8de5cf'],
  'night-owl': ['#a8b7ff', '#e7ddad', '#7185c8'],
  'clock-prophet': ['#89a9ff', '#bba1ff', '#72ddd0'],
  'triad-na': ['#72e0ce', '#ffcf7d', '#a8b5ff'],
  'zero-offset': ['#b3a1ff', '#75e1d1', '#e4edff'],
};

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
  ctx.globalAlpha = alpha;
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
  const gradient = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.08, x, y, radius);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.2, color);
  gradient.addColorStop(1, rgba(color, 0.32));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.shadowColor = rgba(color, 0.6);
  ctx.shadowBlur = radius * 0.7;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function stroke(ctx, points, color, width = 1, alpha = 1, dash = []) {
  if (!points.length) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  points.slice(1).forEach((point) => ctx.lineTo(point[0], point[1]));
  ctx.stroke();
  ctx.restore();
}

function curve(ctx, points, color, width = 1, alpha = 1, dash = []) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  ctx.bezierCurveTo(...points[1], ...points[2], ...points[3]);
  ctx.stroke();
  ctx.restore();
}

function cubicPoint(points, t) {
  const u = 1 - t;
  return [
    u ** 3 * points[0][0] + 3 * u ** 2 * t * points[1][0] + 3 * u * t ** 2 * points[2][0] + t ** 3 * points[3][0],
    u ** 3 * points[0][1] + 3 * u ** 2 * t * points[1][1] + 3 * u * t ** 2 * points[2][1] + t ** 3 * points[3][1],
  ];
}

function label(ctx, text, x, y, color = '#b9d8df', size = 16, align = 'left') {
  ctx.save();
  ctx.font = `${Math.max(16, size)}px "Times New Roman", Times, KaiTi, "Kaiti SC", STKaiti, "楷体", serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function caption(ctx, text, width, color) {
  ctx.save();
  const transform = ctx.getTransform();
  ctx.setTransform(transform.a, 0, 0, transform.d, 0, 0);
  ctx.font = '16px "Times New Roman", Times, KaiTi, "Kaiti SC", STKaiti, "楷体", serif';
  const maxWidth = width - 50;
  const lines = [];
  let line = '';
  for (const char of text) {
    if (line && ctx.measureText(line + char).width > maxWidth) {
      lines.push(line);
      line = char;
    } else line += char;
  }
  if (line) lines.push(line);
  ctx.fillStyle = color;
  lines.forEach((item, index) => label(ctx, item, 25, 26 + index * 21, color, 16));
  ctx.restore();
}

function project(point, cx, cy, scale, angle = 0) {
  const [x, y, z] = point;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rx = x * cos - z * sin;
  const rz = x * sin + z * cos;
  return [cx + (rx - rz * 0.22) * scale, cy + (y + rz * 0.18) * scale, rz];
}

function introTarget(kind, index, count, width, height) {
  if (kind === 0) {
    const atom = index % 7;
    const local = Math.floor(index / 7);
    const angle = local * 2.39996;
    const radius = Math.sqrt(local / Math.ceil(count / 7)) * 17;
    return [width * (0.38 + atom * 0.066) + Math.cos(angle) * radius, height * 0.44 + Math.sin(atom * 1.7) * 17 + Math.sin(angle) * radius];
  }
  if (kind === 1) {
    const molecule = index % 3;
    const local = Math.floor(index / 3);
    const atom = local % 3;
    const offsets = [[0, -11], [-18, 12], [18, 12]];
    const angle = local * 2.39996;
    const radius = 5.5 * Math.sqrt((local % 11) / 11);
    return [width * (0.44 + molecule * 0.16) + offsets[atom][0] + Math.cos(angle) * radius, height * 0.42 + offsets[atom][1] + Math.sin(angle) * radius];
  }
  const columns = 10;
  const cell = index % (columns * 4);
  const col = cell % columns;
  const row = Math.floor(cell / columns);
  const jitter = Math.floor(index / (columns * 4));
  return [width * 0.38 + col * width * 0.039 + Math.sin(jitter * 2.4) * 2.5, height * 0.24 + row * height * 0.15 + Math.cos(jitter * 2.4) * 2.5];
}

function drawIntro(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const phase = (t % 13) / 13;
  const assembly = smooth((phase - 0.08) / 0.16) * (1 - smooth((phase - 0.9) / 0.1));
  const morph = clamp((phase - 0.2) / 0.58) * 2;
  const from = Math.min(1, Math.floor(morph));
  const blend = smooth(morph - from);
  const count = Math.min(105, dust.length);
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const p = dust[i];
    const a = introTarget(from, i, count, w, h);
    const b = introTarget(from + 1, i, count, w, h);
    const target = [lerp(a[0], b[0], blend), lerp(a[1], b[1], blend)];
    const source = [p.x * w + Math.sin(t * 0.35 + p.phase) * 13, p.y * h + Math.cos(t * 0.28 + p.phase) * 10];
    const x = lerp(source[0], target[0], assembly);
    const y = lerp(source[1], target[1], assembly);
    points.push([x, y]);
    dot(ctx, x, y, p.r + assembly * 0.35, colors[p.color], 0.22 + assembly * 0.62, assembly * 5);
  }
  if (morph > 0.65 && morph < 1.45) {
    for (let m = 0; m < 3; m += 1) {
      const indexes = [m, m + 3, m + 6];
      stroke(ctx, [points[indexes[0]], points[indexes[1]]], colors[0], 2, 0.55);
      stroke(ctx, [points[indexes[0]], points[indexes[2]]], colors[0], 2, 0.55);
    }
  }
  if (morph > 1.45) {
    const alpha = smooth((morph - 1.45) / 0.45) * 0.35;
    for (let row = 0; row < 4; row += 1) {
      const rowPoints = Array.from({ length: 10 }, (_, col) => introTarget(2, row * 10 + col, count, w, h));
      stroke(ctx, rowPoints, colors[0], 1, alpha);
    }
  }
  const text = phase < 0.2 ? '星尘重新聚拢' : morph < 0.65 ? '原子出现' : morph < 1.45 ? '原子组成分子' : '分子堆成材料';
  caption(ctx, text, w, colors[0]);
}

function drawGases(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const temperature = 0.5 + 0.5 * Math.sin(t * 0.5);
  const speed = 0.12 + temperature * 0.13;
  const compression = 0.5 + 0.5 * Math.sin(t * 0.22 + 1);
  const left = w * 0.29;
  const right = w * (0.92 - compression * 0.13);
  const top = 49;
  const bottom = h - 29;
  const gradient = ctx.createLinearGradient(left, top, right, bottom);
  gradient.addColorStop(0, 'rgba(108,204,238,.08)');
  gradient.addColorStop(1, `rgba(255,197,109,${0.05 + temperature * 0.13})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(left, top, right - left, bottom - top);
  ctx.save();
  ctx.strokeStyle = rgba(colors[0], 0.55);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.restore();
  const pistonY = top - 12 - compression * 6;
  stroke(ctx, [[left - 4, pistonY], [right + 4, pistonY]], colors[2], 3, 0.8);
  stroke(ctx, [[(left + right) / 2, 17], [(left + right) / 2, pistonY]], colors[2], 3, 0.65);
  dust.slice(0, 64).forEach((p, index) => {
    const direction = index % 2 ? 1 : -1;
    const nx = tri(p.x + t * speed * (0.55 + p.speed * 18) * direction);
    const ny = tri(p.y + t * speed * (0.7 + p.speed * 12) * (index % 3 ? 1 : -1));
    const x = lerp(left + 7, right - 7, nx);
    const y = lerp(top + 7, bottom - 7, ny);
    const previousX = lerp(left + 7, right - 7, tri(p.x + (t - 0.07) * speed * (0.55 + p.speed * 18) * direction));
    const previousY = lerp(top + 7, bottom - 7, tri(p.y + (t - 0.07) * speed * (0.7 + p.speed * 12) * (index % 3 ? 1 : -1)));
    const color = temperature > 0.62 ? colors[2] : colors[p.color % 2];
    stroke(ctx, [[previousX, previousY], [x, y]], color, 1.3, 0.22);
    dot(ctx, x, y, 1.5 + p.r * 0.55, color, 0.85, 5);
    if (nx < 0.025 || nx > 0.975 || ny < 0.035 || ny > 0.965) dot(ctx, x, y, 5, color, 0.18, 10);
  });
  const pressure = Math.round(82 + temperature * 30 + compression * 18);
  label(ctx, `T ${Math.round(273 + temperature * 90)} K`, right - 3, top - 18, colors[2], 12, 'right');
  caption(ctx, `碰撞撞出压强 · p ${pressure} kPa`, w, colors[0]);
}

function drawPhase(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const disorder = 0.5 + 0.5 * Math.sin(t * 0.48);
  const count = 64;
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const solid = [w * 0.4 + col * w * 0.043, h * 0.28 + row * h * 0.083];
    const p = dust[i];
    const gas = [w * (0.3 + p.x * 0.62), 43 + p.y * (h - 76)];
    const liquid = [solid[0] + Math.sin(t * 1.2 + i) * 10, solid[1] + Math.cos(t + i * 0.7) * 7 + row * 2];
    const q = disorder < 0.5 ? smooth(disorder * 2) : smooth((disorder - 0.5) * 2);
    const a = disorder < 0.5 ? solid : liquid;
    const b = disorder < 0.5 ? liquid : gas;
    const point = [lerp(a[0], b[0], q), lerp(a[1], b[1], q)];
    points.push(point);
    dot(ctx, point[0], point[1], 2.2, colors[i % colors.length], 0.55 + (1 - disorder) * 0.35, 5);
  }
  if (disorder < 0.48) {
    const alpha = (1 - disorder * 2) * 0.42;
    for (let row = 0; row < 8; row += 1) stroke(ctx, points.slice(row * 8, row * 8 + 8), colors[0], 1, alpha);
    for (let col = 0; col < 8; col += 1) stroke(ctx, Array.from({ length: 8 }, (_, row) => points[row * 8 + col]), colors[1], 1, alpha);
  }
  const text = disorder < 0.25 ? '晶体排列紧密' : disorder < 0.62 ? '结构松动，开始流动' : '分子散开成雾';
  caption(ctx, text, w, colors[0]);
}

function drawSolutions(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const crystal = [w * 0.42, h * 0.65];
  for (let i = 0; i < 28; i += 1) {
    const col = i % 7;
    const row = Math.floor(i / 7);
    dot(ctx, crystal[0] + (col - 3) * 12, crystal[1] + (row - 1.5) * 12, 3.2, colors[2], 0.8, 4);
  }
  dust.slice(0, 66).forEach((p, index) => {
    const life = (t * (0.055 + p.speed) + index / 66) % 1;
    const source = [crystal[0] + ((index % 7) - 3) * 12, crystal[1] + (Math.floor(index / 7) % 4 - 1.5) * 12];
    const destination = [w * (0.55 + p.x * 0.37), 46 + p.y * (h - 80)];
    const travel = smooth(clamp(life / 0.72));
    const x = lerp(source[0], destination[0], travel) + Math.sin(t + p.phase) * 8 * travel;
    const y = lerp(source[1], destination[1], travel) + Math.cos(t * 0.8 + p.phase) * 7 * travel;
    const hydration = 1 + 4 * Math.sin(Math.PI * clamp(life / 0.5));
    dot(ctx, x, y, 2.2, colors[index % 2], 1 - smooth((life - 0.82) / 0.18), 6);
    if (life < 0.5) {
      ctx.save();
      ctx.strokeStyle = rgba(colors[0], 0.25 * (1 - life * 2));
      ctx.beginPath();
      ctx.arc(x, y, hydration + 5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  });
  caption(ctx, '水合、扩散，也可能重新结晶', w, colors[0]);
}

function energyY(x, w, h, catalyzed = false) {
  const u = clamp((x - w * 0.25) / (w * 0.58));
  const base = h * 0.72 - Math.sin(u * Math.PI) * h * (catalyzed ? 0.23 : 0.43);
  return base - Math.sin(u * TAU) * 8;
}

function drawThermo(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const points = Array.from({ length: 65 }, (_, i) => {
    const x = w * 0.24 + i / 64 * w * 0.62;
    const u = i / 64;
    const y = h * 0.65 - Math.sin(u * Math.PI * 1.4) * h * 0.19 + Math.sin(u * Math.PI * 3) * 18 + u * 25;
    return [x, y];
  });
  stroke(ctx, points, colors[0], 2, 0.65);
  const minimum = points.reduce((best, point) => point[1] > best[1] ? point : best, points[0]);
  dot(ctx, minimum[0], minimum[1], 13, colors[2], 0.12, 18);
  dust.slice(0, 42).forEach((p, index) => {
    const q = (p.x + t * (0.025 + p.speed)) % 1;
    const gather = smooth((q - 0.5) / 0.5);
    const pointIndex = Math.min(points.length - 1, Math.floor(lerp(q * 64, 48 + Math.sin(index) * 8, gather)));
    const point = points[Math.max(0, pointIndex)];
    dot(ctx, point[0], point[1] - 5 - Math.sin(t * 2 + index) * 3, 2.1, colors[index % colors.length], 0.75, 5);
  });
  label(ctx, 'ΔG < 0', minimum[0], Math.min(h - 35, minimum[1] + 23), colors[2], 14, 'center');
  caption(ctx, 'ΔG = ΔH − TΔS · 向更低自由能流动', w, colors[2]);
}

function drawEquilibrium(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const left = w * 0.43;
  const right = w * 0.78;
  const mid = h * 0.47;
  dust.slice(0, 60).forEach((p, index) => {
    const forward = index % 3 !== 0;
    const q = tri(p.x + t * (0.055 + p.speed) * (forward ? 1 : -1));
    const x = lerp(left, right, q);
    const y = mid + Math.sin(q * Math.PI) * (forward ? -34 : 34) + (p.y - 0.5) * 40;
    const converted = Math.sin(t * 0.9 + p.phase) > 0.25;
    const color = converted ? colors[2] : colors[0];
    dot(ctx, x, y, 2.4, color, 0.82, 5);
  });
  curve(ctx, [[left, mid - 37], [w * 0.52, mid - 60], [w * 0.68, mid - 60], [right, mid - 37]], colors[0], 1.4, 0.55);
  curve(ctx, [[right, mid + 38], [w * 0.68, mid + 60], [w * 0.52, mid + 60], [left, mid + 38]], colors[2], 1.4, 0.55);
  label(ctx, '⇌', w * 0.605, mid + 2, '#eafcff', 29, 'center');
  caption(ctx, '正逆反应都没停，宏观数量不再改变', w, colors[0]);
}

function drawKinetics(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const upper = Array.from({ length: 60 }, (_, i) => {
    const x = w * 0.25 + i / 59 * w * 0.58;
    return [x, energyY(x, w, h)];
  });
  const lower = upper.map(([x, y], i) => [x, y + Math.sin(i / 59 * Math.PI) * h * 0.18]);
  stroke(ctx, upper, colors[1], 2, 0.7);
  stroke(ctx, lower, colors[2], 1.5, 0.65, [5, 5]);
  dust.slice(0, 40).forEach((p, index) => {
    const catalyzed = index % 3 === 0;
    const successful = catalyzed || p.y > 0.35;
    const q = (p.x + t * (0.09 + p.speed * 1.8)) % 1;
    const travel = successful ? q : (q < 0.48 ? q : 0.96 - q);
    const x = w * 0.25 + travel * w * 0.58;
    const y = energyY(x, w, h, catalyzed) - 7;
    dot(ctx, x, y, 2.1, successful ? colors[0] : colors[1], 0.85, successful ? 7 : 2);
    if (successful && q > 0.82) dot(ctx, x, y, 6 + Math.sin(t * 8 + index) * 2, colors[0], 0.16, 12);
  });
  label(ctx, 'Eₐ', w * 0.54, h * 0.2, colors[0], 13, 'center');
  caption(ctx, '只有有效碰撞，才能越过能垒', w, colors[0]);
}

function drawAcids(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const nodes = dust.slice(0, 15).map((p, index) => [w * 0.3 + (index % 5) * w * 0.13 + Math.sin(index) * 7, 54 + Math.floor(index / 5) * (h - 94) / 2 + Math.cos(index) * 6]);
  nodes.forEach((point, index) => {
    if (index % 5 < 4) stroke(ctx, [point, nodes[index + 1]], colors[2], 1, 0.22);
    if (index < 10) stroke(ctx, [point, nodes[index + 5]], colors[2], 1, 0.22);
    dot(ctx, point[0], point[1], 3.2, colors[2], 0.55, 5);
    dot(ctx, point[0] - 5, point[1] + 3, 1.5, '#d7f7ff', 0.65);
    dot(ctx, point[0] + 5, point[1] + 3, 1.5, '#d7f7ff', 0.65);
  });
  for (let i = 0; i < 6; i += 1) {
    const q = (t * 0.18 + i / 6) % 1;
    const edge = Math.floor(q * 14);
    const local = q * 14 - edge;
    const a = nodes[edge];
    const b = nodes[(edge + 1) % nodes.length];
    dot(ctx, lerp(a[0], b[0], local), lerp(a[1], b[1], local), 3, '#ffe49a', 0.95, 11);
  }
  const ph = 1 + Math.floor((0.5 + 0.5 * Math.sin(t * 0.3)) * 13);
  caption(ctx, `H⁺ 沿水网络接力 · pH ${ph}`, w, colors[Math.floor(ph / 5) % colors.length]);
}

function drawPrecipitation(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const cx = w * 0.61;
  const base = h - 35;
  const growth = 0.5 + 0.5 * Math.sin(t * 0.22);
  for (let row = 0; row < 5; row += 1) {
    const columns = 3 + row * 2;
    for (let col = 0; col < columns; col += 1) {
      const threshold = row / 6;
      if (threshold > growth) continue;
      const x = cx + (col - (columns - 1) / 2) * 15;
      const y = base - row * 14;
      ctx.save();
      ctx.fillStyle = rgba(colors[row % 2], 0.18 + growth * 0.22);
      ctx.strokeStyle = rgba(colors[2], 0.45);
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x - 8, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  dust.slice(0, 44).forEach((p, index) => {
    const downward = index % 5 !== 0;
    const q = (p.x + t * (0.035 + p.speed)) % 1;
    const x = w * (0.31 + p.y * 0.58) + Math.sin(t + p.phase) * 7;
    const startY = downward ? 47 : base - 10;
    const endY = downward ? base - growth * 55 : 47;
    const y = lerp(startY, endY, downward ? q : 1 - q);
    dot(ctx, x, y, 2, colors[index % 2], 0.7, 5);
  });
  caption(ctx, '离子长进晶格，也有离子回到水中', w, colors[0]);
}

function drawRedox(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const left = w * 0.36;
  const right = w * 0.77;
  const top = 60;
  const bottom = h - 34;
  ctx.fillStyle = 'rgba(104,190,220,.1)';
  ctx.fillRect(left - 30, h * 0.54, 85, bottom - h * 0.54);
  ctx.fillRect(right - 30, h * 0.54, 85, bottom - h * 0.54);
  ctx.fillStyle = rgba(colors[0], 0.72);
  ctx.fillRect(left, top + 22, 9, bottom - top - 22);
  ctx.fillStyle = '#d58c62';
  ctx.fillRect(right, top + 22, 9, bottom - top - 22);
  const wire = [[left + 4, top + 22], [left + 4, 31], [right + 4, 31], [right + 4, top + 22]];
  curve(ctx, wire, '#d9eff3', 2, 0.6);
  for (let i = 0; i < 14; i += 1) {
    const point = cubicPoint(wire, (t * 0.13 + i / 14) % 1);
    dot(ctx, point[0], point[1], 2.2, colors[2], 0.95, 8);
  }
  const bridge = [[left + 17, bottom - 5], [w * 0.45, h * 0.42], [w * 0.68, h * 0.42], [right + 17, bottom - 5]];
  curve(ctx, bridge, colors[1], 5, 0.22);
  for (let i = 0; i < 10; i += 1) {
    const point = cubicPoint(bridge, tri(t * 0.08 + i / 10));
    dot(ctx, point[0], point[1], 2.4, i % 2 ? colors[0] : colors[1], 0.75, 4);
  }
  label(ctx, 'Zn', left - 4, bottom - 5, colors[0], 12, 'center');
  label(ctx, 'Cu', right + 16, bottom - 5, '#efb08a', 12, 'center');
  caption(ctx, '电子走外电路，离子穿过盐桥', w, colors[2]);
}

function cloudPoint(kind, random) {
  const normal = () => {
    const u = Math.max(0.00001, random());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * random());
  };
  if (kind === 0) return [normal() * 0.43, normal() * 0.43, normal() * 0.43];
  if (kind === 1) return [(random() > 0.5 ? 1 : -1) * (0.85 + Math.abs(normal()) * 0.38), normal() * 0.27, normal() * 0.27];
  const axes = [[1, 1], [1, -1], [-1, 1], [-1, -1]][Math.floor(random() * 4)];
  const along = 0.9 + Math.abs(normal()) * 0.35;
  return [axes[0] * along + normal() * 0.2, axes[1] * along * 0.72 + normal() * 0.2, normal() * 0.26];
}

function drawAtomic(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const stage = Math.floor(t / 6) % 3;
  const names = ['1s · 球形概率云', '2p · 双瓣概率云', '3d · 四瓣概率云'];
  const cx = w * 0.62;
  const cy = h * 0.49;
  const scale = Math.min(w * 0.12, h * 0.29);
  const cloud = scene.clouds[stage];
  cloud.forEach((point, index) => {
    const rotated = project(point, cx, cy, scale, t * 0.2);
    const depth = clamp(0.65 + rotated[2] * 0.08, 0.3, 1);
    dot(ctx, rotated[0], rotated[1], 0.75 + (index % 4) * 0.18, colors[index % colors.length], 0.12 + depth * 0.25, 2);
  });
  sphere(ctx, cx, cy, 5.5, '#ffe7a8', 0.9);
  const photonPhase = (t % 6) / 6;
  if (photonPhase > 0.77) {
    const q = (photonPhase - 0.77) / 0.23;
    dot(ctx, cx + q * w * 0.22, cy - q * 35, 2.4, '#fff2a8', 1 - q, 12);
  }
  caption(ctx, `${names[stage]} · 不是固定轨道`, w, colors[0]);
}

function moleculeModel(ctx, type, cx, cy, scale, angle, colors) {
  const models = [
    { atoms: [[0, 0, 0], [-1.1, 0.55, 0], [1.1, 0.55, 0]], bonds: [[0, 1], [0, 2]], color: '#ef7c71', name: 'H₂O · 角形' },
    { atoms: [[0, -0.35, 0], [-1, 0.7, 0.5], [1, 0.7, 0.5], [0, 0.7, -1]], bonds: [[0, 1], [0, 2], [0, 3]], color: '#8fa8ff', name: 'NH₃ · 三角锥' },
    { atoms: [[0, 0, 0], [1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]], bonds: [[0, 1], [0, 2], [0, 3], [0, 4]], color: '#a8bec7', name: 'CH₄ · 四面体' },
  ];
  const model = models[type];
  const points = model.atoms.map((atom) => project(atom, cx, cy, scale, angle));
  model.bonds.forEach(([a, b]) => stroke(ctx, [points[a], points[b]], '#d8e7e8', 4, 0.55));
  points.forEach((point, index) => sphere(ctx, point[0], point[1], index === 0 ? 12 : 7, index === 0 ? model.color : '#d8e3df', 0.95));
  label(ctx, model.name, cx, cy + scale * 1.65, colors[0], 12, 'center');
}

function drawBonding(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const phase = t % 15;
  if (phase < 5) {
    const approach = smooth(phase / 4);
    const left = lerp(w * 0.39, w * 0.53, approach);
    const right = lerp(w * 0.82, w * 0.65, approach);
    dust.slice(0, 70).forEach((p, index) => {
      const side = index % 2 ? left : right;
      const angle = p.phase + t * 0.1;
      const radius = Math.sqrt(p.x) * 31;
      dot(ctx, side + Math.cos(angle) * radius, h * 0.43 + Math.sin(angle) * radius, 1.1, index % 2 ? colors[0] : colors[1], 0.3, 3);
    });
    sphere(ctx, left, h * 0.43, 6, '#e9f3f0');
    sphere(ctx, right, h * 0.43, 6, '#e9f3f0');
    caption(ctx, '靠近之后，电子云开始重叠', w, colors[0]);
    return;
  }
  const type = Math.floor((phase - 5) / 3.34) % 3;
  moleculeModel(ctx, type, w * 0.62, h * 0.42, Math.min(w * 0.055, h * 0.17), t * 0.35, colors);
  caption(ctx, '成键与孤对电子，一起决定分子构型', w, colors[0]);
}

function drawCrystals(ctx, scene, t) {
  const { width: w, height: h, colors, lattice, dust } = scene;
  const cycle = (t % 11) / 11;
  const growth = smooth(cycle / 0.82);
  const cx = w * 0.62;
  const cy = h * 0.47;
  const scale = Math.min(w * 0.055, h * 0.18);
  const points = lattice.map((point, index) => {
    const target = project(point.position, cx, cy, scale, t * 0.25);
    const source = [dust[index % dust.length].x * w, dust[index % dust.length].y * h];
    const local = smooth(clamp((growth - point.order * 0.72) / 0.28));
    return [lerp(source[0], target[0], local), lerp(source[1], target[1], local), local, point];
  });
  const lookup = new Map(points.map((point) => [`${point[3].coords.join(',')}`, point]));
  lattice.forEach((point) => {
    if (point.coords[0] >= 3) return;
    const next = lookup.get(`${point.coords[0] + 1},${point.coords[1]},${point.coords[2]}`);
    const current = lookup.get(`${point.coords.join(',')}`);
    if (next && current && next[2] > 0.8 && current[2] > 0.8) stroke(ctx, [current, next], colors[0], 1, 0.25);
  });
  points.forEach((point, index) => {
    dot(ctx, point[0], point[1], 1.6 + point[2] * 1.5, colors[index % colors.length], 0.2 + point[2] * 0.7, 4 + point[2] * 4);
  });
  const cell = lattice.filter((point) => point.coords.every((value) => value <= 1)).map((point) => lookup.get(point.coords.join(',')));
  if (cell.every((point) => point?.[2] > 0.95)) {
    const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
    edges.forEach(([a, b]) => stroke(ctx, [cell[a], cell[b]], colors[2], 1.6, 0.65));
  }
  caption(ctx, cycle < 0.82 ? '晶核吸引粒子，一层层长成秩序' : '晶胞只是最小重复单元', w, colors[0]);
}

function drawCoordination(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const octahedral = Math.floor(t / 7) % 2 === 0;
  const targets = octahedral
    ? [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
    : [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]];
  const approach = 0.78 + Math.sin(t * 0.65) * 0.22;
  const compact = Boolean(scene.achievementId);
  const cx = w * 0.62;
  const cy = compact ? h * 0.4 : h * 0.47;
  const scale = Math.min(w * (compact ? 0.065 : 0.09), h * (compact ? 0.14 : 0.26));
  const points = targets.map((point) => project(point.map((value) => value * (1.2 + approach)), cx, cy, scale, t * 0.28));
  points.forEach((point) => stroke(ctx, [[cx, cy], point], colors[1], 3, 0.4));
  points.forEach((point, index) => sphere(ctx, point[0], point[1], 8, index % 2 ? colors[0] : colors[1], 0.88));
  sphere(ctx, cx, cy, 13, octahedral ? colors[0] : colors[2], 1);
  label(ctx, octahedral ? '六配位 · 八面体' : '四配位 · 四面体', cx, compact ? h - 62 : h - 26, colors[0], 12, 'center');
  caption(ctx, '配体靠近中心离子，颜色随之改变', w, colors[0]);
}

function drawElements(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const left = w * 0.3;
  const top = 48;
  const cellW = Math.min(27, w * 0.039);
  const cellH = Math.min(17, (h - 68) / 7);
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 18; col += 1) {
      if ((row === 0 && col > 0 && col < 17) || (row < 3 && col > 1 && col < 12)) continue;
      const wave = 0.5 + 0.5 * Math.sin(t * 1.4 - col * 0.45 - row * 0.25);
      const x = left + col * cellW;
      const y = top + row * cellH;
      dot(ctx, x, y, 1.5 + wave * 1.8, colors[(col + row) % colors.length], 0.25 + wave * 0.7, wave * 7);
    }
  }
  const flameX = w * 0.86;
  for (let i = 0; i < 18; i += 1) {
    const q = (t * 0.17 + i / 18) % 1;
    dot(ctx, flameX + Math.sin(i * 2.4 + t) * 15 * q, h - 27 - q * 85, 2.4 * (1 - q) + 0.5, i % 3 === 0 ? '#ffcf72' : i % 3 === 1 ? '#8be3b0' : '#df9cff', 1 - q, 8);
  }
  caption(ctx, '周期趋势像星图，焰色留下元素指纹', w, colors[0]);
}

function drawSociety(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const centers = [[w * 0.4, h * 0.38], [w * 0.74, h * 0.34], [w * 0.76, h * 0.72], [w * 0.42, h * 0.72]];
  const names = ['森林', '大气', '燃料', '海洋'];
  centers.forEach((point, index) => {
    dot(ctx, point[0], point[1], 24, colors[index % colors.length], 0.08, 20);
    dot(ctx, point[0], point[1], 5, colors[index % colors.length], 0.75, 8);
    label(ctx, names[index], point[0], point[1] + 19, '#d9efea', 11, 'center');
  });
  for (let edge = 0; edge < 4; edge += 1) {
    const a = centers[edge];
    const b = centers[(edge + 1) % 4];
    stroke(ctx, [a, b], colors[edge % colors.length], 1.2, 0.25);
    for (let i = 0; i < 7; i += 1) {
      const q = (t * 0.08 + i / 7 + edge * 0.17) % 1;
      dot(ctx, lerp(a[0], b[0], q), lerp(a[1], b[1], q), 2, '#dff5c8', 0.75, 5);
    }
  }
  caption(ctx, '碳没有消失，只是在不同储库之间旅行', w, colors[0]);
}

const CHAPTER_DRAWERS = {
  stoichiometry: drawIntro,
  gases: drawGases,
  phase: drawPhase,
  solutions: drawSolutions,
  thermo: drawThermo,
  equilibrium: drawEquilibrium,
  kinetics: drawKinetics,
  acids: drawAcids,
  precipitation: drawPrecipitation,
  redox: drawRedox,
  'atomic-structure': drawAtomic,
  bonding: drawBonding,
  crystals: drawCrystals,
  coordination: drawCoordination,
  elements: drawElements,
  society: drawSociety,
};

function drawDropAchievement(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const surface = h * 0.69;
  ctx.fillStyle = 'rgba(100,218,204,.1)';
  ctx.fillRect(0, surface, w, h - surface);
  for (let i = 0; i < 20; i += 1) {
    const q = (t * 0.22 + i / 20) % 1;
    dot(ctx, w * (0.15 + (i * 0.173) % 0.7), surface - q * 42, 2 + q * 2, colors[0], 1 - q, 6);
  }
  const q = (t % 2.8) / 2.8;
  const x = w * 0.22;
  const y = lerp(42, surface - 4, smooth(clamp(q / 0.58)));
  if (q < 0.58) dot(ctx, x, y, 5, '#a7eddf', 0.9, 13);
  else {
    for (let ring = 0; ring < 3; ring += 1) {
      const radius = (q - 0.58) * 105 + ring * 14;
      ctx.save();
      ctx.strokeStyle = rgba(colors[0], 0.5 * (1 - q));
      ctx.beginPath();
      ctx.ellipse(x, surface, radius, radius * 0.22, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    label(ctx, '+1', x + 18, surface - 23, colors[2], 18);
  }
  caption(ctx, '膜已经铺满，又多滴了一滴', w, colors[0]);
}

function drawTriadAchievement(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const target = [w / 2, h / 2];
  const paths = [
    [[w * 0.12, h * 0.25], [w * 0.28, h * 0.2], [w * 0.35, h * 0.4], target],
    [[w * 0.88, h * 0.25], [w * 0.72, h * 0.2], [w * 0.65, h * 0.4], target],
    [[w * 0.5, h * 0.74], [w * 0.48, h * 0.68], [w * 0.52, h * 0.6], target],
  ];
  const names = ['面积', '电量', '晶胞'];
  paths.forEach((path, index) => {
    curve(ctx, path, colors[index], 1.4, 0.5);
    for (let i = 0; i < 8; i += 1) {
      const point = cubicPoint(path, (t * 0.12 + i / 8 + index * 0.13) % 1);
      dot(ctx, point[0], point[1], 2.1, colors[index], 0.8, 7);
    }
    label(
      ctx,
      names[index],
      index === 2 ? w * 0.6 : path[0][0],
      index === 2 ? h * 0.69 : path[0][1] - 12,
      colors[index],
      16,
      index === 2 ? 'left' : 'center',
    );
  });
  label(ctx, 'Nₐ = 6.022×10²³', w / 2, 27, '#fff1bc', 16, 'center');
}

function drawAirtightAchievement(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const left = w * 0.13;
  const right = w * 0.87;
  const top = 44;
  const bottom = h - 36;
  ctx.save();
  ctx.strokeStyle = rgba(colors[0], 0.65);
  ctx.lineWidth = 2;
  ctx.shadowColor = colors[0];
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.roundRect(left, top, right - left, bottom - top, 28);
  ctx.stroke();
  ctx.restore();
  dust.slice(0, 45).forEach((p, index) => {
    const x = lerp(left + 12, right - 12, tri(p.x + t * (0.05 + p.speed) * (index % 2 ? 1 : -1)));
    const y = lerp(top + 12, bottom - 12, tri(p.y + t * (0.06 + p.speed) * (index % 3 ? 1 : -1)));
    dot(ctx, x, y, 2, colors[index % 2], 0.75, 5);
  });
  for (let i = 0; i < 5; i += 1) {
    const q = (t * 0.15 + i / 5) % 1;
    ctx.save();
    ctx.strokeStyle = rgba(colors[0], 0.45);
    ctx.beginPath();
    ctx.arc(w * 0.78, bottom - q * 75, 3 + q * 3, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  caption(ctx, '密封环闭合 · 气泡只在装置里', w, colors[0]);
}

function drawZeroAchievement(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const baseline = h - 38;
  stroke(ctx, [[w * 0.1, baseline], [w * 0.9, baseline]], '#9cb4c3', 1, 0.5);
  const peaks = [0.22, 0.39, 0.58, 0.76];
  const points = Array.from({ length: 100 }, (_, index) => {
    const u = index / 99;
    const intensity = peaks.reduce((sum, peak, i) => sum + Math.exp(-((u - peak) ** 2) / (0.00013 + i * 0.00003)) * (26 + i * 8), 0);
    return [w * (0.1 + u * 0.8), baseline - intensity];
  });
  stroke(ctx, points, colors[0], 2, 0.85);
  const scan = (t * 0.17) % 1;
  const x = w * (0.1 + scan * 0.8);
  stroke(ctx, [[x, 42], [x, baseline]], colors[1], 1.2, 0.65);
  stroke(ctx, [[w * 0.5, 39], [w * 0.5, baseline]], colors[2], 1, 0.45, [4, 4]);
  label(ctx, '0', w * 0.5, baseline + 14, colors[2], 12, 'center');
  label(ctx, 'offset = 0.000°', w * 0.85, 26, colors[1], 13, 'right');
}

function drawClockAchievement(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const cx = w / 2;
  const cy = h / 2;
  const radius = 76;
  ctx.save();
  ctx.strokeStyle = rgba(colors[0], 0.4);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, TAU - Math.PI / 2);
  ctx.stroke();
  ctx.strokeStyle = colors[2];
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 8, -Math.PI / 2, -Math.PI / 2 + TAU * 0.82);
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 12; i += 1) {
    const angle = i * TAU / 12 - Math.PI / 2;
    dot(ctx, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, 2, colors[0], 0.75, 4);
  }
  const hand = t * 0.35 - Math.PI / 2;
  stroke(ctx, [[cx, cy], [cx + Math.cos(hand) * 63, cy + Math.sin(hand) * 63]], colors[2], 2, 0.85);
  dust.slice(0, 50).forEach((p, index) => {
    const angle = p.phase + t * 0.04;
    const r = 92 + p.x * 42;
    const blue = Math.sin(t * 0.55) > 0.25;
    dot(ctx, cx + Math.cos(angle) * r, cy + Math.sin(angle) * r * 0.65, 1.8, blue ? colors[0] : '#e7c88b', 0.45, 4);
  });
  label(ctx, '预测  Δt  实测', w / 2, 24, colors[2], 13, 'center');
}

function drawPerfectAchievement(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  label(ctx, '100', w / 2, 38, '#fff0b5', 29, 'center');
  dust.slice(0, 75).forEach((p, index) => {
    const angle = p.phase + t * (0.05 + p.speed);
    const radius = 65 + p.x * 100;
    dot(ctx, w / 2 + Math.cos(angle) * radius, h / 2 + Math.sin(angle) * radius * 0.65, 1 + p.r, colors[index % colors.length], 0.25 + p.y * 0.55, 6);
  });
  const x = w * 0.18;
  const y = h * 0.49;
  stroke(ctx, [[x - 16, y], [x - 4, y + 13], [x + 21, y - 18]], colors[0], 4, 0.85);
  stroke(ctx, [[w * 0.82 - 16, y], [w * 0.82 - 4, y + 13], [w * 0.82 + 21, y - 18]], colors[0], 4, 0.85);
}

function drawMarathonAchievement(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  for (let i = 0; i < 15; i += 1) {
    const angle = i * TAU / 15 - Math.PI / 2 + t * 0.055;
    const radiusX = Math.min(w * 0.4, 188);
    const radiusY = 75;
    const x = w / 2 + Math.cos(angle) * radiusX;
    const y = h / 2 + Math.sin(angle) * radiusY;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2 - i * 0.55);
    dot(ctx, x, y, 7 + pulse * 2, colors[i % colors.length], 0.25, 12);
    dot(ctx, x, y, 2.4, '#fff2c1', 0.85, 6);
    label(ctx, String(i + 1), x, y - 14, '#f6e5b7', 10, 'center');
  }
  caption(ctx, '15 个章末实验，一个都没落下', w, colors[0]);
}

function drawNightAchievement(ctx, scene, t) {
  const { width: w, height: h, colors, dust } = scene;
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, 'rgba(15,20,58,.7)');
  gradient.addColorStop(1, 'rgba(20,46,69,.15)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  dust.slice(0, 75).forEach((p, index) => {
    const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * (0.8 + p.speed * 20) + p.phase));
    dot(ctx, p.x * w, p.y * h, 0.8 + p.r * 0.5, colors[index % 2], alpha, 4);
  });
  const x = w * 0.18;
  const y = h * 0.39;
  dot(ctx, x, y, 26, '#f2e7b5', 0.95, 24);
  dot(ctx, x + 11, y - 9, 25, '#172443', 1);
  label(ctx, '01:00—04:59', w * 0.82, h * 0.42, '#c8d2ff', 15, 'center');
  label(ctx, '实验台还亮着', w * 0.82, h * 0.57, '#8fa5d7', 12, 'center');
}

function drawPracticeAchievement(ctx, scene, t) {
  const { width: w, height: h, colors } = scene;
  const columns = 10;
  const cell = Math.min(31, w * 0.065);
  const startX = w / 2 - (columns - 1) * cell / 2;
  const startY = h / 2 - cell;
  for (let i = 0; i < 30; i += 1) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const x = startX + col * cell;
    const y = startY + row * cell;
    const lit = tri(t * 0.22 - i / 30);
    ctx.save();
    ctx.fillStyle = rgba(colors[i % colors.length], 0.08 + lit * 0.2);
    ctx.strokeStyle = rgba(colors[0], 0.18 + lit * 0.5);
    ctx.beginPath();
    ctx.roundRect(x - 10, y - 9, 20, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (lit > 0.55) dot(ctx, x, y, 1.8, '#fff1ba', lit, 4);
  }
  caption(ctx, '全部课程练习，一格一格全部点亮', w, colors[0]);
}

function drawExamAchievement(ctx, scene, t, id) {
  const { width: w, height: h, colors } = scene;
  const scores = { 'exam-pass': 60, 'exam-good': 80, 'exam-top': 90, 'exam-full': 100 };
  const score = scores[id] ?? 60;
  const level = (score - 50) / 50;
  const left = w * 0.13;
  const baseline = h - 38;
  for (let i = 0; i < 5; i += 1) {
    const active = i / 4 <= level;
    const x = left + i * 26;
    const height = 18 + i * 13;
    ctx.fillStyle = active ? rgba(colors[i % colors.length], 0.38) : 'rgba(130,155,160,.1)';
    ctx.fillRect(x, baseline - height, 18, height);
  }
  const stars = id === 'exam-full' ? 24 : id === 'exam-top' ? 14 : id === 'exam-good' ? 9 : 5;
  for (let i = 0; i < stars; i += 1) {
    const angle = i * TAU / stars + t * 0.06;
    const radius = 62 + (i % 3) * 17;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2 + i);
    dot(ctx, w * 0.72 + Math.cos(angle) * radius, h * 0.46 + Math.sin(angle) * radius * 0.6, 1.8 + pulse * 1.6, colors[i % colors.length], 0.45 + pulse * 0.45, 9);
  }
  label(ctx, String(score), w * 0.79, h * 0.42, '#fff0b5', id === 'exam-full' ? 37 : 31, 'center');
  label(ctx, id === 'exam-full' ? '一分不丢' : '终极考题', w * 0.79, h * 0.61, colors[0], 12, 'center');
}

const ACHIEVEMENT_DRAWERS = {
  'one-drop-more': drawDropAchievement,
  'triad-na': drawTriadAchievement,
  airtight: drawAirtightAchievement,
  'zero-offset': drawZeroAchievement,
  'clock-prophet': drawClockAchievement,
  'perfect-report': drawPerfectAchievement,
  'fourteen-labs': drawMarathonAchievement,
  'night-owl': drawNightAchievement,
  'full-course-practice': drawPracticeAchievement,
  'exam-pass': (ctx, scene, t) => drawExamAchievement(ctx, scene, t, 'exam-pass'),
  'exam-good': (ctx, scene, t) => drawExamAchievement(ctx, scene, t, 'exam-good'),
  'exam-top': (ctx, scene, t) => drawExamAchievement(ctx, scene, t, 'exam-top'),
  'exam-full': (ctx, scene, t) => drawExamAchievement(ctx, scene, t, 'exam-full'),
};

export class ChemicalParticleField {
  constructor(container, { theme = 'stoichiometry', achievement = false, achievementId = null } = {}) {
    this.container = container;
    this.theme = theme;
    this.achievementId = achievementId;
    this.colors = PALETTES[achievementId] ?? (achievement ? PALETTES.achievement : PALETTES[theme]) ?? PALETTES.achievement;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    this.container.append(this.canvas);
    this.seed = [...`${theme}:${achievementId ?? ''}`].reduce((sum, char) => sum + char.charCodeAt(0), 73);
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.start = performance.now();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    if (!this.reducedMotion) this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.random = rng(this.seed);
    const count = Math.min(150, Math.max(90, Math.round(this.width * this.height / 850)));
    this.dust = Array.from({ length: count }, () => ({
      x: this.random(), y: this.random(), r: 0.5 + this.random() * 1.7,
      speed: 0.006 + this.random() * 0.018, phase: this.random() * TAU,
      color: Math.floor(this.random() * this.colors.length),
    }));
    this.clouds = [0, 1, 2].map((kind) => Array.from({ length: 280 }, () => cloudPoint(kind, this.random)));
    this.lattice = [];
    for (let x = 0; x < 4; x += 1) {
      for (let y = 0; y < 4; y += 1) {
        for (let z = 0; z < 4; z += 1) {
          this.lattice.push({ coords: [x, y, z], position: [x - 1.5, y - 1.5, z - 1.5], order: (x + y + z) / 9 });
        }
      }
    }
    this.draw(performance.now());
  }

  background(t) {
    const { ctx, width: w, height: h, colors } = this;
    const gradient = ctx.createRadialGradient(w * 0.58, h * 0.45, 0, w * 0.58, h * 0.45, Math.max(w, h) * 0.65);
    gradient.addColorStop(0, rgba(colors[0], 0.12));
    gradient.addColorStop(0.5, 'rgba(12,36,46,.18)');
    gradient.addColorStop(1, 'rgba(6,20,29,.35)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    this.dust.slice(0, 50).forEach((p) => {
      const x = (p.x * w + t * p.speed * 7) % w;
      const y = p.y * h + Math.sin(t * 0.3 + p.phase) * 4;
      dot(ctx, x, y, p.r * 0.45, colors[p.color], 0.1 + p.y * 0.13);
    });
  }

  draw(now) {
    const t = this.reducedMotion ? 3.8 : (now - this.start) / 1000;
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.background(t);
    const chapterId = this.achievementId?.startsWith('chapter-') ? this.achievementId.slice(8) : this.theme;
    const drawer = this.achievementId && !this.achievementId.startsWith('chapter-')
      ? ACHIEVEMENT_DRAWERS[this.achievementId]
      : CHAPTER_DRAWERS[chapterId];
    if (drawer) {
      this.ctx.save();
      if (this.achievementId?.startsWith('chapter-')) this.ctx.translate(-this.width * 0.12, 0);
      drawer(this.ctx, this, t);
      this.ctx.restore();
    } else drawPerfectAchievement(this.ctx, this, t);
  }

  tick(now) {
    this.draw(now);
    this.frame = requestAnimationFrame((time) => this.tick(time));
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.canvas.remove();
  }
}
