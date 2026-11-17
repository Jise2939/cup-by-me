'use strict';

const $ = (id) => document.getElementById(id);
const W = 900;
const H = 360;
const blankPaper = '#fff6e3';
const templates = [
  { name: 'Classic Christmas', paper: '#a62332', ink: '#ffdd92', marks: ['star', 'heart'] },
  { name: 'Winter Wonderland', paper: '#dfedf0', ink: '#325664', marks: ['snow', 'star'] },
  { name: 'Coffee Lover', paper: '#eecda6', ink: '#653a28', marks: ['bean', 'heart'] },
  { name: 'Golden Holiday', paper: '#fff0bf', ink: '#865225', marks: ['star', 'snow'] }
];

const artwork = $('artwork');
const sheet = document.createElement('canvas');
sheet.width = W;
sheet.height = H;
const inkLayer = sheet.cloneNode();
const rotated = sheet.cloneNode();
const ctx = artwork.getContext('2d');
const sheetCtx = sheet.getContext('2d');
const inkCtx = inkLayer.getContext('2d');
const rotatedCtx = rotated.getContext('2d');
const cup = $('cup');
const fallback = cup.cloneNode();
fallback.removeAttribute('id');
fallback.removeAttribute('tabindex');
fallback.hidden = true;
cup.after(fallback);
const cupCtx = fallback.getContext('2d');
let model = null;
try { model = createCupModel(cup); } catch { /* The canvas projection is still available. */ }
let yaw = 0;
let pitch = .23;
let drag = null;
let dirtyArtwork = true;
let eraserPoint = null;
let eraserSize = 58;
let brushSize = 18;
const position = { x: W / 2, y: H / 2 };
const blankDesign = { template: null, edits: [] };
const history = [blankDesign];
let revision = 0;
let stroke = null;
let keyboard = false;
let tool = 'draw';
let pendingFrame = 0;

function mark(g, kind, x, y, size, color, tilt = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(size / 40, size / 40);
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = 2.8;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (kind === 'star') {
    g.moveTo(0, -19);
    g.quadraticCurveTo(3, -3, 18, 0);
    g.quadraticCurveTo(3, 2, 0, 18);
    g.quadraticCurveTo(-3, 3, -17, 0);
    g.quadraticCurveTo(-2, -3, 0, -19);
    g.stroke();
  } else if (kind === 'snow') {
    for (let n = 0; n < 6; n++) {
      g.moveTo(0, 0);
      g.lineTo(0, 18);
      g.moveTo(-5, 12);
      g.lineTo(0, 8);
      g.lineTo(5, 12);
      g.rotate(Math.PI / 3);
    }
    g.stroke();
  } else if (kind === 'bean') {
    g.rotate(-.55);
    g.ellipse(0, 0, 11, 17, 0, 0, Math.PI * 2);
    g.moveTo(1, -15);
    g.bezierCurveTo(-10, -6, 10, 4, -1, 15);
    g.stroke();
  } else if (kind === 'tree') {
    g.moveTo(0, -19);
    g.lineTo(12, -2); g.lineTo(6, -2); g.lineTo(16, 10);
    g.lineTo(-16, 10); g.lineTo(-6, -2); g.lineTo(-12, -2);
    g.closePath(); g.moveTo(0, 10); g.lineTo(0, 18);
    g.stroke();
  } else if (kind === 'ribbon') {
    g.moveTo(0, 0);
    g.bezierCurveTo(-26, -26, -26, 1, 0, 0);
    g.bezierCurveTo(26, -25, 26, 2, 0, 0);
    g.quadraticCurveTo(-6, 9, -11, 16);
    g.moveTo(0, 0); g.quadraticCurveTo(5, 10, 12, 16);
    g.stroke();
  } else if (kind === 'steam') {
    for (const x of [-10, 0, 10]) {
      g.moveTo(x, 15);
      g.bezierCurveTo(x - 15, 1, x + 13, -7, x, -16);
    }
    g.stroke();
  } else {
    g.moveTo(0, 14);
    g.bezierCurveTo(-33, -7, -8, -22, 0, -8);
    g.bezierCurveTo(9, -23, 32, -7, 0, 14);
    g.stroke();
  }
  g.restore();
}

function paintTemplate(g, template, width, height, background = true) {
  g.save();
  g.scale(width / W, height / H);
  if (background) {
    g.fillStyle = template.paper;
    g.fillRect(0, 0, W, H);
  }
  if (template.marks.length) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 9; col++) {
        const x = col * 100 + (row % 2 ? 28 : 65);
        const y = 79 + row * 100 + Math.sin(col * 1.7) * 13;
        const type = template.marks[(row + col) % 2];
        const size = 36 + ((col * 17 + row * 22) % 26);
        mark(g, type, x, y, size, template.ink, Math.sin(col * 3 + row) * .28);
      }
    }
    g.strokeStyle = template.ink;
    g.lineWidth = 2;
    for (const edge of [24, H - 24]) {
      g.beginPath();
      g.moveTo(0, edge);
      for (let x = 0; x <= W; x += 5) g.lineTo(x, edge + Math.sin(x * Math.PI / 45) * 3);
      g.stroke();
    }
  }
  g.restore();
}

function paintEdit(g, edit) {
  // Draw translated copies on either side of the wrap seam.
  const repeat = edit.repeat ?? 1;
  for (let index = -1; index <= repeat; index++) {
    g.save();
    g.translate(index * W / repeat, 0);
    drawMark(g, edit);
    g.restore();
  }
}

function drawMark(g, edit) {
  g.save();
  const color = edit.color;
  g.fillStyle = g.strokeStyle = color;
  if (edit.kind === 'stamp') {
    mark(g, edit.mark, edit.x, edit.y, edit.size * 2.2, color);
  } else if (edit.kind === 'text') {
    g.font = `${edit.size + 17}px Handlee, cursive`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(edit.text, edit.x, edit.y, W);
  } else {
    if (edit.kind === 'erase') g.globalCompositeOperation = 'destination-out';
    const [first, ...rest] = edit.points;
    g.lineWidth = edit.size;
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    if (rest.some(({ x, y }) => x !== first.x || y !== first.y)) {
      g.moveTo(first.x, first.y);
      for (const point of rest) g.lineTo(point.x, point.y);
      g.stroke();
    } else {
      g.arc(first.x, first.y, edit.size / 2, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

function update(artChanged = true) {
  dirtyArtwork ||= artChanged;
  if (!pendingFrame) pendingFrame = requestAnimationFrame(render);
}

function paperColor(design = history[revision]) {
  return design.paper ?? templates[design.template]?.paper ?? blankPaper;
}

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255);
  const [r, g, b] = rgb.map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return r * .2126 + g * .7152 + b * .0722;
}

function automaticInk(paper) {
  const background = luminance(paper);
  const red = luminance('#a62332');
  const contrast = (Math.max(background, red) + .05) / (Math.min(background, red) + .05);
  return background >= .3 && contrast >= 4.5 ? '#a62332' : background >= .179 ? '#000000' : '#ffffff';
}

function syncColor() {
  const paper = paperColor();
  $('paper').value = paper;
  if ($('auto-ink').checked) $('ink').value = automaticInk(paper);
}

function render() {
  if (pendingFrame) cancelAnimationFrame(pendingFrame);
  pendingFrame = 0;
  const design = history[revision];
  const refresh = dirtyArtwork;
  if (refresh) {
    // The eraser clears both template and user artwork, exposing the base paper.
    inkCtx.clearRect(0, 0, W, H);
    if (design.template !== null) paintTemplate(inkCtx, templates[design.template], W, H, false);
    for (const edit of design.edits) paintEdit(inkCtx, edit);
    if (stroke) paintEdit(inkCtx, stroke);
    sheetCtx.fillStyle = paperColor();
    sheetCtx.fillRect(0, 0, W, H);
    sheetCtx.drawImage(inkLayer, 0, 0);
    dirtyArtwork = false;
  }

  ctx.drawImage(sheet, 0, 0);
  if (keyboard || eraserPoint) {
    const point = keyboard ? position : eraserPoint;
    const radius = tool === 'erase' ? Number($('size').value) / 2 : 11;
    ctx.save();
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#381b13';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  if (model) {
    model.render(sheet, yaw, pitch, refresh);
  } else {
    fallback.hidden = false;
    $('preview-mode').textContent = '2D preview';
    renderCup(cupCtx, yaw);
  }
}

function ellipse(g, x, y, rx, ry, color) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function renderCup(g, degrees) {
  g.clearRect(0, 0, 500, 430);
  const shadow = g.createRadialGradient(250, 374, 4, 250, 374, 145);
  shadow.addColorStop(0, '#69463050');
  shadow.addColorStop(1, '#69463000');
  ellipse(g, 250, 374, 145, 21, shadow);

  // Orthographic projection of the front of a tapered circular surface.
  // Angle controls the texture's starting longitude, including at its seam.
  const offset = Math.round((degrees % 360) / 360 * W);
  rotatedCtx.drawImage(sheet, -offset, 0);
  rotatedCtx.drawImage(sheet, W - offset, 0);
  g.save();
  g.beginPath();
  g.moveTo(135, 112);
  g.lineTo(365, 112);
  g.lineTo(338, 348);
  g.ellipse(250, 348, 88, 17, 0, 0, Math.PI);
  g.closePath();
  g.clip();
  g.fillStyle = paperColor();
  g.fillRect(130, 100, 240, 270);
  const strips = 120;
  for (let i = 0; i < strips; i++) {
    const left = (i / strips - .5) * Math.PI;
    const right = ((i + 1) / strips - .5) * Math.PI;
    const angle = (left + right) / 2;
    const x = Math.sin(left);
    const y = Math.cos(angle);
    const width = 115 * (Math.sin(right) - x) + 1.15;
    const top = 94 + 23 * y;
    const bottom = 348 + 17 * y;
    g.save();
    g.transform(1, 0, -27 * x / (bottom - top), 1, 250 + 115 * x, top);
    g.drawImage(rotated, W / 4 + i * W / 2 / strips, 0, W / 2 / strips, H, 0, 0, width, bottom - top);
    g.restore();
  }
  const shade = g.createLinearGradient(135, 0, 365, 0);
  shade.addColorStop(0, '#351c1575');
  shade.addColorStop(.23, '#351c1512');
  shade.addColorStop(.46, '#ffffff38');
  shade.addColorStop(.66, '#ffffff06');
  shade.addColorStop(1, '#351c1575');
  g.fillStyle = shade;
  g.fillRect(130, 105, 240, 270);
  g.restore();

  const lid = g.createLinearGradient(126, 0, 374, 0);
  lid.addColorStop(0, '#281715');
  lid.addColorStop(.38, '#70483a');
  lid.addColorStop(1, '#2e1a16');
  g.fillStyle = lid;
  g.beginPath();
  g.moveTo(125, 98);
  g.lineTo(139, 69);
  g.quadraticCurveTo(250, 42, 361, 69);
  g.lineTo(375, 98);
  g.lineTo(375, 115);
  g.bezierCurveTo(375, 145, 125, 145, 125, 115);
  g.closePath();
  g.fill();
  ellipse(g, 250, 72, 111, 24, '#754d3e');
  ellipse(g, 284, 69, 21, 5, '#2e1a16');
  g.strokeStyle = '#bd8f72';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(127, 101);
  g.bezierCurveTo(145, 128, 355, 128, 373, 101);
  g.stroke();
}

const templateButtons = templates.map((template, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'template';
  const thumb = document.createElement('canvas');
  thumb.width = 180;
  thumb.height = 95;
  paintTemplate(thumb.getContext('2d'), template, 180, 95);
  const image = new Image(180, 95);
  image.alt = '';
  image.src = thumb.toDataURL();
  const label = document.createElement('span');
  label.textContent = template.name;
  button.append(image, label);
  button.addEventListener('click', () => {
    if (history[revision].template === index && !history[revision].paper) return;
    $('auto-ink').checked = true;
    commit({ ...history[revision], template: index, paper: undefined });
    $('status').textContent = `${template.name} applied.`;
  });
  $('templates').append(button);
  return button;
});

function syncHistory() {
  syncColor();
  $('undo').disabled = revision === 0;
  $('redo').disabled = revision === history.length - 1;
  const design = history[revision];
  $('clear-canvas').disabled = design.template === null && !design.edits.length && paperColor(design) === blankPaper;
  templateButtons.forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === history[revision].template));
  });
  update();
}

function commit(design) {
  history.splice(revision + 1, Infinity, design);
  revision++;
  if (history.length > 81) {
    history.shift();
    revision--;
  }
  syncHistory();
}

function addEdit(edit) {
  const design = history[revision];
  commit({ ...design, edits: [...design.edits, edit] });
  $('status').textContent = 'Artwork updated.';
}

function selectTool(name) {
  const size = $('size');
  if (tool === 'erase') eraserSize = Number(size.value);
  else brushSize = Number(size.value);
  tool = name;
  size.max = name === 'erase' ? 145 : 65;
  size.value = name === 'erase' ? eraserSize : brushSize;
  artwork.classList.toggle('erasing', name === 'erase');
  eraserPoint = null;
  for (const id of ['ink-option', 'auto-option', 'repeat-option']) $(id).hidden = name === 'erase';
  update(false);
  document.querySelectorAll('[data-tool]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.tool === name));
  });
  $('stamp-option').hidden = name !== 'stamp';
  $('text-option').hidden = name !== 'text';
  const instruction = {
    draw: 'Draw anywhere on the flat cup wrap.',
    erase: 'Erase marks and template patterns to reveal the cup color.',
    stamp: 'Choose a stamp, then tap the wrap to place it.',
    text: 'Type your message, then tap the wrap to place it.'
  };
  $('art-help').textContent = `${instruction[name]} Keyboard: arrows move, Space applies the tool.`;
}

function beginEdit(point) {
  const edit = {
    kind: tool, color: $('ink').value, size: Number($('size').value),
    repeat: tool === 'erase' ? 1 : Number($('repeat').value), ...point
  };
  if (tool === 'stamp') addEdit({ ...edit, mark: $('stamp').value });
  else if (tool === 'text') {
    const text = $('words').value.trim();
    if (text) addEdit({ ...edit, text });
    else $('words').focus();
  } else stroke = { ...edit, points: [point] };
  update();
}

function finishStroke() {
  if (!stroke) return;
  const edit = stroke;
  stroke = null;
  addEdit(edit);
}

function coordinates(event) {
  const box = artwork.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(W, (event.clientX - box.left) * W / box.width)),
    y: Math.max(0, Math.min(H, (event.clientY - box.top) * H / box.height))
  };
}

artwork.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  keyboard = false;
  artwork.setPointerCapture(event.pointerId);
  beginEdit(coordinates(event));
});
artwork.addEventListener('pointermove', (event) => {
  if (tool === 'erase') eraserPoint = coordinates(event);
  if (stroke && artwork.hasPointerCapture(event.pointerId)) {
    const points = event.getCoalescedEvents?.();
    for (const sample of points?.length ? points : [event]) stroke.points.push(coordinates(sample));
    update();
  } else if (eraserPoint) update(false);
});
artwork.addEventListener('pointerleave', () => { eraserPoint = null; update(false); });
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  artwork.addEventListener(event, (pointer) => {
    if (!pointer.isPrimary) return;
    if (stroke && event === 'pointerup') stroke.points.push(coordinates(pointer));
    if (pointer.pointerType !== 'mouse') eraserPoint = null;
    finishStroke();
  });
}
artwork.addEventListener('focus', () => { keyboard = true; update(); });
artwork.addEventListener('blur', () => { keyboard = false; update(); });
artwork.addEventListener('keydown', (event) => {
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (directions[event.key]) {
    event.preventDefault();
    keyboard = true;
    const [dx, dy] = directions[event.key];
    const step = event.shiftKey ? 40 : 10;
    position.x = Math.min(W - 1, Math.max(1, position.x + dx * step));
    position.y = Math.min(H - 1, Math.max(1, position.y + dy * step));
    update();
  } else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    beginEdit({ ...position });
    finishStroke();
  }
});

for (const button of document.querySelectorAll('[data-tool]')) {
  button.addEventListener('click', () => selectTool(button.dataset.tool));
}
$('undo').addEventListener('click', () => { revision--; syncHistory(); });
$('redo').addEventListener('click', () => { revision++; syncHistory(); });
$('clear-canvas').addEventListener('click', () => {
  commit(blankDesign);
  $('undo').focus();
  $('status').textContent = 'Canvas cleared. Undo restores your design.';
});
const scrollTemplates = (direction) => {
  $('templates').scrollBy({ left: direction * 212, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
};
$('prev-template').addEventListener('click', () => scrollTemplates(-1));
$('next-template').addEventListener('click', () => scrollTemplates(1));
$('paper').addEventListener('change', () => {
  commit({ ...history[revision], paper: $('paper').value });
});
$('auto-ink').addEventListener('change', syncColor);
$('ink').addEventListener('input', () => { $('auto-ink').checked = false; });
$('size').addEventListener('input', () => update(false));

function turn(dx, dy) {
  // Positive model yaw moves the face left in both renderers.
  yaw = ((yaw - dx) % 360 + 360) % 360;
  pitch = Math.max(-.52, Math.min(.7, pitch + dy));
  update(false);
}

for (const target of [cup, fallback]) {
  target.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    target.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY };
    target.classList.add('dragging');
  });
  target.addEventListener('pointermove', (event) => {
    if (!drag || !target.hasPointerCapture(event.pointerId)) return;
    turn((event.clientX - drag.x) * 360 / target.clientWidth, (event.clientY - drag.y) * .008);
    drag = { x: event.clientX, y: event.clientY };
  });
  target.addEventListener('lostpointercapture', () => {
    drag = null;
    target.classList.remove('dragging');
  });
}

function keyTurn(event) {
  const movement = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -.09], ArrowDown: [0, .09] };
  if (!movement[event.key]) return;
  event.preventDefault();
  turn(...movement[event.key]);
}
cup.addEventListener('keydown', keyTurn);
fallback.addEventListener('keydown', keyTurn);

function enableFallback() {
  model = null;
  cup.hidden = true;
  fallback.hidden = false;
  fallback.tabIndex = 0;
  fallback.setAttribute('aria-label', 'Interactive 2D cup preview');
  $('cup-help').textContent = 'Drag left or right to turn the cup. The left and right arrow keys also work.';
  update(false);
}

if (!model) enableFallback();
cup.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  enableFallback();
});
$('reset-view').addEventListener('click', () => {
  yaw = 0;
  pitch = .23;
  update(false);
});

for (const button of document.querySelectorAll('.rules-open')) {
  button.addEventListener('click', () => $('rules').showModal());
}
$('enter').addEventListener('click', () => $('entry').showModal());
$('download').addEventListener('click', () => {
  render();
  const link = document.createElement('a');
  link.href = sheet.toDataURL('image/png');
  link.download = 'cup-by-me-artwork.png';
  link.click();
});
$('entry-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('[type=submit]');
  const message = $('entry-message');
  if (submit.disabled) return;
  const values = new FormData(form);
  const design = history[revision];
  if (design.template === null && paperColor(design) === blankPaper && !design.edits.some((edit) => edit.kind !== 'erase')) {
    message.textContent = 'Add artwork or choose a template before submitting.';
    return;
  }
  render();
  submit.disabled = true;
  message.textContent = 'Sending your design…';
  try {
    const response = await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: values.get('name'), email: values.get('email'),
        image: sheet.toDataURL('image/png'),
        consent: values.get('consent') === 'on', rights: values.get('rights') === 'on'
      })
    });
    if (!response.ok) throw new Error('Entry failed');
    const { id } = await response.json();
    form.reset();
    message.textContent = `Entry ${id} received and pending review.`;
  } catch {
    message.textContent = 'Your entry could not be sent. Try again or download your artwork.';
  } finally {
    submit.disabled = false;
  }
});

selectTool('draw');
syncHistory();
document.fonts?.ready.then(update);
