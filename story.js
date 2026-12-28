// Everything the visitor reads: the demo project of the portfolio cards, told as the talk between you and PM-Agent.
// Parts carry the numbers and names of the user flow picture on the PM-Agent page (01 to 04).
// Shortened from the plugin's real talk: at most 3 questions a turn, nothing saved to the plan before you confirm,
// daytime updates go to the work record, and the plan is read at start and updated at close.
const PHASES = ['需求', '規劃', '開發', '驗收', '上線'];
const PROJECTS = [{ name: '活動報名', at: 0, color: '#ffd9c7' }, { name: '森日咖啡', at: 2, color: '#d5e4ff' }, { name: '拾味餐飲', at: 1, color: '#d9f0cf' }];

// Rooms on the floor: [x, y, width, height].
const ROOMS = {
  marketing: { name: '行銷部', rect: [8, 60, 120, 80], color: '#fbe6ea' },
  meeting: { name: '會議室', rect: [142, 60, 136, 80], color: '#e9e7f4' },
  engineering: { name: '工程部', rect: [292, 60, 120, 80], color: '#dff0ee' },
  office: { name: '專案辦公室', rect: [8, 160, 270, 98], color: '#f8ecc4' },
  data: { name: '專案資料庫', rect: [292, 160, 120, 98], color: '#dff0d8' },
};
const CAST = {
  pm: { name: '你', home: 'pm', color: '#ef7a45', hair: '#4a3029', long: true },
  amy: { name: '行銷 Amy', home: 'amy', color: '#e58aa0', hair: '#7a4a2a', long: true },
  mia: { name: '行銷', home: 'mia', color: '#c78fb5', hair: '#2b2324' },
  ryan: { name: '工程師 Ryan', home: 'ryan', color: '#4fa39b', hair: '#2b2324' },
  emma: { name: '設計師 Emma', home: 'emma', color: '#6689ab', hair: '#5b3524', long: true },
  r1: { name: 'AI 需求收斂師', number: '01', home: 'r1', color: '#6f9be8', robot: true },
  r2: { name: 'AI 專案規劃師', number: '02', home: 'r2', color: '#e58a62', robot: true },
  r3: { name: 'AI 工作秘書', number: '03', home: 'r3', color: '#d9a92f', robot: true },
};
// The project database, one table per number. A row is "mark cell｜cell"; the mark is its status.
const STATUS = { '✓': '完成', '!': '卡住', '▶': '進行中', '·': '未開始' };
const STORES = {
  docs: { number: '01', name: '需求文件', short: '需求文件', where: '你確認過的規格', columns: ['文件', '內容'], status: { ...STATUS, '✓': '已確認' } },
  plan: { number: '02', name: '雲端計畫表', short: '計畫表', where: '團隊共用', columns: ['任務', '負責人'], status: STATUS, cloud: true },
  day: { number: '03', name: '今日工作紀錄', short: '工作紀錄', where: '白天隨時記', columns: ['今天的事', '詳細進度'], status: STATUS },
  memory: { number: '04', name: '專案記憶', short: '專案記憶', where: '隔天接著用', columns: ['記住什麼', '內容'], status: { '▶': '進度', '✓': '決定', '!': '卡住', '·': '下一步' } },
};
const storeWith = (rows) => ({ rows, fresh: [], last: null, at: '' }); // a store nobody has touched yet
// The update checklist, ticked as the story goes.
const CHECKS = { docs: '需求文件存檔', plan: '建立雲端計畫表', start: '開工：抓取最新進度', day: '工作中：記錄詳細進度', memory: '保存專案記憶', close: '收工：同步雲端計畫表', done: '驗收結果存檔' };

// --- the small acts a stage is made of; any text or list may be a function of your answers ------------
const value = (words, answers) => (typeof words === 'function' ? words(answers) : words);
const act = (change) => ({ act: change });
const wait = (seconds) => ({ wait: seconds });
const go = (who, place) => ({ go: who, place });
const reading = (text, paper) => (a) => 1.1 + (value(text, a).length + (value(paper, a) || { rows: [] }).rows.join('').length) * 0.045;
const speak = (now, who, text, paper) => act((w, a) => {
  Object.assign(w, { now, typing: null, speech: { who, text: value(text, a) } });
  w.log.push({ who, text: value(text, a), paper: value(paper, a) });
});
const you = (text, paper) => [ // typed into the box first, then sent; a file is attached before typing
  act((w, a) => { Object.assign(w, { now: 'give', typing: null, speech: null, draft: { text: value(text, a), shown: 0, file: (value(paper, a) || {}).file } }); }),
  { type: true }, wait(0.3), act((w) => { w.draft = null; }), speak('give', 'pm', text, paper), wait(reading(text, paper))];
const tick = (id) => act((w) => { w.checks.push(id); });
const ai = (who, text, paper) => [act((w) => { Object.assign(w, { now: 'ai', typing: who, speech: null }); }), wait(0.8), speak('ai', who, text, paper), wait(reading(text, paper))];
const pick = (choose, ...options) => [{ choose, options }, wait(0.9)];
const note = (text) => act((w) => { w.speech = null; w.log.push({ note: text }); });
const people = (who, text) => [act((w, a) => { w.speech = { who, text: value(text, a) }; w.log.push({ note: `${CAST[who].name}：「${value(text, a)}」` }); }), wait(reading(text))];
const light = (...ids) => act((w) => { w.lit = ids; });
const phase = (project, at) => act((w) => { w.projects[project].at = at; w.moved = project; });
const clock = (text) => act((w) => { w.clock = text; });
// What moving data is called. verb: over the office. doing, done: on the table shown there. busy, kept: under the store. rest: seconds to look at it.
const MOVES = {
  read: { verb: '⬇ 抓取', doing: (name) => `⬇ 正在抓取「${name}」最新進度`, done: (name) => `⬇ 已抓取「${name}」最新進度`, busy: '⬇ 抓取中…', kept: '⬇ 已抓取最新', rest: 0.9 },
  save: { verb: '⬆ 存入', doing: (name) => `⬆ 正在寫入「${name}」`, done: (name) => `⬆ 已存進「${name}」`, busy: '⬆ 存檔中…', kept: '已存檔', rest: 0.9 },
  sync: { verb: '☁ 同步', doing: (name) => `☁ 正在同步上傳${name}`, done: (name) => `☁ ${name}已同步，團隊看到的都是最新進度`, busy: '☁ 同步中…', kept: '已同步', rest: 2 },
};
const wording = (dir, store) => MOVES[dir === 'read' ? 'read' : STORES[store].cloud ? 'sync' : 'save'];
// read: fetch from a store. save: write to it. rows: what the store holds afterwards.
const move = (dir) => (who, store, rows) => [
  act((w, a) => {
    const next = rows ? value(rows, a) : w.stores[store].rows;
    Object.assign(w, { now: 'ai', typing: null, speech: null, flow: { who, dir, store, next, shown: 0, done: false } });
  }), wait(0.5), { fill: true }, // the rows arrive one by one
  act((w) => {
    const { next } = w.flow;
    w.stores[store] = { rows: next, fresh: next.filter((row) => !w.stores[store].rows.includes(row)), last: dir, at: w.clock };
    w.flow = { ...w.flow, shown: next.length, done: true };
    w.log.push({ note: wording(dir, store).done(STORES[store].name), sync: true });
  }), wait(wording(dir, store).rest), act((w) => { w.flow = null; })];
const read = move('read');
const save = move('write');

// --- facts that depend on your answers ------------------------------------------------------------------
const share = (a) => a.waitlist === 1;
const weeks = (a) => (share(a) ? 6 : 4);
const late = (a) => (a.estimate === 1 ? 0 : 0.6); // three days, in weeks
const planWeeks = (a) => Math.ceil(weeks(a) + late(a));
// The plan, in the order of its rows. start and length are in weeks.
const tasks = (a) => [
  { id: 'rules', name: '確認報名規則', who: '你', start: 0, length: 0.6 },
  { id: 'assets', name: '取得品牌素材', who: '你', start: 0.2, length: 1.4 },
  { id: 'design', name: '設計手機報名畫面', who: 'Emma', start: 0, length: 1 },
  { id: 'form', name: '手機報名表單', who: 'Ryan', start: 1, length: 1 },
  { id: 'seats', name: '名額與重複檢查', who: 'Ryan', start: 2, length: 1 + late(a) },
  { id: 'email', name: 'Email 確認通知', who: 'Ryan', start: 2.4 + late(a), length: 0.6 },
  ...(share(a) ? [{ id: 'waitlist', name: '候補名單', who: 'Ryan', start: 3 + late(a), length: 2 }] : []),
  { id: 'accept', name: '品牌驗收', who: '你', start: weeks(a) - 1 + late(a), length: 1 },
];
// marks: the status of each task by its id; rest: the status of all the others.
const planRows = (marks, rest = '·') => (a) => tasks(a).map(({ id, name, who }) => `${value(marks, a)[id] || rest} ${name}｜${who}`);
const PLAN = {
  fresh: planRows({}),
  morning: planRows({ rules: '▶', design: '✓' }),
  evening: planRows({ rules: '✓', assets: '!', design: '✓', form: '▶' }),
  built: planRows({ accept: '▶' }, '✓'),
  closed: planRows((a) => (a.launch === 1 ? { email: '▶' } : {}), '✓'),
};
const CRITERIA = ['額滿後不能再報名', '同一人重複報名會被擋下', '報名後會收到確認 Email']; // agreed in 01, checked before launch
const DOCS = ['✓ 需求文件｜1.0 版', '✓ User flow｜5 個步驟', `✓ 驗收條件｜${CRITERIA.length} 條`];
// The work record as the day goes on: each entry adds or replaces one line.
const RULES = ['✓ 確認報名規則｜和 Amy 談定：活動前一天截止', '✓ 整理預約規則｜森日咖啡，2 題等店主回覆', '! 取得品牌素材｜活動照片還沒收到，明天再追', '▶ 手機報名表單｜Ryan：已可送出，接著做名額檢查'];
const TODO = ['· 確認報名規則', '· 整理預約規則｜森日咖啡', '· 取得品牌素材'];
const day = (count) => [...RULES.slice(0, count), ...TODO.slice(count)];
const DEADLINE = '✓ 活動前一天截止｜Amy 同意，才來得及準備材料'; // a decision still remembered weeks later
const MEMORY = ['▶ 現在到哪｜規則定案，報名表單已可送出', DEADLINE, '! 品牌素材｜等 Amy 給活動照片', '· 明天先做｜早上先跟 Amy 要照片'];

// The real screens on the portfolio cards: heading of each card, and where it sits in real_cards.webp (left/right, top/bottom).
const CARDS = {
  '01': { name: '智慧需求分析', head: '從模糊需求到可控的規格生成', at: ['left', 'top'] },
  '02': { name: '彈性專案規劃', head: '從需求規格到有依據的專案計畫', at: ['right', 'top'] },
  '03': { name: CAST.r3.name, head: '自主掌握進度，協作管理每日工作', at: ['left', 'bottom'] },
  '04': { name: '共享專案記憶', head: '跨平台、跨對話，工作不失憶', at: ['right', 'bottom'] },
};
// The boxes and numbers of the user flow picture. A part is named after its card unless it says otherwise.
const AREAS = [{ name: 'A. 專案需求與規劃', parts: [0, 1] }, { name: 'B. 日常專案管理', parts: [2] }, { name: '上線前驗收', parts: [3] }];
const PARTS = [
  { number: '01', aim: '把模糊需求變成可執行的規格', bot: 'r1' },
  { number: '02', aim: '拆任務、排時程、分工', bot: 'r2' },
  { number: '03', aim: '開工 → 工作中 → 收工，每天循環', bot: 'r3' },
  { number: '01', name: '照驗收條件核對', aim: `回到 ${CAST.r1.name}`, bot: 'r1' },
].map((part) => ({ name: CARDS[part.number].name, ...part }));
// give / ai / decide: the three boxes under the office. acts: the talk itself.
const STAGES = [
  { part: 0, name: '需求訪談，上傳紀錄', head: '先訪談，再把會議紀錄交給 AI 需求收斂師', text: '你和行銷 Amy 談完，直接上傳檔案，不用先整理。',
    give: '一份會議紀錄', ai: '讀完紀錄，說出它的理解', decide: '它理解得對不對', acts: [
      light('marketing', 'office'), go('amy', 'ask'), ...people('amy', '想做活動報名系統，可以聊聊嗎？'), light('meeting'), go('pm', 'm1'), go('amy', 'm2'),
      ...people('pm', '現在報名遇到什麼問題？'), ...people('amy', '都用私訊登記，常重複、還超收'), ...people('pm', '第一版一定要有什麼？'), ...people('amy', '看得到剩餘名額，會寄確認信'),
      note('📄 訪談結束，你手上有一份會議紀錄'), wait(1), go('amy', 'amy'), go('pm', 'pm'), light('office'),
      ...you('這是需求訪談紀錄，幫我收斂需求', { file: '青序生活_需求訪談紀錄.docx', title: '青序生活_需求訪談紀錄.docx', rows: ['訪談對象：青序生活 行銷 Amy', '私訊報名常重複，額滿了還在收', '名單和通知都靠人工整理', '這次有三場活動，希望一個月內上線'] }),
      ...ai('r1', '我是你的 AI 需求收斂師。紀錄讀完了，我目前理解：要解決重複登記和超收，先服務這三場活動，一個月內上線。對嗎？'),
      ...pick('understand', '對，就是這樣', '對，最怕的是超收'),
    ] },
  { part: 0, name: '找出需求缺口', head: 'AI 找出沒談到的，一次最多問 3 題', text: '每題都附建議。不知道也可以說，它會先記下來。',
    give: '你的想法，或「我要問 Amy」', ai: '找出缺口，提出建議', decide: '範圍和規則', acts: [
      light('office'),
      ...ai('r1', '訪談有 3 件事還沒說清楚：', { title: '想問你的 3 題', rows: ['? 最優先改善哪一項？建議先避免超收，會直接影響活動', '? 額滿後要開放候補嗎？建議第一版先不做', '? 怎樣才算成功？'] }),
      ...pick('first', '先避免超收，照建議', '先減少重複登記'),
      ...pick('waitlist', '候補先不做', '候補也要做'),
      ...pick('goal', '三場活動都不超收', '我不確定，要問 Amy'),
      ...ai('r1', (a) => (a.goal === 1 ? '收到。最後一題先列「待釐清」，我不會替你編答案。' : '收到，三題都清楚了。我來寫需求文件。')),
    ] },
  { part: 0, name: '確認需求與規格', head: '你確認後，需求才算定案', text: '需求文件、使用流程、驗收條件，一次準備好。',
    give: '要修改的地方', ai: '寫文件，檢查有沒有缺漏', decide: '確認，才會定案', acts: [
      light('office', 'data'),
      ...ai('r1', '需求文件好了，也檢查過缺漏。哪裡要改？', (a) => ({ title: '需求文件（PRD）', rows: [`目標：${a.first === 1 ? '先減少重複登記，再避免超收' : '先避免超收，再減少重複登記'}`,
        `第一版：手機報名、剩餘名額、確認 Email${share(a) ? '、候補名單' : ''}`, `這次不做：線上付款、會員${share(a) ? '' : '、候補名單'}`,
        a.goal === 1 ? '? 待釐清：怎樣算成功（問 Amy）' : '成功：三場活動都不超收', '? 報名截止時間未定，排進計畫確認'] })),
      ...pick('draft', '確認，照這份', '加上「每人限報 1 位」，其他確認'),
      ...ai('r1', '接著是使用流程和驗收條件，最後就照這份檢查。', { title: 'User flow 和驗收條件', rows: ['流程：看活動 → 查名額 → 填資料 → 送出 → 收到確認信', ...CRITERIA.map((rule) => `✓ ${rule}`)] }),
      ...pick('accept', '確認，需求定案'),
      ...save('r1', 'docs', DOCS), tick('docs'), light('board'), phase(0, 1), wait(1.2),
    ] },
  { part: 1, name: '拆任務、排時程', head: '需求定案，接著長成計畫', text: 'AI 專案規劃師讀剛存好的需求文件，再問你它不可能知道的事。',
    give: '成員、期限、放假日', ai: '拆任務、排時程、建議分工', decide: '時程和範圍怎麼取捨', acts: [
      light('office', 'data'),
      ...you('依照活動報名系統的需求，展開專案計畫'),
      ...read('r2', 'docs'),
      ...ai('r2', '需求讀完了。還需要你告訴我 3 件事：', { title: '需要你提供', rows: ['? 有哪些成員', '? 什麼時候要上線', '? 哪些天不排工作'] }),
      ...you((a) => `我當專案經理，Ryan 工程、Emma 設計。${weeks(a)} 週內上線，假日不排`),
      ...ai('r2', '計畫草案好了。有一件事我不確定，請問 Ryan。', (a) => ({ title: `計畫草案（${weeks(a)} 週）`, rows: [...tasks(a).map(({ name, who }) => `${name}｜${who}`), '? 不確定：多人同時送出時，名額怎麼算'] })),
      light('engineering'), go('pm', 'engVisit'), ...people('ryan', '同時搶名額，要多 3 天處理'), go('pm', 'pm'), light('office', 'data'),
      ...pick('estimate', '那就延後 3 天', '時程不變，名單匯出放下一版'),
      ...ai('r2', (a) => (a.estimate === 1 ? '好，名單匯出移到下一版，時程不變。' : '好，後面的任務一起順延 3 天。')),
    ] },
  { part: 1, name: '建立雲端計畫表', head: '你確認後，計畫表同步上雲端', text: '從一份訪談紀錄，到團隊都看得到的計畫。',
    give: '一句「確認」', ai: '建立任務、分工和進度表', decide: '要不要建立', acts: [
      light('office', 'data'),
      ...ai('r2', '要建立雲端計畫表，請確認：', (a) => ({ title: '即將建立', rows: [`${tasks(a).length} 項任務，都有負責人和日期`, '專案進度表一起畫好'] })),
      ...pick('save', '確認建立'),
      go('r2', 'sheet'), ...save('r2', 'plan', PLAN.fresh), tick('plan'), go('r2', 'r2'),
      ...ai('r2', '計畫表上線了。明天說「上班」，AI 工作秘書會告訴你今天做什麼。'),
      light('board'), phase(0, 2), wait(1.4),
    ] },
  { part: 2, name: '開工', head: '說「上班」，AI 先抓最新進度', text: 'Emma 昨晚完成了設計，AI 一起帶回來。',
    give: '一句「上班」', ai: '抓最新進度，排出今天重點', decide: '照不照這份開始', acts: [
      clock('09:00'), light('office', 'data'),
      ...you('上班'),
      ...read('r3', 'plan', PLAN.morning), tick('start'),
      ...ai('r3', '最新進度抓好了，Emma 的設計已完成。今天有 3 件事：', { title: '今天的重點', rows: ['活動報名：確認報名規則（今天到期）', '森日咖啡：整理預約規則', '活動報名：取得品牌素材'] }),
      ...pick('today', '好，照這份開始'),
      ...save('r3', 'day', day(0)),
    ] },
  { part: 2, name: '工作中', head: '做到哪，說一句，詳細進度就記好', text: '完成、卡住、誰說了什麼，都不用自己填表。',
    give: '隨口一句進度', ai: '記下狀態、原因和細節', decide: '不用決定，專心工作', acts: [
      clock('10:30'), light('meeting'), go('pm', 'm1'), go('amy', 'm2'), ...people('amy', '活動前一天截止，就這樣定！'), go('amy', 'amy'), go('pm', 'pm'), light('office', 'data'),
      ...you('報名規則跟 Amy 談好了，活動前一天截止'), ...save('r3', 'day', day(1)),
      clock('13:00'), ...you('森日咖啡的預約規則整理好了，有 2 題等店主回覆'), ...save('r3', 'day', day(2)),
      clock('15:00'), ...you('品牌素材卡住了，活動照片還沒收到，明天再追'), ...save('r3', 'day', day(3)),
      clock('16:30'), light('engineering'), go('ryan', 'engVisit'), ...people('ryan', '報名表單可以送出了！'), go('ryan', 'ryan'), light('office', 'data'),
      ...you('Ryan 說報名表單可以送出了，接著做名額檢查'), ...save('r3', 'day', day(4)), tick('day'),
      ...ai('r3', '今天已記下 4 筆：完成 2、進行中 1、卡住 1。原因和細節都在。'),
    ] },
  { part: 2, name: '收工', head: '說「下班」，雲端計畫表同步更新', text: '今天的紀錄整理好，一次更新，不用重填一遍。',
    give: '一句「下班」', ai: '整理今天、更新計畫表、記住進度', decide: '確認，才會更新', acts: [
      clock('18:00'), light('office', 'data'),
      ...you('下班'),
      ...ai('r3', '今天整理好了，要更新到雲端計畫表嗎？', { title: '即將更新', rows: ['✓ 確認報名規則：完成', '! 取得品牌素材：卡住，等活動照片', '▶ 手機報名表單：進行中，已可送出'] }),
      ...pick('close', '確認，同步更新'),
      go('r3', 'sheet'), ...save('r3', 'plan', PLAN.evening), tick('close'), ...save('r3', 'memory', MEMORY), tick('memory'), go('r3', 'r3'),
      ...ai('r3', '✅ 已收工。計畫表是最新的，明天從哪裡開始也記好了。'),
    ] },
  { part: 2, card: '04', name: '隔天接續', head: '隔天接著做，不用重新交代', text: `這就是 04 ${CARDS['04'].name}：隔天、換對話都接得上。`,
    give: '一句「上班」', ai: '從專案記憶接回進度', decide: '今天先做什麼', acts: [
      clock('隔天 09:00'), light('office', 'data'),
      ...you('上班'),
      ...read('r3', 'plan'), ...read('r3', 'memory'),
      ...ai('r3', '接著昨天：活動照片還沒到，會影響報名頁。建議早上先問 Amy。', { title: '我還記得', rows: ['✓ 活動前一天截止，Amy 同意', '▶ 報名表單已可送出，Ryan 接著做名額檢查', '! 品牌素材等活動照片'] }),
      ...pick('tomorrow', '好，先問 Amy'),
    ] },
  { part: 3, name: '照驗收條件核對', head: '拿當初確認的條件，逐條核對', text: '幾週後開發完成。不憑感覺，照 01 定好的清單。',
    give: '實際試用的結果', ai: '逐條核對，記下結果', decide: '能不能上線', acts: [
      clock('幾週後'), act((w, a) => { Object.assign(w.stores, { plan: storeWith(PLAN.built(a)), day: storeWith([]), memory: storeWith(['▶ 現在到哪｜開發完成，準備驗收', DEADLINE]) }); }),
      light('board'), phase(0, 3), wait(1.2), light('office', 'data'),
      ...you('照驗收條件，幫我檢查活動報名系統'),
      ...read('r1', 'docs'),
      ...ai('r1', '前兩條有測試紀錄，通過。第三條請你實際報名一次。', { title: '驗收條件', rows: CRITERIA.map((rule, i) => `${i < 2 ? '✓' : '?'} ${rule}`) }),
      ...you('試過了，沒有收到確認信'),
      ...ai('r1', '第三條沒過，要交給 Ryan 處理。你想怎麼上線？'),
      ...pick('launch', '修好再上線', '先上線，確認信先人工寄'),
      light('engineering'), ...people('ryan', (a) => (a.launch === 1 ? '收到，我接著修' : '修好了，你再試一次')), light('office', 'data'),
      ...you((a) => (a.launch === 1 ? '確認信先人工寄，其他確認通過' : '收到確認信了，全部通過')),
      ...save('r1', 'docs', (a) => [...DOCS, a.launch === 1 ? '✓ 驗收結果｜確認信先人工寄' : `✓ 驗收結果｜${CRITERIA.length} 條全過`]), tick('done'),
      ...ai('r3', (a) => (a.launch === 1 ? '可以上線了，確認信繼續追蹤。要更新雲端計畫表嗎？' : '活動報名系統全部完成了，要更新雲端計畫表嗎？')),
      ...pick('final', '確認，同步更新'),
      ...save('r3', 'plan', PLAN.closed),
      light('board'), phase(0, 4), wait(1.4),
    ] },
];
