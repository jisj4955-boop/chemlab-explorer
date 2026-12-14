/** 通用实验台的器材画法：与滴定台同一套线条风格，架上是小图标，台面上是放大版。 */

const S = 'stroke="#668e89" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const GLASS = 'fill="rgba(255,255,255,.62)"';
const WATER = '#a8d4e4';
const BASE = '#76bdb7';

const SHELF_ICONS = {
  balance: '<path d="M12 4v14M6 18h12M7 7h10M7 7 4.5 13h5L7 7Zm10 0-2.5 6h5L17 7Z"/>',
  plate: '<rect x="4" y="7" width="16" height="10" rx="1.5"/><path d="M6 10h12M6 13h12"/>',
  dish: '<path d="M4 9h16l-3 8H7Z"/><path d="M8 13h8"/>',
  beaker: '<path d="M6 4h12l-1.6 16H7.6ZM8 12h8M9 8h3"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9c-.7 1.3.2 3 1.7 3h10.6c1.5 0 2.4-1.7 1.7-3l-5-9V3M7 15h10"/>',
  volumetric: '<path d="M11 3h2v8l3 6v4H8v-4l3-6Z"/><path d="M9 16h6"/>',
  cylinder: '<path d="M9 3h6M10 3v16a2 2 0 0 0 4 0V3M10 8h3M10 12h3M10 16h3"/>',
  buret: '<path d="M12 2v15M8 4h8M8 8h4M8 12h4M10 17h4l-2 4Z"/>',
  dropper: '<path d="M10 2h4M12 2v2M9 4h6l-1 5h-4ZM11 9v9a1 1 0 0 0 2 0V9"/>',
  pipette: '<path d="m15 2-5 15-2 4-2-2 2-3L13 2ZM8 11l3 1"/>',
  funnel: '<path d="M4 4h16l-6 8v6l-4 3v-9Z"/>',
  burner: '<path d="M12 3s5 5.5 5 9a5 5 0 0 1-10 0c0-3.5 5-9 5-9Z"/><path d="M8 18h8M9 21h6"/>',
  thermometer: '<path d="M10 13V5a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0ZM12 9v7"/>',
  bath: '<path d="M4 8h16v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z"/><path d="M9 4v8M15 4v8M7 13h3M14 13h3"/>',
  stirrer: '<rect x="4" y="12" width="16" height="7" rx="2"/><path d="M12 3v7M9 6h6"/>',
  calorimeter: '<path d="M7 5h10v13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z"/><path d="M12 2v5M15 8v3"/>',
  tube: '<path d="M9 3h6M10 3v14a2 2 0 0 0 4 0V3M14 7h4v3"/>',
  rack: '<path d="M3 8h18M5 8v11M19 8v11M3 19h18M8 4v14M12 4v14M16 4v14"/>',
  trough: '<path d="M3 9h18v9H3Z"/><path d="M9 4v14M13 4v14M9 12h4"/>',
  box: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M6 9h6M6 12h4M6 15h8M16 9h2M16 12h2"/>',
  spectrometer: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M6 12h5l3-3 3 6 2-3h1"/>',
  cell: '<path d="M4 8h6v9H4ZM14 8h6v9h-6ZM10 12h4M7 5v3M17 5v3"/>',
  wireloop: '<path d="M6 3v12a3 3 0 0 0 6 0V3"/><circle cx="9" cy="19" r="2.4"/>',
  bottle: '<path d="M10 3h4v4l3 4v9H7v-9l3-4Z"/><path d="M9 2h6M8 15h8"/>',
  mortar: '<path d="M4 8h16a8 8 0 0 1-16 0Z"/><path d="M14 4l4-2M10 12h4"/>',
  spatula: '<path d="M4 20 16 8M14 4l6 6M3 21l3-1-2-2Z"/><ellipse cx="17" cy="7" rx="4" ry="2.6" transform="rotate(-45 17 7)"/>',
  paper: '<path d="M5 4h14v16H5Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  match: '<path d="M6 20 18 6"/><circle cx="18.5" cy="5.5" r="2.4"/>',
};

export function labShelfIcon(kind) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHELF_ICONS[kind] ?? SHELF_ICONS.box}</svg>`;
}

const SIZE_CLASS = {
  balance: 'lab-obj-wide', plate: 'lab-obj-small', dish: 'lab-obj-small', beaker: 'lab-obj',
  flask: 'lab-obj', volumetric: 'lab-obj-tall', cylinder: 'lab-obj-tall', dropper: 'lab-obj-tall',
  pipette: 'lab-obj-tall', buret: 'lab-obj-tall', funnel: 'lab-obj-small', burner: 'lab-obj-small', thermometer: 'lab-obj-tall',
  bath: 'lab-obj-wide', stirrer: 'lab-obj-small', calorimeter: 'lab-obj', tube: 'lab-obj-small',
  rack: 'lab-obj-wide', trough: 'lab-obj-wide', box: 'lab-obj-wide', spectrometer: 'lab-obj-wide',
  cell: 'lab-obj-wide', wireloop: 'lab-obj-tall', bottle: 'lab-obj-tall', mortar: 'lab-obj-wide',
  spatula: 'lab-obj-small', paper: 'lab-obj-small', match: 'lab-obj-small',
};

export const labSizeClass = (kind) => SIZE_CLASS[kind] ?? 'lab-obj';

const svg = (view, body, label) => `<svg viewBox="${view}" role="img" aria-label="${label}">${body}</svg>`;
const spout = (vbw, vbh, cx, cy, side = '') => `<circle class="pour-spout${side ? ` pour-spout-${side}` : ''}" data-vbw="${vbw}" data-vbh="${vbh}" cx="${cx}" cy="${cy}" r="2" fill="transparent"/>`;

function graphicFor(kind, status, options = {}) {
  const tag = status ? `<text x="50%" y="97%" text-anchor="middle" font-size="9" fill="#5f7770">${status}</text>` : '';
  const ml = Math.max(0, Number(options.ml) || 0);
  const ratio = Math.min(1, ml / Math.max(1, Number(options.capacity) || 100));
  const color = options.color ?? WATER;
  const liquid = (body) => ml > 0.001 ? body : '';
  switch (kind) {
    case 'balance':
      return svg('0 0 150 120', `
        <rect x="18" y="34" width="114" height="62" rx="8" fill="rgba(255,255,255,.8)" ${S}/>
        <rect x="30" y="46" width="44" height="24" rx="4" fill="#eaf3f0" ${S}/>
        <text x="52" y="63" text-anchor="middle" font-size="12" fill="#3f6e64">0.0000</text>
        <path d="M86 58h34M103 46v24" ${S}/>
        <ellipse cx="75" cy="26" rx="40" ry="7" fill="rgba(255,255,255,.9)" ${S}/>
        <path d="M75 26v8" ${S}/>
        <path d="M28 96h94" ${S}/>${tag}`, '电子天平');
    case 'plate':
      return svg('0 0 100 120', `
        <rect x="14" y="42" width="72" height="42" rx="4" fill="#efe7d8" ${S}/>
        <path d="M20 52h60M20 62h60M20 72h60" stroke="#cbbfa8" stroke-width="1.6"/>
        <rect x="26" y="30" width="48" height="14" rx="3" fill="rgba(255,255,255,.85)" ${S}/>${tag}`, '砂纸／极片');
    case 'dish':
      return svg('0 0 100 120', `
        <path d="M12 48h76l-12 40H24Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M${22 - ratio * 5} ${82 - ratio * 25}h${56 + ratio * 10}" stroke="${color}" stroke-width="${5 + ratio * 8}" opacity=".65"/>`)}
        <path d="M12 48h76" ${S}/>${tag}`, '蒸发皿');
    case 'beaker':
      return svg('0 0 100 120', `
        <path d="M18 24h64l-7 78H25Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M22 ${102 - ratio * 76}h56l-4 ${ratio * 76}H26Z" fill="${color}" opacity=".8"/>`)}
        <path d="M26 44h10M25 60h10M24 76h10" stroke="#8fb0a9" stroke-width="1.6"/>
        <path d="M18 24h64" ${S}/>${spout(100, 120, 82, 24, 'right')}${spout(100, 120, 18, 24, 'left')}${tag}`, '烧杯');
    case 'flask':
      return svg('0 0 100 120', `
        <path d="M40 18h20v26l22 44c5 10-2 18-12 18H30c-10 0-17-8-12-18l22-44Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M26 ${104 - ratio * 22}h48v10c0 5-4 8-10 8H36c-6 0-10-3-10-8Z" fill="${color}" opacity=".75"/>`)}
        <path d="M36 18h28" ${S}/>${spout(100, 120, 50, 18)}${tag}`, '锥形瓶');
    case 'volumetric':
      return svg('0 0 70 150', `
        <path d="M30 12h10v52l14 34v34H16V98l14-34Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M18 ${132 - ratio * 34}h34v${ratio * 34}H18Z" fill="${color}" opacity=".8"/>`)}
        <path d="M24 96h22" stroke="#b76e57" stroke-width="2"/>
        <rect x="28" y="4" width="14" height="10" rx="3" fill="#c9d9d3" ${S}/>${spout(70, 150, 35, 10)}${tag}`, '容量瓶');
    case 'cylinder':
      return svg('0 0 70 150', `
        <path d="M22 10h26M26 10v118a9 9 0 0 0 18 0V10" ${GLASS} ${S}/>
        ${liquid(`<path d="M27 ${126 - ratio * 56}h16v${ratio * 56}a8 8 0 0 1-16 0Z" fill="${color}" opacity=".8"/>`)}
        <path d="M44 34h8M44 52h5M44 70h8M44 88h5M44 106h8" stroke="#8fb0a9" stroke-width="1.5"/>
        <path d="M18 134h34" ${S}/>${spout(70, 150, 35, 10)}${tag}`, '量筒');
    case 'buret':
      return svg('0 0 70 150', `
        <path d="M30 8h10v96h-10Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M31 ${104 - ratio * 64}h8v${ratio * 64}h-8Z" fill="${color}" opacity=".75"/>`)}
        <path d="M42 26h12M42 44h7M42 62h12M42 80h7M42 98h12" stroke="#8fb0a9" stroke-width="1.5"/>
        <path d="M32 104h6v12h-6ZM35 116v16" fill="none" ${S}/>
        <path d="M24 112h22" stroke="#4e8d82" stroke-width="4"/>${spout(70, 150, 35, 132)}${tag}`, '滴定管');
    case 'dropper':
      return svg('0 0 70 150', `
        <path d="M26 10h18a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z" fill="#9aa8a3" opacity=".85" ${S}/>
        <path d="M28 38h14v70l-7 30-7-30Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M30 ${130 - ratio * 54}h10l-5 ${ratio * 54}Z" fill="${color}" opacity=".8"/>`)}${spout(70, 150, 35, 138)}${tag}`, '胶头滴管');
    case 'pipette':
      return svg('0 0 70 150', `
        <path d="M32 8h10l-4 96-6 34-6-34Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M28 ${104 - ratio * 44}h12l-2 ${ratio * 44}h-8Z" fill="${color}" opacity=".75"/>`)}
        <path d="M26 46h14M27 26h10" stroke="#8fb0a9" stroke-width="1.6"/>
        <text x="46" y="50" font-size="9" fill="#b76e57">25.00</text>${spout(70, 150, 32, 138)}${tag}`, '移液管');
    case 'funnel':
      return svg('0 0 100 120', `
        <path d="M14 22h72L58 62v34l-16 10V62Z" ${GLASS} ${S}/>
        <path d="M26 22h48l-14 18H40Z" fill="#f2ece0" ${S}/>
        <path d="M14 22h72" ${S}/>${tag}`, '过滤漏斗');
    case 'burner':
      return svg('0 0 100 120', `
        <path d="M50 12c14 16 20 26 20 38a20 20 0 0 1-40 0c0-12 6-22 20-38Z" fill="#f6d9a8" opacity=".9" ${S}/>
        <path d="M50 34c7 9 10 15 10 22a10 10 0 0 1-20 0c0-7 3-13 10-22Z" fill="#e8a76d" opacity=".85"/>
        <rect x="34" y="76" width="32" height="26" rx="6" fill="rgba(255,255,255,.85)" ${S}/>
        <path d="M26 104h48" ${S}/>${tag}`, '酒精灯');
    case 'thermometer':
      return svg('0 0 70 150', `
        <rect x="28" y="8" width="14" height="104" rx="7" ${GLASS} ${S}/>
        <circle cx="35" cy="122" r="12" fill="#d9736a" ${S}/>
        <rect x="32" y="40" width="6" height="76" fill="#d9736a" opacity=".9"/>
        <path d="M44 26h8M44 42h5M44 58h8M44 74h5M44 90h8" stroke="#8fb0a9" stroke-width="1.5"/>${tag}`, '温度计');
    case 'bath':
      return svg('0 0 150 120', `
        <path d="M16 34h118v58a12 12 0 0 1-12 12H28a12 12 0 0 1-12-12Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M20 ${92 - ratio * 30}h110v${ratio * 30}a10 10 0 0 1-10 10H30a10 10 0 0 1-10-10Z" fill="${color}" opacity=".75"/>`)}
        <rect x="30" y="66" width="16" height="14" rx="3" fill="#eef6f8" ${S}/>
        <rect x="56" y="72" width="14" height="12" rx="3" fill="#eef6f8" ${S}/>
        <rect x="98" y="66" width="16" height="14" rx="3" fill="#eef6f8" ${S}/>
        <path d="M68 12v58M82 12v58" stroke="#8fb0a9" stroke-width="3"/>
        <rect x="64" y="4" width="22" height="10" rx="4" fill="#c9d9d3" ${S}/>${spout(150, 120, 75, 34)}${tag}`, '冰水浴');
    case 'stirrer':
      return svg('0 0 100 120', `
        <rect x="14" y="70" width="72" height="30" rx="8" fill="rgba(255,255,255,.85)" ${S}/>
        <circle cx="30" cy="85" r="6" fill="#dfe9e5" ${S}/>
        <path d="M50 78h24" stroke="#8fb0a9" stroke-width="2"/>
        <path d="M32 20h36l-4 46H36Z" ${GLASS} ${S}/>
        <path d="M50 30v30M44 54h12" stroke="#5f8f86" stroke-width="3"/>${tag}`, '磁力搅拌器');
    case 'calorimeter':
      return svg('0 0 100 120', `
        <path d="M26 26h48v70a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8Z" fill="#f3ece1" ${S}/>
        <path d="M22 20h56v10H22Z" fill="#dfe9e5" ${S}/>
        <path d="M50 6v16" ${S}/>
        <circle cx="50" cy="6" r="4" fill="#d9736a" ${S}/>
        <path d="M64 34v18" stroke="#8fb0a9" stroke-width="3"/>
        ${liquid(`<path d="M30 ${90 - ratio * 30}h40v${ratio * 30}H30Z" fill="${color}" opacity=".65"/>`)}${tag}`, '量热计');
    case 'tube':
      return svg('0 0 100 120', `
        <path d="M34 16h24M38 16v78a8 8 0 0 0 16 0V16" ${GLASS} ${S}/>
        ${liquid(`<path d="M39 ${94 - ratio * 32}h14v${ratio * 32}a7 7 0 0 1-14 0Z" fill="${color}" opacity=".65"/>`)}
        <rect x="34" y="8" width="24" height="10" rx="4" fill="#c9d9d3" ${S}/>
        <path d="M62 30h18v10H62" ${S}/>${spout(100, 120, 58, 16, 'right')}${spout(100, 120, 38, 16, 'left')}${tag}`, '试管');
    case 'rack':
      return svg('0 0 150 120', `
        <path d="M14 44h122M20 44v56M130 44v56M14 100h122" ${S}/>
        <path d="M40 26h16v52a8 8 0 0 1-16 0Z" ${GLASS} ${S}/>
        <path d="M68 26h16v52a8 8 0 0 1-16 0Z" ${GLASS} ${S}/>
        <path d="M96 26h16v52a8 8 0 0 1-16 0Z" ${GLASS} ${S}/>
        <path d="M41 58h14M69 58h14M97 58h14" stroke="${WATER}" stroke-width="8" opacity=".8"/>${tag}`, '样品架');
    case 'trough':
      return svg('0 0 150 120', `
        <path d="M10 46h130v52a10 10 0 0 1-10 10H20a10 10 0 0 1-10-10Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M14 ${98 - ratio * 32}h122v${ratio * 32}a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8Z" fill="${color}" opacity=".75"/>`)}
        <path d="M62 12h26v76a13 13 0 0 1-26 0Z" ${GLASS} ${S}/>
        <path d="M64 40h22" stroke="#8fb0a9" stroke-width="1.6"/>
        ${liquid(`<path d="M63 ${76 - ratio * 46}h24v${ratio * 46}H63Z" fill="#dceef2" opacity=".7"/>`)}${spout(150, 120, 75, 46)}${tag}`, '水槽与集气量筒');
    case 'box':
      return svg('0 0 150 120', `
        <rect x="12" y="22" width="126" height="80" rx="10" fill="rgba(255,255,255,.9)" ${S}/>
        <rect x="24" y="34" width="66" height="38" rx="5" fill="#e8f2ee" ${S}/>
        <path d="M32 60l12-14 10 10 12-18 10 14" stroke="#4e8d82" stroke-width="2.4" fill="none"/>
        <circle cx="112" cy="44" r="9" fill="#dfe9e5" ${S}/>
        <path d="M104 78h30M104 88h20" stroke="#8fb0a9" stroke-width="2.4"/>
        <path d="M24 84h56" stroke="#8fb0a9" stroke-width="2.4"/>${tag}`, '仪器');
    case 'spectrometer':
      return svg('0 0 150 120', `
        <rect x="12" y="26" width="126" height="74" rx="10" fill="rgba(255,255,255,.9)" ${S}/>
        <rect x="24" y="38" width="58" height="34" rx="5" fill="#e8f2ee" ${S}/>
        <path d="M30 62h10l8-12 8 18 8-10 6 4" stroke="#4e8d82" stroke-width="2.2" fill="none"/>
        <rect x="94" y="36" width="18" height="40" rx="3" fill="${WATER}" opacity=".8" ${S}/>
        <path d="M88 56h6M112 56h18" stroke="#e0a45e" stroke-width="3"/>
        <path d="M24 84h102" stroke="#8fb0a9" stroke-width="2.2"/>${tag}`, '分光光度计');
    case 'cell':
      return svg('0 0 150 120', `
        <path d="M14 40h44v56a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10Z" ${GLASS} ${S}/>
        <path d="M92 40h44v56a10 10 0 0 1-10 10h-24a10 10 0 0 1-10-10Z" ${GLASS} ${S}/>
        <path d="M18 70h36v26a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8Z" fill="#cfe0ea" opacity=".85"/>
        <path d="M96 70h36v26a8 8 0 0 1-8 8h-20a8 8 0 0 1-8-8Z" fill="#bcd9d2" opacity=".85"/>
        <rect x="30" y="24" width="8" height="52" rx="2" fill="#9fb0b8" ${S}/>
        <rect x="112" y="24" width="8" height="52" rx="2" fill="#c08a63" ${S}/>
        <path d="M34 24V14h82v10" ${S}/>
        <path d="M58 40h34" stroke="#8fb0a9" stroke-width="6" stroke-dasharray="4 4"/>
        <circle cx="75" cy="14" r="10" fill="#fff" ${S}/>
        <text x="75" y="18" text-anchor="middle" font-size="9" fill="#3f6e64">V</text>${tag}`, '原电池');
    case 'wireloop':
      return svg('0 0 70 150', `
        <path d="M32 8h6v84h-6Z" fill="#cfd8d4" ${S}/>
        <circle cx="35" cy="104" r="12" fill="none" ${S}/>
        <path d="M28 124c4 8 10 8 14 0" stroke="#e8a76d" stroke-width="4" fill="none"/>
        <path d="M20 134h30" ${S}/>${tag}`, '铂丝环');
    case 'bottle':
      return svg('0 0 70 150', `
        <path d="M26 12h18v16l10 16v86H16V44l10-16Z" ${GLASS} ${S}/>
        ${liquid(`<path d="M18 ${128 - ratio * 52}h34v${ratio * 52}H18Z" fill="${color}" opacity=".7"/>`)}
        <rect x="24" y="4" width="22" height="12" rx="3" fill="#52736e" ${S}/>
        <path d="M22 96h26" stroke="#fff" stroke-width="2" opacity=".7"/>
        <rect x="22" y="56" width="26" height="18" rx="3" fill="#f6f2e8" ${S}/>${spout(70, 150, 35, 10)}${tag}`, '试剂瓶');
    case 'mortar':
      return svg('0 0 150 120', `
        <path d="M28 46h94a47 47 0 0 1-94 0Z" fill="rgba(255,255,255,.85)" ${S}/>
        <path d="M28 46h94" ${S}/>
        <path d="M96 18l22-10 6 12-24 14Z" fill="#dfe9e5" ${S}/>
        <path d="M60 86h30" stroke="#8fb0a9" stroke-width="3"/>${tag}`, '研钵');
    case 'spatula':
      return svg('0 0 90 90', `
        <path d="M18 76 58 34" stroke="#8a9691" stroke-width="7" stroke-linecap="round"/>
        <ellipse cx="66" cy="26" rx="17" ry="10" transform="rotate(-45 66 26)" fill="#e7eeeb" ${S}/>${tag}`, '药匙');
    case 'paper':
      return svg('0 0 110 90', `
        <path d="M15 18h80v54H15Z" fill="#fbfaf4" ${S}/>
        <path d="M15 18 5 8h80l10 10M95 72l10-10" fill="none" ${S}/>${tag}`, '称量纸');
    case 'match':
      return svg('0 0 90 90', `
        <path d="M20 74 64 26" stroke="#d9b98a" stroke-width="7" stroke-linecap="round"/>
        <circle cx="68" cy="22" r="9" fill="#c26a4d" ${S}/>
        <path d="M70 6c5 5 4 10 0 13" stroke="#e8a76d" stroke-width="3" fill="none"/>${tag}`, '火柴');
    default:
      return svg('0 0 150 120', `
        <rect x="12" y="22" width="126" height="80" rx="10" fill="rgba(255,255,255,.9)" ${S}/>${tag}`, '器材');
  }
}

/** 台面器材：放大版图形，下方留一行状态文字。 */
export function labBenchGraphic(kind, status, options) {
  return graphicFor(kind, status, options);
}
