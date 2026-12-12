// A locally projected 3D population field. The relief is cached separately from
// the gravity network so changing the model never changes the geography.
(() => {
  'use strict';

  const figure = document.querySelector('.home-population');
  if (!figure) return;
  const canvas = figure.querySelector('.gravity-view');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;
  const range = figure.querySelector('#gravity-beta');
  const motion = figure.querySelector('.gravity-motion');
  const expand = figure.querySelector('.gravity-expand');
  const info = figure.querySelector('.gravity-info');
  const clear = figure.querySelector('.gravity-clear');
  const weather = figure.querySelector('.gravity-weather');
  const season = weather.querySelector('#gravity-season');
  const period = weather.querySelector('#gravity-period');
  const auto = weather.querySelector('button');
  const shanghai = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Shanghai', month: 'numeric', hour: 'numeric', hourCycle: 'h23',
  });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const terrain = document.createElement('canvas');
  const network = document.createElement('canvas');
  const home = { yaw: 0.48, pitch: 0.57 };
  let camera = { ...home };
  let playing = !reducedMotion.matches;
  let visible = true;
  let elapsed = 0;
  let lastTime = 0;
  let frame = 0;
  let drag = null;
  let selected = null;
  let dirty = true;
  let modelDirty = true;
  let ratio, width, height, projection, city;
  let routes = [];

  // The calendar only sets lighting and decorative layers. It never enters the model.
  const gardens = {
    spring: { sky: '#ffaac4', water: '#865675', deep: '#3e2d49', low: [182, 185, 234], high: [255, 115, 100], leaves: ['#f68d9e', '#ffc4ce', '#fff1e4'] },
    summer: { sky: '#9cf3cc', water: '#267d80', deep: '#103f4c', low: [60, 203, 156], high: [242, 177, 48], leaves: ['#378d6f', '#77b475', '#bee188'] },
    autumn: { sky: '#ffc578', water: '#a36349', deep: '#4e3037', low: [245, 148, 65], high: [255, 83, 30], leaves: ['#c64d30', '#ef812e', '#ffc053'] },
    winter: { sky: '#b3d9ff', water: '#4a7494', deep: '#243750', low: [129, 191, 245], high: [235, 171, 113], leaves: ['#bfd6e7', '#ecf8ff', '#fffef9'] },
  };
  const hours = {
    morning: { sky: '#ffdfd9', light: '#fff3cf', sun: '#fffad9', x: 0.68, y: 0.218 },
    noon: { sky: '#8dd5ff', light: '#f5faff', sun: '#fffef3', x: 0.60, y: 0.132 },
    evening: { sky: '#d3acd8', light: '#ffae76', sun: '#ffefb4', x: 0.77, y: 0.258 },
    night: { sky: '#182646', light: '#746e9c', sun: '#fff4cd', x: 0.67, y: 0.157 },
  };

  function scenery(followClock) {
    auto.setAttribute('aria-pressed', String(followClock));
    if (followClock) {
      const parts = shanghai.formatToParts(new Date());
      const month = Number(parts.find(p => p.type === 'month').value);
      const hour = Number(parts.find(p => p.type === 'hour').value);
      season.value = ['winter', 'spring', 'summer', 'autumn'][Math.floor(month % 12 / 3)];
      period.value = hour < 5 || hour >= 21 ? 'night' :
        hour < 11 ? 'morning' : hour < 17 ? 'noon' : 'evening';
    }
    if (figure.dataset.season === season.value && figure.dataset.period === period.value) return;
    figure.dataset.season = season.value;
    figure.dataset.period = period.value;
    dirty = true;
    schedule();
  }

  function syncClock() {
    if (auto.getAttribute('aria-pressed') === 'true' && !document.hidden) scenery(true);
  }

  // Stable flecks of light at each grid cell, also after rotating the camera.
  function randomSequence() {
    let state = 202612;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function readCity({ grid, hubs, cellKm }) {
    const [dx, dy] = cellKm;
    const centerX = (grid[0].length - 1) / 2;
    const centerY = (grid.length - 1) / 2;
    const random = randomSequence();
    const cells = [];
    const outline = [];
    function location(x, y) {
      const level = (grid[y][x] - 1) / 254;
      return {
        x: (x - centerX) * dx, y: (y - centerY) * dy,
        z: 0.15 + 29 * level ** 2.45, level,
      };
    }
    grid.forEach((row, y) => row.forEach((v, x) => {
      if (!v) return;
      const cell = location(x, y);
      const spark = random();
      cell.light = 0.085 + 0.45 * cell.level + spark ** 6 * 1.85;
      cell.hue = clamp((cell.level - 0.16) * 2.45 + (spark - 0.5) * 0.26, 0, 1);
      cell.edge = !row[x - 1] || !row[x + 1] || !grid[y - 1]?.[x] || !grid[y + 1]?.[x];
      cells.push(cell);
      if (cell.edge || cell.level > 0.8) outline.push(cell);
    }));
    const nodes = hubs.map(([x, y, population]) => ({ ...location(x, y), population }));
    const links = [];
    nodes.forEach((a, i) => {
      for (const b of nodes.slice(i + 1)) {
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        links.push({
          a, b, distance, mass: a.population * b.population,
          offset: random(), lift: 0.32 + 0.25 * random(),
        });
      }
    });
    return { cells, outline, nodes, links };
  }

  // Oblique perspective. Coordinates are kilometres, with vertical exaggeration.
  // Fit the whole land outline in the space between the title and the controls.
  function projectCity() {
    const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
    const lens = 265;
    function project(x, y, z) {
      const depth = x * sy + y * cy;
      const perspective = lens / (lens - depth * cp - z * sp);
      return [(x * cy - y * sy) * perspective, (depth * sp - z * cp) * perspective];
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const {x, y, z} of city.outline) {
      const [u, v] = project(x, y, z);
      minX = Math.min(minX, u);
      maxX = Math.max(maxX, u);
      minY = Math.min(minY, v);
      maxY = Math.max(maxY, project(x, y, 0)[1]);
    }
    const bounds = canvas.getBoundingClientRect();
    const head = figure.querySelector('figcaption').getBoundingClientRect().bottom - bounds.top;
    const foot = figure.querySelector('.gravity-controls').getBoundingClientRect().top - bounds.top;
    const usable = (foot - head) * ratio;
    const scale = Math.min(width * 0.91 / (maxX - minX), usable * 0.83 / (maxY - minY));
    const ox = (width - (minX + maxX) * scale) / 2;
    const oy = (head + foot) * ratio / 2 - (minY + maxY) * scale / 2 + usable * 0.025;
    function screen(x, y, z = 0) {
      const [u, v] = project(x, y, z);
      return [ox + u * scale, oy + v * scale];
    }
    return { screen, projectedWidth: scale * (maxX - minX) };
  }

  function halo(context, x, y, radius, color) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    // Fade the source hue to zero alpha without a dark rim on pastel skies.
    gradient.addColorStop(1, color.slice(0, 7) + '00');
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // A painted horizon behind the projected data. Cache it with the relief.
  function sky(context) {
    const garden = gardens[season.value], hour = hours[period.value];
    const night = period.value === 'night';
    const random = randomSequence();
    const size = Math.min(width, height);
    const horizon = height * 0.292;
    const compact = width / ratio < 420;
    const x = (compact ? 0.70 : hour.x) * width;
    const y = compact ? Math.max(65 * ratio, 0.15 * height) : hour.y * height;
    const r = size * (period.value === 'evening' ? 0.049 : 0.038);
    const wash = context.createLinearGradient(0, 0, 0, height);
    wash.addColorStop(0, hour.sky);
    wash.addColorStop(0.286, hour.light);
    wash.addColorStop(0.40, garden.water);
    wash.addColorStop(0.86, garden.deep);
    context.fillStyle = wash;
    context.fillRect(0, 0, width, height);
    context.save();
    if (night) {
      context.fillStyle = '#10193160';
      context.fillRect(0, 0, width, height);
      for (let i = 0; i < 145; i++) {
        const u = random() * width, v = random() * horizon;
        const dot = (0.2 + random() ** 4) * ratio;
        context.fillStyle = '#fff7dbab';
        context.fillRect(u, v, dot, dot);
        if (dot > ratio) halo(context, u, v, dot * 5, '#ffeaae99');
      }
    } else {
      halo(context, width * 0.18, 0, width * 0.78, garden.sky + 'a0');
      halo(context, x, y, r * 6, period.value === 'evening' ? '#ff9161' : '#ffbf899c');
    }
    halo(context, x, y, r * 2.6, hour.sun + '90');
    context.fillStyle = hour.sun;
    context.beginPath();
    context.arc(x, y, r, 0, tau);
    context.fill();
    // Feathered cloud banks made from overlapping, translucent brush strokes.
    for (let i = 0; i < 16; i++) {
      const u = random() * width, v = (0.05 + random() * 0.235) * height;
      context.fillStyle = night ? '#dbcdf309' : '#fffdf31c';
      for (let j = 0; j < 26; j++) {
        const t = random() - 0.5;
        context.beginPath();
        context.ellipse(u + t * size * 0.29, v - size * (0.25 - t * t) * random() * 0.064,
          size * (0.009 + random() * 0.061), size * (0.001 + random() * 0.005), -0.035, 0, tau);
        context.fill();
      }
    }
    for (let i = 0; i < 3; i++) {
      context.beginPath();
      context.moveTo(0, horizon);
      for (let j = 0; j <= 600; j++) {
        const t = j / 600;
        const ridge = Math.sin(16 * t + 2 * i) + 0.45 * Math.sin(47 * t + 4 * i) +
          0.24 * Math.sin(102 * t + i) + 0.12 * Math.cos(210 * t) + 0.15 * random();
        context.lineTo(width * t, horizon - size * (0.023 - i * 0.007) * (1.8 + ridge) *
          Math.min(1, Math.abs(t - x / width) * 3.2));
      }
      context.lineTo(width, horizon);
      context.fillStyle = garden.water + '37';
      context.fill();
    }
    for (let i = 0; i < 1350; i++) {
      const t = random() ** 2, glint = i < 220;
      const u = glint ? x + (random() - 0.5) * r * (2 + t * 4) : width * random();
      const v = horizon + t * size * (glint ? 0.2 : 0.52);
      context.fillStyle = glint ? hour.sun + '67' : '#fffbee2e';
      context.fillRect(u, v, size * (0.002 + 0.025 * random() ** 3), (0.25 + t) * ratio);
    }
    context.restore();
  }

  function leaf(c, x, y, angle, length, color) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(length, length);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(0.2, -0.32, 0.62, -0.36, 1, 0);
    c.bezierCurveTo(0.58, 0.28, 0.23, 0.36, 0, 0);
    c.fill();
    c.restore();
  }

  function bough(c) {
    const random = randomSequence();
    const {leaves, deep} = gardens[season.value];
    const spring = season.value === 'spring', winter = season.value === 'winter';
    c.save();
    c.translate(width, Math.max(57 * ratio, height * 0.135));
    const unit = Math.min(width, height) / 680;
    c.scale(-unit, unit);
    c.lineCap = 'round';
    function branch(x, y, angle, length, depth) {
      const u = x + length * Math.cos(angle), v = y + length * Math.sin(angle);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + length * 0.26, y + length * 0.09, u, v);
      c.lineWidth = 0.56 + depth ** 2 * 0.21;
      c.strokeStyle = deep + 'af';
      c.stroke();
      if (depth) {
        branch(u, v, angle + random() * 0.68 - 0.44, length * 0.76, depth - 1);
        branch(u, v, angle + (random() < 0.5 ? -1 : 1) * (0.56 + random() * 0.78), length * 0.64, depth - 1);
      }
      if (depth > 2) return;
      for (let i = 0; i < (winter ? 2 : 5); i++) {
        const px = u + (random() - 0.5) * 16, py = v + (random() - 0.5) * 10;
        const color = leaves[Math.floor(random() * 3)];
        if (spring || winter) {
          const radius = (spring ? 4 : 2) * (0.6 + random());
          c.fillStyle = color + 'dc';
          for (let k = 0; k < (spring ? 5 : 1); k++) {
            c.beginPath();
            c.arc(px + Math.cos(k * tau / 5) * radius * 0.84, py + Math.sin(k * tau / 5) * radius * 0.84,
              radius * 0.79, 0, tau);
            c.fill();
          }
          if (spring) {
            c.fillStyle = '#ca6e61';
            c.fillRect(px - 1, py - 1, 2, 2);
          }
        } else {
          leaf(c, u, v, angle + (random() - 0.38) * 3.5, 7 + random() * 15, color + 'c9');
        }
      }
    }
    branch(-6, 0, 0.27, 48, 4);
    branch(-10, 4, 1.05, 38, 4);
    c.restore();
  }

  function water(context) {
    const random = randomSequence();
    sky(context);
    const [cx, cy] = projection(0, 0);
    context.save();
    context.translate(cx, cy);
    context.scale(1, 0.6);
    halo(context, 0, 0, Math.min(width, height) * 0.49, gardens[season.value].deep + 'ca');
    context.restore();
    // Concentric ground-plane distance rings, with fine ticks at the bearings.
    context.save();
    context.beginPath();
    context.rect(0, height * 0.292, width, height);
    context.clip();
    context.lineWidth = 0.6 * ratio;
    for (let r = 10; r <= 100; r += 10) {
      context.beginPath();
      for (let deg = 0; deg <= 360; deg++) {
        const a = deg * tau / 360;
        const [u, v] = projection(r * Math.cos(a), r * Math.sin(a));
        context.lineTo(u, v);
      }
      context.strokeStyle = r % 30 === 0 ? '#fff7de38' : '#fff7de19';
      context.stroke();
      if (r === 60) {
        context.beginPath();
        for (let i = 0; i < 180; i++) {
          const a = i * tau / 180;
          const length = i % 5 === 0 ? 1.6 : 0.55;
          context.moveTo(...projection(r * Math.cos(a), r * Math.sin(a)));
          context.lineTo(...projection((r + length) * Math.cos(a), (r + length) * Math.sin(a)));
        }
        context.stroke();
      }
    }
    for (let i = 0; i < 9400; i++) {
      const [u, v] = projection((random() - 0.5) * 180, (random() - 0.5) * 180);
      const size = (0.23 + random() ** 5 * 0.9) * ratio;
      context.fillStyle = random() > 0.03 ? '#83dacf45' : '#f8dbb996';
      context.fillRect(u, v, size, size);
    }
    context.restore();
  }

  function renderTerrain() {
    const view = projectCity();
    projection = view.screen;
    const ground = terrain.getContext('2d', { alpha: false, willReadFrequently: true });
    water(ground);
    // Accumulate thousands of vertical filaments in a radiance buffer. Tone
    // mapping after projection lets dense clusters glow without clipping them.
    const light = new Float32Array(width * height);
    const heat = new Float32Array(width * height);
    const gain = clamp((view.projectedWidth / 970) ** 1.7, 0.055, 2.6);
    for (const cell of city.cells) {
      const {x, y, z, hue, edge} = cell;
      const [u, v] = projection(x, y, z);
      const [bx, by] = projection(x, y);
      const floor = Math.floor(by), top = Math.floor(v);
      const span = Math.max(1, floor - top);
      const bright = gain * cell.light;
      const base = floor * width + Math.floor(bx);
      light[base] += gain * (edge ? 0.85 : 0.04);
      for (let step = 0; step <= span; step++) {
        const t = step / span;
        const col = u + (bx - u) * t;
        const left = Math.floor(col);
        const index = (top + step) * width + left;
        const intensity = step === 0 ? bright * 1.9 :
          bright * (0.008 + 0.065 * (1 - t) ** 2) * (step % 4 === 0 ? 1.2 : 0.4);
        const amount = intensity * (col - left);
        light[index] += intensity - amount;
        light[index + 1] += amount;
        heat[index] += (intensity - amount) * hue;
        heat[index + 1] += amount * hue;
      }
    }
    const pixels = ground.getImageData(0, 0, width, height);
    const rgb = pixels.data;
    const {low, high, deep} = gardens[season.value];
    for (let i = 0; i < light.length; i++) {
      const energy = light[i];
      if (energy <= 0) continue;
      const hot = heat[i] / energy;
      const power = 1 - Math.exp(-energy);
      const offset = 4 * i;
      rgb[offset] += (low[0] + (high[0] - low[0]) * hot) * power;
      rgb[offset + 1] += (low[1] + (high[1] - low[1]) * hot) * power;
      rgb[offset + 2] += (low[2] + (high[2] - low[2]) * hot) * power;
      const core = Math.max(0, energy - 1.2) * 28;
      rgb[offset] += core;
      rgb[offset + 1] += core;
      rgb[offset + 2] += core;
    }
    ground.putImageData(pixels, 0, 0);
    ground.save();
    ground.globalCompositeOperation = 'screen';
    ground.globalAlpha = 0.13;
    ground.filter = 'blur(' + 3 * ratio + 'px)';
    ground.drawImage(terrain, 0, 0);
    ground.restore();
    const edgeFade = ground.createLinearGradient(0, 0, 0, height);
    edgeFade.addColorStop(0.72, deep + '00');
    edgeFade.addColorStop(0.85, deep);
    ground.fillStyle = edgeFade;
    ground.fillRect(0, 0, width, height);
    bough(ground);
  }

  function updateFlows() {
    const beta = Number(range.value);
    const links = selected ? city.links.filter(link => link.a === selected || link.b === selected) : city.links;
    let total = 0, weightedDistance = 0;
    for (const link of links) {
      link.flow = link.mass / link.distance ** beta;
      total += link.flow;
      weightedDistance += link.distance * link.flow;
    }
    range.style.setProperty('--position', (beta / Number(range.max)) * 100 + '%');
    figure.querySelector('#gravity-value').value = beta.toFixed(1);
    figure.querySelector('#gravity-mean output').value = (weightedDistance / total).toFixed(1) + ' km';
    const overlay = network.getContext('2d', { alpha: false });
    overlay.drawImage(terrain, 0, 0);
    overlay.save();
    overlay.globalCompositeOperation = 'lighter';
    routes = [];
    for (const link of links) {
      const share = link.flow / total;
      const strength = Math.sqrt(share * (selected ? 54 : 160));
      if (!selected && strength < 0.21) continue;
      const { a, b, distance, lift } = link;
      const start = projection(a.x, a.y, a.z);
      const end = projection(b.x, b.y, b.z);
      const peak = projection((a.x + b.x) / 2, (a.y + b.y) / 2,
        (a.z + b.z) / 2 + lift * Math.min(78, distance) + 5);
      const control = peak.map((value, i) => 2 * value - (start[i] + end[i]) / 2);
      overlay.beginPath();
      overlay.moveTo(...start);
      overlay.quadraticCurveTo(...control, ...end);
      overlay.lineWidth = (0.36 + Math.min(1, strength) * 0.58) * ratio;
      overlay.strokeStyle = '#ffb464';
      overlay.globalAlpha = clamp(0.24 * strength ** 1.55, selected ? 0.09 : 0, 0.75);
      overlay.stroke();
      if (strength > 0.47) routes.push({ start, end, control, strength, link });
    }
    overlay.globalAlpha = 1;
    for (const {x, y, z, population} of city.nodes) {
      const [u, v] = projection(x, y, z);
      const radius = (1 + Math.sqrt(population / 2e6) * 1.1) * ratio;
      halo(overlay, u, v, 11 * radius, '#ff771e4d');
      halo(overlay, u, v, 4 * radius, '#ffa32bba');
      overlay.beginPath();
      overlay.arc(u, v, radius, 0, tau);
      overlay.fillStyle = '#fff3bc';
      overlay.fill();
    }
    if (selected) {
      const [u, v] = projection(selected.x, selected.y, selected.z);
      overlay.strokeStyle = '#ffda9f';
      overlay.lineWidth = 1.25 * ratio;
      overlay.beginPath();
      overlay.arc(u, v, 9 * ratio, 0, tau);
      overlay.stroke();
    }
    overlay.restore();
  }

  function drift() {
    const random = randomSequence();
    const { leaves } = gardens[season.value];
    const size = Math.min(width, height);
    const summer = season.value === 'summer', winter = season.value === 'winter';
    ctx.save();
    for (let i = 0; i < (winter ? 88 : 34); i++) {
      const speed = 0.4 + random() * 0.6;
      const t = elapsed * 0.00055 * speed + random() * tau;
      const h = (random() + elapsed * 0.000038 * speed) % 1;
      const x = random() * width + size * (0.04 * Math.sin(t) - 0.10 * h);
      const y = height * (summer ? 0.68 - h * 0.44 + Math.sin(t) * 0.04 : 0.83 * h);
      const s = size * speed * 0.004;
      ctx.globalAlpha = Math.sin(h * Math.PI) * (summer ? 0.56 + 0.4 * Math.cos(t * 3) : 0.83);
      if (summer || winter) {
        halo(ctx, x, y, s * (summer ? 4.5 : 2), summer ? '#fff992ce' : '#ffffffe0');
        ctx.fillStyle = summer ? '#fff8ad' : '#fffffff0';
        ctx.beginPath();
        ctx.arc(x, y, s * 0.75, 0, tau);
        ctx.fill();
      } else {
        leaf(ctx, x, y, t + Math.sin(t), s * 4.4, leaves[i % 3]);
      }
    }
    ctx.restore();
  }

  function streams() {
    ctx.drawImage(network, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const {start, end, control, strength, link} of routes) {
      const progress = (link.offset + elapsed / (2600 + 78 * link.distance)) % 1;
      const t = link.offset > 0.5 ? progress : 1 - progress;
      const lead = (link.offset > 0.5 ? -1 : 1) * Math.min(0.13, progress);
      const point = (k, d) => start[d] * (1 - k) ** 2 + 2 * control[d] * k * (1 - k) + end[d] * k ** 2;
      const u = point(t, 0), v = point(t, 1);
      ctx.globalAlpha = Math.min(1, strength ** 1.7 * 0.62) * Math.min(1, (1 - progress) * 18);
      const tail = ctx.createLinearGradient(u, v, point(t + lead, 0), point(t + lead, 1));
      tail.addColorStop(0, '#ffedb8');
      tail.addColorStop(0.36, '#ffad5b99');
      tail.addColorStop(1, '#ff8e3900');
      ctx.strokeStyle = tail;
      ctx.lineWidth = ratio * Math.min(1.65, 0.5 + strength * 0.6);
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const k = t + lead * i / 6;
        ctx.lineTo(point(k, 0), point(k, 1));
      }
      ctx.stroke();
      halo(ctx, u, v, 4.2 * ratio, '#ffb24090');
    }
    ctx.restore();
  }

  function draw(now) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (!dirty && !modelDirty && playing && now - lastTime < 30) {
      schedule();
      return;
    }
    if (playing && lastTime) elapsed += Math.min(80, now - lastTime);
    lastTime = now;
    if (dirty) renderTerrain();
    if (dirty || modelDirty) updateFlows();
    dirty = modelDirty = false;
    streams();
    drift();
    if (playing) schedule();
  }

  function schedule() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    ratio = Math.min(2, Math.max(1.5, devicePixelRatio), Math.sqrt(2900000 / (box.width * box.height)));
    width = Math.round(box.width * ratio);
    height = Math.round(box.height * ratio);
    for (const surface of [canvas, terrain, network]) {
      surface.width = width;
      surface.height = height;
    }
    dirty = true;
    schedule();
  }

  function setPlaying(value) {
    playing = value;
    motion.title = value ? 'Pause motion' : 'Play motion';
    motion.setAttribute('aria-label', motion.title);
    motion.classList.toggle('is-paused', !value);
    lastTime = 0;
    schedule();
  }

  function setExpanded(value) {
    figure.classList.toggle('is-expanded', value);
    expand.title = value ? 'Exit expanded view' : 'Expand view';
    expand.setAttribute('aria-label', expand.title);
    expand.setAttribute('aria-expanded', String(value));
    document.querySelectorAll('.navigation-wrapper, .profile-language, .footer-wrap')
      .forEach(element => { element.inert = value; });
    resize();
  }

  function rotate(yaw, pitch) {
    camera.yaw = yaw;
    camera.pitch = clamp(pitch, 0.29, 1.2);
    dirty = true;
    schedule();
  }

  function selectCenter(node) {
    selected = node;
    clear.hidden = !node;
    figure.querySelector('.gravity-hint').hidden = !!node;
    if (node) {
      const million = (node.population / 1e6).toFixed(2);
      clear.textContent = million + 'M residents';
      clear.setAttribute('aria-label', 'Show all centers. Selected area has ' + million + ' million residents.');
      clear.title = 'Show all centers';
    }
    modelDirty = true;
    schedule();
  }

  function activate(data) {
    city = readCity(data);
    figure.querySelector('.gravity-poster').hidden = true;
    figure.querySelector('.gravity-scene').hidden = false;
    figure.classList.add('is-ready');
    weather.hidden = false;
    weather.addEventListener('change', () => scenery(false));
    auto.addEventListener('click', () => scenery(true));
    scenery(true);
    setInterval(syncClock, 60000);
    range.addEventListener('input', () => {
      modelDirty = true;
      schedule();
    });
    motion.addEventListener('click', () => setPlaying(!playing));
    info.addEventListener('toggle', () => {
      if (info.open) info.querySelector('.gravity-note').scrollIntoView({ block: 'nearest' });
    });
    clear.addEventListener('click', () => {
      selectCenter(null);
      canvas.focus({ preventScroll: true });
    });
    reducedMotion.addEventListener('change', event => setPlaying(!event.matches));
    expand.addEventListener('click', () => setExpanded(!figure.classList.contains('is-expanded')));
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (info.open) info.open = false;
      else if (selected) selectCenter(null);
      else if (figure.classList.contains('is-expanded')) {
        setExpanded(false);
        expand.focus();
      }
    });
    document.addEventListener('pointerdown', event => {
      if (!info.contains(event.target)) info.open = false;
    });
    canvas.addEventListener('keydown', event => {
      const { yaw, pitch } = camera;
      switch (event.key) {
        case 'Home':
          selectCenter(null);
          rotate(home.yaw, home.pitch);
          break;
        case 'Enter':
          selectCenter(city.nodes[(city.nodes.indexOf(selected) + 1) % city.nodes.length]);
          break;
        case 'ArrowLeft': rotate(yaw - 0.13, pitch); break;
        case 'ArrowRight': rotate(yaw + 0.13, pitch); break;
        case 'ArrowUp': rotate(yaw, pitch + 0.08); break;
        case 'ArrowDown': rotate(yaw, pitch - 0.08); break;
        default: return;
      }
      event.preventDefault();
    });
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      canvas.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, ...camera };
    });
    canvas.addEventListener('pointermove', event => {
      if (!drag || !canvas.hasPointerCapture(event.pointerId)) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
      drag.moved = true;
      const dx = (event.clientX - drag.x) / canvas.clientWidth;
      const dy = (event.clientY - drag.y) / canvas.clientHeight;
      rotate(drag.yaw + dx * 4, drag.pitch - dy * 1.6);
    });
    canvas.addEventListener('pointerup', event => {
      if (!drag || drag.moved || !projection || !event.isPrimary) return;
      const rect = canvas.getBoundingClientRect();
      let nearest = null;
      let best = 23;
      for (const node of city.nodes) {
        const [x, y] = projection(node.x, node.y, node.z);
        const distance = Math.hypot(x / ratio + rect.left - event.clientX, y / ratio + rect.top - event.clientY);
        if (distance < best) {
          nearest = node;
          best = distance;
        }
      }
      selectCenter(nearest === selected ? null : nearest);
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    canvas.addEventListener('dblclick', () => {
      selectCenter(null);
      rotate(home.yaw, home.pitch);
    });
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      lastTime = 0;
      schedule();
    }).observe(figure);
    document.addEventListener('visibilitychange', () => {
      syncClock();
      lastTime = 0;
      schedule();
    });
    resize();
    setPlaying(playing);
  }

  fetch('/assets/data/shanghai-gravity.json')
    .then(response => {
      if (!response.ok) throw new Error('Failed to load the Shanghai grid.');
      return response.json();
    })
    .then(activate)
    .catch(() => {
      // Network failures leave the same model at its initial setting.
      figure.classList.remove('is-ready');
      weather.hidden = true;
      figure.querySelector('.gravity-scene').hidden = true;
      figure.querySelector('.gravity-poster').hidden = false;
    });
})();
