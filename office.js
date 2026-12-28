// Paints the pixel office. You are the lead: a warm spotlight follows you and the rest of the room is dimmer.
const theme = getComputedStyle(document.documentElement);
const shared = (name) => theme.getPropertyValue(`--${name}`).trim(); // colours the page uses too, kept in style.css
const COLOR = {
  ink: shared('ink'), page: shared('page'), paper: shared('paper'), green: shared('done'), blue: shared('ai'), blueSoft: shared('aiSoft'), you: shared('you'), stop: shared('stop'), idle: shared('idle'), lit: shared('lit'),
  floor: '#f6ecdc', plank: '#eee0ca', wall: '#fffaf4', trim: '#dcc6a4', desk: '#d9b98c', deskTop: '#ebd2a9', skin: '#f2c9a0',
  leaf: '#8dbb82', leafDark: '#6b9f68', pot: '#cf9f7e', sky: '#a6dbf3', off: '#e4e0e8', halo: '#cfdcff',
};
const clear = (color, percent) => color + Math.round(percent * 2.55).toString(16).padStart(2, '0'); // the same colour, see-through
const FONT = '"PingFang TC","Noto Sans TC",sans-serif';
const canvas = $('office');
let ctx = canvas.getContext('2d');
const camera = { x: 210, y: 130 };
const box = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
function write(text, x, y, size = 6, color = COLOR.ink, align = 'center') {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
const isLit = (id) => world.lit.includes(id);
const isWalking = (actor) => Boolean(actor.path && actor.path.length);

function drawFloor() {
  box(0, 0, SETTINGS.width, SETTINGS.height, COLOR.floor);
  for (let y = SETTINGS.wall + 6; y < SETTINGS.height; y += 8) box(0, y, SETTINGS.width, 1, COLOR.plank);
  box(0, 0, SETTINGS.width, SETTINGS.wall, COLOR.wall);
  box(0, SETTINGS.wall - 2, SETTINGS.width, 3, COLOR.trim);
  [[10, 82], [328, 82]].forEach(([x, w]) => { // windows
    box(x, 8, w, 34, COLOR.trim); box(x + 2, 10, w - 4, 30, COLOR.sky);
    box(x + 10, 15, 20, 4, COLOR.paper); box(x + 48, 20, 16, 4, COLOR.paper);
    box(x + 2, 34, w - 4, 6, COLOR.leaf); box(x + w / 2 - 1, 10, 2, 30, COLOR.trim);
  });
}
function drawBoard() { // where every project is in its life
  const [left, top, column] = [104, 3, 42];
  const wide = column * PHASES.length + 2;
  box(left - 2, top - 2, wide + 4, 48, isLit('board') ? COLOR.green : COLOR.ink);
  box(left, top, wide, 44, COLOR.paper);
  PHASES.forEach((name, i) => {
    write(name, left + 1 + column * (i + 0.5), top + 5.4, 6.5);
    if (i) box(left + column * i, top + 2, 1, 40, COLOR.off);
  });
  world.projects.forEach(({ name, at, color }, i) => {
    const [x, y] = [left + 3 + column * at, top + 11 + i * 11];
    box(left + 2, y + 4, column * at + 4, 1, color); // the way it has come
    if (isLit('board') && world.moved === i && (calm.matches || Math.floor(time * 3) % 2)) box(x - 1, y - 1, 39, 11, COLOR.green);
    box(x, y, 37, 9, color);
    write(name, x + 18.5, y + 4.9, 6.3);
  });
}
function drawRoom(id) {
  const { name, rect: [x, y, w, h], color } = ROOMS[id];
  box(x, y, w, h, isLit(id) ? COLOR.green : COLOR.trim);
  box(x + 1, y + 1, w - 2, h - 2, color);
  write(name, x + 5, y < SETTINGS.corridor ? y + 8 : y + h - 8, 8, COLOR.ink, 'left');
}
function drawAiCorner() { // which part of the office is the plugin
  box(82, 164, 194, 91, COLOR.blue);
  box(83, 165, 192, 89, COLOR.blueSoft);
  box(83, 241, 192, 13, COLOR.blue);
  write('PM-Agent｜AI 專案管理助理', 179, 247.8, 8, '#fff');
}
const cabinetX = (i) => 297 + i * 28.5;
const ROW_COLOR = { '✓': COLOR.green, '!': COLOR.stop, '▶': COLOR.blue };
function drawCabinets() { // the project database: one cabinet per store, filling up as rows arrive
  Object.keys(STORES).forEach((id, i) => {
    const active = world.flow && world.flow.store === id;
    const rows = rowsNow(id);
    const [x, y] = [cabinetX(i), 168];
    box(x - 1, y - 1, 27, 65, active ? COLOR.blue : COLOR.ink);
    box(x, y, 25, 63, COLOR.paper);
    box(x, y, 25, 9, COLOR.green);
    write(STORES[id].number, x + 12.5, y + 5, 7, '#fff');
    write(STORES[id].short, x + 12.5, y + 14.5, 5.6);
    const gap = Math.min(6, 42 / rows.length); // rows move closer when there are many
    rows.forEach((row, r) => {
      const top = Math.round(y + 20 + r * gap);
      box(x + 3, top, 4, 4, ROW_COLOR[row[0]] || COLOR.idle);
      box(x + 9, top + 1, 13, 2, COLOR.ink);
    });
  });
}
function drawPlants() {
  [[118, 80], [402, 80], [268, 80]].forEach(([x, y]) => {
    box(x - 4, y - 7, 8, 7, COLOR.pot); box(x - 6, y - 14, 12, 7, COLOR.leaf); box(x - 3, y - 18, 6, 5, COLOR.leafDark);
  });
}
function drawDesk(id) {
  const { x, y } = PLACES[CAST[id].home];
  box(x - 24, y - 1, 48, 3, COLOR.deskTop);
  box(x - 24, y + 2, 48, 9, id === 'pm' ? COLOR.you : COLOR.desk);
  const { number, name } = CAST[id];
  write(id === 'pm' ? '你的座位' : number ? `${number} ${name}` : name, x, y + 6.7, number ? 5.6 : 6, id === 'pm' ? '#fff' : COLOR.ink);
}
function drawBody(id, x, y, blink) {
  const { color, robot, hair, long } = CAST[id];
  box(x - 4, y - 10, 8, 7, color);
  box(x - 6, y - 9, 2, 5, color); box(x + 4, y - 9, 2, 5, color);
  if (robot) {
    box(x - 6, y - 20, 12, 10, color); box(x - 5, y - 18, 10, 6, '#f4f8ff');
    box(x - 0.5, y - 23, 1, 3, COLOR.ink); box(x - 1, y - 25, 2, 2, COLOR.lit);
    write('AI', x, y - 6.3, 5, '#fff');
  } else {
    if (long) box(x - 6, y - 20, 12, 13, hair);
    box(x - 4, y - 18, 8, 8, COLOR.skin);
    box(x - 5, y - 21, 10, 4, hair); box(x - 5, y - 18, 1, 4, hair); box(x + 4, y - 18, 1, 4, hair);
  }
  [-3, 2].forEach((dx) => box(x + dx, y - 15, robot ? 2 : 1, blink ? 1 : 2, COLOR.ink));
}
// The same characters as pictures for the chat window.
function portrait(id) {
  const picture = document.createElement('canvas');
  picture.width = 120; picture.height = 120;
  const office = ctx;
  ctx = picture.getContext('2d');
  ctx.setTransform(5, 0, 0, 5, 60, CAST[id].robot ? 131 : 118);
  box(-12, -27, 24, 28, CAST[id].robot ? COLOR.halo : COLOR.lit);
  drawBody(id, 0, 0, false);
  ctx = office;
  return picture.toDataURL();
}
function drawPerson(id) {
  const actor = world.actors[id];
  const { name, home } = CAST[id];
  const walking = isWalking(actor);
  const { x } = actor;
  const y = actor.y - (walking ? Math.floor(time * 8) % 2 : 0);
  const blink = !calm.matches && (time + x) % 3.7 < 0.12;
  if (world.typing === id || (world.flow && world.flow.who === id)) { // this robot is at work
    const grow = calm.matches ? 1 : Math.round(Math.sin(time * 6) + 1);
    box(x - 10 - grow, y - 28 - grow, 20 + grow * 2, 28 + grow, COLOR.blue);
    box(x - 9 - grow, y - 27 - grow, 18 + grow * 2, 27 + grow, COLOR.halo);
  }
  box(x - 5, actor.y, 10, 1, clear(COLOR.ink, 18));
  box(x - 3, y - 4, 2, 4, COLOR.ink); box(x + 1, y - 4, 2, 4, COLOR.ink);
  drawBody(id, x, y, blink);
  if (id !== 'pm' && (actor.place !== home || walking)) write(name, x, actor.y + 5, 5.8);
}
function drawSpotlight() { // the room dims away from you, and a warm light sits behind you
  const { x, y } = world.actors.pm;
  const shade = ctx.createRadialGradient(x, y - 12, 26, x, y - 12, 150);
  shade.addColorStop(0, clear(COLOR.ink, 0));
  shade.addColorStop(1, clear(COLOR.ink, 20));
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SETTINGS.width, SETTINGS.height);
  const glow = ctx.createRadialGradient(x, y - 12, 4, x, y - 12, 36);
  glow.addColorStop(0, '#ffc846');
  glow.addColorStop(0.5, clear(COLOR.lit, 75));
  glow.addColorStop(1, clear(COLOR.lit, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(x - 36, y - 48, 72, 72);
}
function drawYouTag() {
  const { x, y } = world.actors.pm;
  if (world.speech && world.speech.who === 'pm') return;
  const top = y - 41 + (calm.matches ? 0 : Math.round(Math.sin(time * 3)));
  box(x - 9, top, 18, 12, COLOR.you);
  box(x - 2, top + 12, 4, 2, COLOR.you); box(x - 1, top + 14, 2, 1, COLOR.you);
  write('你', x, top + 6.6, 8.5, '#fff');
}
function drawFlow() { // data on its way between a robot and the database
  if (!world.flow) return;
  const { who, dir, store } = world.flow;
  const from = world.actors[who].x + 12;
  const to = cabinetX(Object.keys(STORES).indexOf(store));
  const shift = calm.matches ? 0 : (time * 40) % 10;
  for (let x = from; x < to - 6; x += 10) box(x + (dir === 'write' ? shift : 10 - shift), 192, 6, 4, COLOR.green);
  bubble(`${wording(dir, store).verb}：${STORES[store].name}`, world.actors[who].x + 40, 158, COLOR.green, { x: 0, y: 0, width: SETTINGS.width });
}
function bubble(text, center, y, color, view) {
  ctx.font = `600 8px ${FONT}`;
  const w = Math.ceil(ctx.measureText(text).width) + 12;
  const x = Math.min(view.x + view.width - w - 2, Math.max(view.x + 2, center - w / 2));
  box(x, y, w, 16, color);
  write(text, x + w / 2, y + 8.6, 8, color === COLOR.paper ? COLOR.ink : '#fff');
}
function drawSpeech(view) { // you speak in orange, the AI in blue, colleagues in white
  if (!world.speech) return;
  const { who, text } = world.speech;
  const at = world.actors[who];
  const color = who === 'pm' ? COLOR.you : CAST[who].robot ? COLOR.blue : COLOR.paper;
  const y = Math.max(view.y + 2, at.y - 45);
  const { bubbleLetters: most } = SETTINGS;
  box(at.x - 1, y + 15, 3, 4, color);
  bubble(text.length > most ? `${text.slice(0, most)}…` : text, at.x, y, color, view);
}
function focus() {
  if (world.speech) return world.actors[world.speech.who];
  if (world.flow) return { x: 300, y: 200 };
  if (world.moved !== null && isLit('board')) return { x: 210, y: 30 };
  return world.actors.pm;
}
function draw(dt) {
  const size = window.innerWidth < SETTINGS.narrow ? SETTINGS.closeUp : SETTINGS; // phones: a closer view that follows the action
  const [w, h] = [size.width * SETTINGS.pixels, size.height * SETTINGS.pixels];
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const clamp = (at, half, full) => Math.min(full - half, Math.max(half, at));
  const at = focus();
  const pull = calm.matches ? 1 : Math.min(1, dt * 4);
  camera.x += (at.x - camera.x) * pull;
  camera.y += (at.y - camera.y) * pull;
  const view = { x: clamp(camera.x, size.width / 2, SETTINGS.width) - size.width / 2, y: clamp(camera.y, size.height / 2, SETTINGS.height) - size.height / 2, width: size.width };
  const K = SETTINGS.pixels;
  ctx.setTransform(K, 0, 0, K, Math.round(-view.x * K), Math.round(-view.y * K));

  drawFloor();
  drawBoard();
  Object.keys(ROOMS).forEach(drawRoom);
  drawAiCorner();
  drawCabinets();
  drawPlants();
  const others = Object.keys(CAST).filter((id) => id !== 'pm');
  const table = { y: 112, paint: () => { box(172, 106, 76, 10, COLOR.deskTop); box(172, 116, 76, 4, COLOR.desk); } };
  [table, ...others.flatMap((id) => [{ y: PLACES[CAST[id].home].y + 1, paint: () => drawDesk(id) }, { y: world.actors[id].y, paint: () => drawPerson(id) }])]
    .sort((a, b) => a.y - b.y).forEach((layer) => layer.paint());
  Object.entries(ROOMS).forEach(([id, { rect }]) => { if (!isLit(id)) box(...rect, clear(COLOR.page, 50)); });
  drawSpotlight();
  drawPerson('pm');
  drawDesk('pm');
  if (world.actors.pm.place === 'm1' && !isWalking(world.actors.pm)) table.paint();
  drawYouTag();
  drawFlow();
  drawSpeech(view);
}

let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  time += dt;
  advance(dt * speed); // decisions still wait for the visitor
  refresh();
  draw(dt);
}
Object.keys(CAST).filter((id) => id === 'pm' || CAST[id].robot).forEach((id) => { FACES[id] = portrait(id); });
jump(linked());
requestAnimationFrame(frame);
