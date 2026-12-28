// Plays the story: keeps the state of the world, moves it along in time, and fills in the page.
const SETTINGS = {
  width: 420, height: 264, wall: 54, corridor: 150, pixels: 5, walkSpeed: 135, narrow: 700,
  closeUp: { width: 250, height: 170 }, hold: 1.6, speeds: [1, 2, 4], bubbleLetters: 17,
  answerWait: 2.4, typeRate: 22, rowTime: 0.32, // seconds before auto answers; letters a second; seconds a row
};
// lane: where someone steps out to the corridor without walking through a desk.
const PLACES = {
  amy: { x: 40, y: 104, lane: 72 }, mia: { x: 102, y: 104, lane: 72 }, ryan: { x: 324, y: 104, lane: 354 }, emma: { x: 384, y: 104, lane: 354 },
  engVisit: { x: 340, y: 130 }, m1: { x: 190, y: 98, lane: 156 }, m2: { x: 230, y: 98, lane: 264 },
  pm: { x: 46, y: 204 }, r1: { x: 109, y: 204 }, r2: { x: 164, y: 204 }, r3: { x: 220, y: 204 }, ask: { x: 70, y: 236, lane: 77 },
  sheet: { x: 334, y: 246, lane: 285 },
};
const FACES = {}; // pictures of you and the robots, painted by office.js
const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let world, step = 0, answers = {}, queue = [], held = 0, playing = true, asking = null, time = 0, speed = 1, auto = true, thinking = 0;

const newWorld = () => ({
  actors: Object.fromEntries(Object.entries(CAST).map(([id, c]) => [id, { ...PLACES[c.home], place: c.home, path: null }])),
  projects: PROJECTS.map((p) => ({ ...p })), moved: null, lit: [], speech: null,
  stores: Object.fromEntries(Object.keys(STORES).map((id) => [id, storeWith([])])),
  flow: null, log: [], checks: [], now: 'give', typing: null, draft: null, clock: '',
});
function rowsNow(id) { // what a store shows, also while its rows are still arriving
  const { rows } = world.stores[id];
  const { flow } = world;
  return flow && flow.store === id ? flow.next.map((row, i) => (i < Math.floor(flow.shown) ? row : rows[i])).filter(Boolean) : rows;
}

// --- moving through the story ----------------------------------------------------------------------------
const isLast = () => step + 1 >= STAGES.length;
const partEnds = () => isLast() || STAGES[step + 1].part !== STAGES[step].part;
const isOver = () => !queue.length && isLast();
function loadStage() {
  queue = STAGES[step].acts.map((item) => ({ ...item }));
  Object.assign(world, { now: 'give', typing: null, flow: null, draft: null, speech: null });
  if (!step || STAGES[step].part !== STAGES[step - 1].part) world.log = []; // each part is its own talk
  held = 0;
  asking = null;
}
function settle(item) { // the end result of one act
  if (item.act) item.act(world, answers);
  if (item.go) Object.assign(world.actors[item.go], { x: PLACES[item.place].x, y: PLACES[item.place].y, place: item.place, path: null });
  if (item.choose) {
    const text = item.options[answers[item.choose]];
    world.log.push({ who: 'pm', text, decided: true });
    Object.assign(world, { now: 'decide', speech: { who: 'pm', text } });
  }
}
function finishStage() { // false when a decision is still open
  while (queue.length) {
    if (queue[0].choose && answers[queue[0].choose] === undefined) { ask(queue[0]); return false; }
    settle(queue.shift());
  }
  return true;
}
function jump(to) { // skipped decisions take the first option; later ones are asked again
  STAGES.forEach(({ acts }, i) => acts.filter((item) => item.choose).forEach(({ choose }) => {
    if (i >= to) delete answers[choose];
    else if (answers[choose] === undefined) answers[choose] = 0;
  }));
  world = newWorld();
  for (step = 0; step < to; step += 1) { loadStage(); finishStage(); }
  loadStage();
  show();
}
function nextStage() {
  if (isLast()) { playing = false; show(); return; }
  step += 1;
  loadStage();
  show();
}
function skip() { // first to the end of this stage or its next question, then on to the next stage
  if (!queue.length) { playing = true; nextStage(); return; }
  finishStage();
  show();
}
function ask(item) {
  if (asking) return;
  asking = item;
  thinking = 0;
  Object.assign(world, { now: 'decide', typing: null });
  $('choices').replaceChildren(make('b', '換你回答：'), ...item.options.map((label, i) => button(label, () => {
    playing = true;
    answer(i);
    $('next').focus({ preventScroll: true });
  })));
  show();
}
function answer(i) {
  answers[asking.choose] = i;
  asking = null;
  show();
}
function route(from, to) {
  if (from === to) return [];
  const [a, b] = [PLACES[from], PLACES[to]];
  const [out, back] = [a.lane || a.x, b.lane || b.x];
  return [{ x: out, y: a.y }, { x: out, y: SETTINGS.corridor }, { x: back, y: SETTINGS.corridor }, { x: back, y: b.y }, { x: b.x, y: b.y }];
}
function walk(actor, place, dt) { // true on arrival
  if (!actor.path) actor.path = route(actor.place, place);
  let reach = SETTINGS.walkSpeed * dt;
  while (reach > 0 && actor.path.length) {
    const [target] = actor.path;
    const distance = Math.hypot(target.x - actor.x, target.y - actor.y);
    if (distance <= reach) {
      Object.assign(actor, target);
      actor.path.shift();
      reach -= distance;
    } else {
      actor.x += (target.x - actor.x) / distance * reach;
      actor.y += (target.y - actor.y) / distance * reach;
      reach = 0;
    }
  }
  return !actor.path.length;
}
function advance(dt) {
  const item = queue[0];
  if (item && item.choose && answers[item.choose] === undefined) {
    ask(item);
    if (!auto || !playing) return;
    thinking += dt; // on auto the first answer is taken, unless the visitor is quicker
    if (thinking > SETTINGS.answerWait) answer(0);
    return;
  }
  if (!playing) return;
  if (!item) {
    held += dt;
    if (auto ? isLast() : partEnds()) { playing = false; show(); } else if (held > SETTINGS.hold) nextStage();
    return;
  }
  if (item.wait) {
    item.left = (item.left === undefined ? value(item.wait, answers) : item.left) - dt;
    if (item.left <= 0) queue.shift();
    return;
  }
  if (item.type || item.fill) { // your words appear letter by letter, table rows one by one
    const target = item.type ? world.draft : world.flow;
    const full = item.type ? target.text.length : target.next.length;
    target.shown = Math.min(full, target.shown + (item.type ? dt * SETTINGS.typeRate : dt / SETTINGS.rowTime));
    if (target.shown >= full) queue.shift();
    return;
  }
  if (item.go) { // people who set off one after another walk together
    const end = queue.findIndex((next) => !next.go);
    const group = queue.slice(0, end < 0 ? queue.length : end);
    world.speech = null;
    if (!calm.matches && !group.map((g) => walk(world.actors[g.go], g.place, dt)).every(Boolean)) return;
    group.forEach(settle);
    queue.splice(0, group.length);
    return;
  }
  settle(queue.shift());
}

// --- page --------------------------------------------------------------------------------------------------
const make = (tag, text, className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
function button(label, action) {
  const node = make('button', label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
const MARKS = { '✓': 'done', '!': 'stop', '?': 'ask', '▶': 'doing', '·': 'todo' };
function rowList(rows, fresh = []) {
  const list = make('ul', '', 'rows');
  list.append(...rows.map((row) => {
    const marked = row[0] in MARKS;
    const item = make('li', marked ? row.slice(1).trim() : row, `${marked ? 'marked' : ''} ${fresh.includes(row) ? 'fresh' : ''}`);
    if (marked) item.append(make('i', row[0], MARKS[row[0]]));
    return item;
  }));
  return list;
}
function message({ who, text, paper, decided, note, sync }) {
  if (note) return make('p', note, sync ? 'note sync' : 'note');
  const mine = who === 'pm';
  const line = make('div', '', mine ? 'line me' : 'line ai');
  const bubble = make('div', '', decided ? 'bubble decided' : 'bubble');
  bubble.append(make('b', mine ? (decided ? '你決定' : '你') : CAST[who].name), make('p', text));
  if (paper) {
    const card = make('div', '', paper.file ? 'paper file' : 'paper');
    card.append(make('h3', paper.title), rowList(paper.rows));
    bubble.append(card);
  }
  line.append(face(who), bubble);
  return line;
}
const face = (who) => Object.assign(make('img', '', 'face'), { src: FACES[who], alt: who === 'pm' ? '你' : 'AI' });
function typingLine(who) {
  const line = make('div', '', 'line ai');
  const dots = make('div', '', 'bubble dots');
  dots.append(make('b', CAST[who].name), make('p', '正在整理…'));
  line.append(face(who), dots);
  return line;
}
const cells = (row) => row.slice(1).trim().split('｜');
const pill = (id, mark) => make('span', STORES[id].status[mark], `pill ${MARKS[mark]}`);
function tableOf(id, rows, fresh) { // one database table
  const { columns } = STORES[id];
  const table = make('table', '');
  const top = make('tr', '');
  top.append(...[...columns, '狀態'].map((name) => make('th', name)));
  table.append(top, ...rows.map((row) => {
    const line = make('tr', '', fresh.includes(row) ? 'fresh' : '');
    const [first, second] = cells(row);
    const state = make('td', '');
    state.append(pill(id, row[0]));
    line.append(make('td', first), make('td', second || '—'), state);
    return line;
  }));
  return table;
}
function progressTable(rows, fresh) { // the plan drawn over the weeks; its rows keep the order of the tasks
  const plan = tasks(answers);
  const columns = planWeeks(answers);
  const table = make('div', '', 'gantt');
  const top = make('div', '', 'week top');
  const head = make('div', '', 'track');
  head.append(...Array.from({ length: columns }, (_, i) => make('span', `第 ${i + 1} 週`)));
  top.append(make('b', '任務'), make('b', '負責人'), head, make('b', '狀態'));
  table.append(top, ...rows.map((row, i) => {
    const { name, who, start, length } = plan[i];
    const line = make('div', '', `week ${fresh.includes(row) ? 'fresh' : ''}`);
    const track = make('div', '', 'track');
    track.append(Object.assign(make('i', '', MARKS[row[0]]), { style: `left:${start / columns * 100}%;width:${length / columns * 100}%` }));
    line.append(make('span', name), make('span', who), track, pill('plan', row[0]));
    return line;
  }));
  return table;
}
const stateOf = (id) => {
  const { flow, stores } = world;
  if (flow && flow.store === id && !flow.done) return wording(flow.dir, id).busy;
  const { last, at } = stores[id];
  return last ? `${wording(last, id).kept}${at ? `　${at}` : ''}` : '';
};
const badge = (number) => make('span', number, 'badge');
function showData() {
  const { flow, stores, checks } = world;
  $('stores').replaceChildren(...Object.entries(STORES).map(([id, { number, name, where }]) => {
    const rows = rowsNow(id);
    const card = make('section', '', `store ${id} ${flow && flow.store === id ? 'moving' : ''}`);
    const title = make('h3', '');
    title.append(badge(number), make('span', name), make('small', where));
    card.append(title, rows.length ? tableOf(id, rows, stores[id].fresh) : make('p', '還沒有資料', 'empty'), make('p', `${rows.length} 筆　${stateOf(id)}`, 'state'));
    return card;
  }));
  $('checks').replaceChildren(...Object.entries(CHECKS).map(([id, name]) => make('li', name, checks.includes(id) ? 'on' : '')));
  const plan = rowsNow('plan');
  const done = plan.filter((row) => row[0] === '✓').length;
  $('percent').textContent = plan.length ? `完成 ${done}／${plan.length} 項` : '';
  $('progress').replaceChildren(plan.length ? progressTable(plan, stores.plan.fresh) : make('p', '計畫寫入後，每項任務的進度會出現在這裡。', 'empty'));
  $('memory').setAttribute('data-on', String(Boolean(flow) && flow.store === 'memory' || cardNow() === STORES.memory.number));
  $('sheet').hidden = !flow; // the table being filled, shown over the office
  if (!flow) return;
  const { store, dir, next, shown } = flow;
  const count = Math.floor(shown);
  const percent = Math.round(count / next.length * 100);
  const { doing, done: finished } = wording(dir, store);
  $('sheetHead').textContent = flow.done ? finished(STORES[store].name) : `${doing(STORES[store].name)}　${percent}%`;
  $('sheetBar').style = `width:${percent}%`;
  const landed = next.slice(0, count).filter((row) => flow.done ? stores[store].fresh.includes(row) : !stores[store].rows.includes(row));
  $('sheetBody').replaceChildren(STORES[store].cloud ? progressTable(rowsNow(store), landed) : tableOf(store, rowsNow(store), landed));
}
const seen = {};
const changed = (part, facts) => { const key = JSON.stringify(facts); const isNew = seen[part] !== key; seen[part] = key; return isNew; };
function refresh() { // the parts that change while a stage plays
  const { log, typing, now, flow, stores, checks, draft, clock: hour } = world;
  $('draft').textContent = draft ? draft.text.slice(0, Math.floor(draft.shown)) : asking ? '從上面選一個回答' : '輸入訊息…';
  $('draft').className = draft ? 'live' : '';
  $('attached').hidden = !(draft && draft.file);
  $('attached').textContent = draft && draft.file ? `📄 ${draft.file}` : '';
  if (changed('chat', [step, log.length, log[log.length - 1], typing, Boolean(asking)])) {
    $('chat').replaceChildren(...log.map(message), ...(typing ? [typingLine(typing)] : []));
    $('chat').scrollTop = $('chat').scrollHeight;
  }
  if (changed('turn', [now, hour])) {
    $('clock').textContent = hour;
    ['give', 'ai', 'decide'].forEach((id) => $(`${id}Box`).setAttribute('data-on', String(now === id)));
  }
  if (changed('data', [flow && [flow.store, flow.dir, Math.floor(flow.shown), flow.done], stores, checks, answers])) showData();
}
const stageButtons = STAGES.map(({ name }, i) => button(`${i + 1}. ${name}`, () => { playing = true; jump(i); }));
// The steps, laid out like the user flow picture: boxes A and B with their numbered functions.
const partBoxes = PARTS.map(({ number, name, aim }, part) => {
  const group = make('div', '', 'part');
  const list = make('div', '', 'stages');
  list.append(...stageButtons.filter((_, i) => STAGES[i].part === part));
  const title = make('h3', '');
  title.append(badge(number), make('span', name), make('small', aim));
  group.append(title, list);
  return group;
});
$('parts').replaceChildren(...AREAS.map(({ name, parts }) => {
  const area = make('div', '', 'area');
  const inside = make('div', '', 'inside');
  inside.append(...parts.map((part) => partBoxes[part]));
  area.append(make('h2', name), inside);
  return area;
}));
// A link such as index.html#03 opens that number, so the user flow picture can point at its own scene.
const numberOf = ({ card, part }) => card || PARTS[part].number;
const cardNow = () => numberOf(STAGES[step]);
const linked = () => Math.max(0, STAGES.findIndex((stage) => `#${numberOf(stage)}` === window.location.hash));
window.addEventListener('hashchange', () => { closeCard(); playing = true; jump(linked()); });
$('memoryName').textContent = CARDS[STORES.memory.number].name;
// The real screens: opening them pauses the story, closing them picks it up again.
let resume = false;
function openCard(number) {
  const { name, head, at } = CARDS[number];
  if ($('cards').hidden) resume = playing;
  playing = false;
  $('cardHead').replaceChildren(badge(number), make('span', `${name}｜${head}`));
  $('cardPicture').className = at.join(' ');
  $('cardPicture').setAttribute('aria-label', `${name}的真實畫面`);
  cardTabs.forEach((node, i) => node.setAttribute('aria-pressed', String(Object.keys(CARDS)[i] === number)));
  $('cards').hidden = false;
  $('main').inert = true; // the keyboard stays inside the opened card
  $('cardClose').focus();
  show();
}
function closeCard() {
  if ($('cards').hidden) return;
  $('cards').hidden = true;
  $('main').inert = false;
  playing = resume;
  $('real').focus();
  show();
}
const cardTabs = Object.entries(CARDS).map(([number, { name }]) => button(`${number} ${name}`, () => openCard(number)));
$('cardTabs').replaceChildren(...cardTabs);
$('real').addEventListener('click', () => openCard(cardNow()));
$('cardClose').addEventListener('click', closeCard);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeCard(); });
function show() {
  const { head, text, give, ai: does, decide, part } = STAGES[step];
  $('head').textContent = head;
  $('text').textContent = text;
  $('give').textContent = give;
  $('ai').textContent = does;
  $('decide').textContent = decide;
  const { bot } = PARTS[part];
  const number = cardNow();
  $('where').replaceChildren(badge(number), make('span', CARDS[number].name));
  $('real').textContent = `看 ${number} 的真實畫面`;
  $('botFace').replaceChildren(face(bot));
  $('botName').textContent = CAST[bot].name;
  partBoxes.forEach((node, i) => node.setAttribute('data-on', String(i === part)));
  stageButtons.forEach((node, i) => node.setAttribute('aria-pressed', String(i === step)));
  if (!asking) $('choices').replaceChildren();
  $('back').disabled = step === 0;
  $('next').disabled = Boolean(asking) || isOver();
  const paused = isOver() ? '從頭再看' : !queue.length && partEnds() ? `接著看：${PARTS[part + 1].name}` : '繼續';
  $('play').textContent = playing ? '暫停' : paused;
  $('play').className = !playing && !queue.length ? 'main' : '';
  $('result').hidden = !isOver();
  refresh();
}
$('back').addEventListener('click', () => { playing = true; jump(Math.max(0, step - 1)); }); // decisions gone back over are asked again
$('next').addEventListener('click', skip);
$('play').addEventListener('click', () => {
  if (!playing && isOver()) { playing = true; answers = {}; jump(0); return; }
  if (!playing && !queue.length && partEnds()) { playing = true; nextStage(); return; }
  playing = !playing;
  show();
});
$('auto').addEventListener('click', () => {
  auto = !auto;
  thinking = 0;
  $('auto').textContent = auto ? '自動播放：開' : '自動播放：關（我來回答）';
  $('auto').setAttribute('aria-pressed', String(auto));
});
$('speed').addEventListener('click', () => {
  speed = SETTINGS.speeds[(SETTINGS.speeds.indexOf(speed) + 1) % SETTINGS.speeds.length];
  $('speed').textContent = speed === 1 ? '⏩ 快轉' : `⏩ ${speed} 倍速`;
  $('speed').setAttribute('aria-pressed', String(speed > 1));
});
