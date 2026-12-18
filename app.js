/* 萬隆會所電器室整理：聚會後勾選，產生 LINE 文字與加好字的照片 */

/* ---------- 可以修改的內容 ---------- */

// 事由：full＝LINE 文字用的全名；short＝照片第二行用的簡稱
const PURPOSES = {
  service: { full: '文山二、三大區事奉成全聚會', short: '文二三事奉成全' },
  work: { full: '文山二、三大區在職成全訓練', short: '文二三在職成全' },
  week: { full: '文山二、三大區週間成全', short: '文二三週間成全' },
}; // 其他：填空，照片第二行直接用填的字

// 麥克風（依這個順序寫進文字）
const MICS = ['P1', 'P2', 'WL1', 'WL2', 'WL3', 'WL4', 'WL5', 'WL6'];

// 確認項目（對應 index.html 的 data-id）
const CHECKS = ['u1', 'sound', 'lock'];

// 照片上的字：大小＝字高佔照片寬度的比例；顏色＝[字, 外框]
const STAMP_SIZES = { s: 0.055, m: 0.075, l: 0.1 };
const STAMP_COLORS = {
  white: ['#ffffff', 'rgba(0, 0, 0, 0.82)'],
  red: ['#e02020', '#ffffff'],
  yellow: ['#ffd91a', 'rgba(0, 0, 0, 0.82)'],
  black: ['#111111', '#ffffff'],
};
const STAMP_DEFAULT = { x: 0.5, y: 0.04, size: 'm', color: 'white' }; // x＝字的中心、y＝字的上緣（佔照片的比例）

/* ---------- 設定 ---------- */

const STATE_KEY = 'wanlong-state-v1'; // 項目有增減時換新編號
const NAME_KEY = 'wanlong-names';
const STAMP_KEY = 'wanlong-stamp';
const STATE_MAX_AGE = 2 * 60 * 60 * 1000; // 填到一半切到 LINE 再回來會保留；超過 2 小時就當作新的一次
const PHOTO_MAX = 2048; // 送出的照片長邊上限
const VIEW_MAX = 1080; // 畫面上預覽用
const PHOTO_LIMIT = 5; // 最多幾張照片
const FONT = '"PingFang TC", "Noto Sans TC", "Noto Sans CJK TC", "Microsoft JhengHei", sans-serif';
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

// 電腦版（含 Windows 觸控筆電）：圖片改用下載；iPad 偽裝成 Mac 時仍算平板
const IS_DESKTOP = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  && !(/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const $ = (id) => document.getElementById(id);
const pad2 = (n) => String(n).padStart(2, '0');
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

let showErrors = false; // 第一次按「複製文字」或「傳送到 LINE」後才顯示紅字
// 照片：每張 { full, view, blob, x, y }。full＝送出用、view＝預覽用的畫布（都還沒加字）；blob＝存在手機裡的檔案；x、y＝這張的字的位置
let photos = [];
let cur = 0; // 目前在調整的那一張
const curPhoto = () => photos[cur] || null;
let savedPos = []; // 重新整理前每張的字的位置
let savedCur = 0;
let stamp = loadStamp(); // 字的大小、顏色（全部照片共用）；x、y＝新照片預設的位置
let lastLayout = null; // 最近一次畫字的位置（預覽畫布座標）
let imagePromise = null;

/* ---------- 取值 ---------- */

function radio(name) {
  const el = document.querySelector(`input[name="${name}"]:checked`);
  return el ? el.value : '';
}

function setRadio(name, value) {
  document.querySelectorAll(`input[name="${name}"]`).forEach((el) => { el.checked = el.value === value; });
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function dateParts() {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('date').value);
  return m ? { y: m[1], m: m[2], d: m[3] } : null;
}

function purposeFull() {
  const v = radio('purpose');
  if (v === 'other') return $('purposeOther').value.trim();
  return PURPOSES[v] ? PURPOSES[v].full : '';
}

function purposeShort() {
  const v = radio('purpose');
  if (v === 'other') return $('purposeOther').value.trim();
  return PURPOSES[v] ? PURPOSES[v].short : '';
}

function selectedMics() {
  const on = new Set([...document.querySelectorAll('input[name="mic"]:checked')].map((el) => el.value));
  return MICS.filter((m) => on.has(m));
}

function checkEl(id) {
  return document.querySelector(`input[data-id="${id}"]`);
}

function showDateLabel() {
  const p = dateParts();
  if (!p) { $('dateLabel').textContent = ''; return; }
  const wd = new Date(Number(p.y), Number(p.m) - 1, Number(p.d)).getDay();
  $('dateLabel').textContent = `${p.y}/${p.m}/${p.d}(週${WEEKDAYS[wd]})`;
}

/* ---------- LINE 文字 ---------- */

function buildText() {
  const p = dateParts();
  const lines = [
    `[${p ? p.y + p.m + p.d : ''}_${$('names').value.trim()}]`,
    purposeFull(),
    '1. 已恢復 U1 模組',
    `2. 使用${selectedMics().join('、')}使用狀況正常`,
    '3. 最後檢查以上第二點的麥克風全部都正常有聲音',
    '4. 防潮箱已上鎖',
    radio('projector') === 'used'
      ? '5. 有使用主會場投影機（已關機）'
      : '5. 未使用主會場投影機（投影機確認為關閉）',
  ];
  const note = $('note').value.trim();
  if (note) lines.push(`備註：${note}`);
  return lines.join('\n');
}

/* ---------- 尚未完成的項目 ---------- */

function findMissing() {
  const list = [];
  if (!dateParts()) list.push({ el: $('date'), msg: '請選擇日期' });
  const purpose = radio('purpose');
  if (!purpose) list.push({ el: document.querySelector('#purposeField .seg'), msg: '請選擇事由' });
  else if (purpose === 'other' && !$('purposeOther').value.trim()) list.push({ el: $('purposeOther'), msg: '請填寫事由' });
  if (!$('names').value.trim()) list.push({ el: $('names'), msg: '請輸入服事者姓名' });
  if (!selectedMics().length) list.push({ el: $('micCard'), msg: '請選擇使用的麥克風', inside: true });
  CHECKS.forEach((id) => {
    const input = checkEl(id);
    if (!input.checked) list.push({ el: input.closest('.check'), msg: '尚未確認', inside: true });
  });
  if (!radio('projector')) list.push({ el: document.querySelector('#projectorField .seg'), msg: '請選擇投影機有沒有使用' });
  return list;
}

function markErrors(list) {
  document.querySelectorAll('.err-msg').forEach((el) => el.remove());
  document.querySelectorAll('.missing').forEach((el) => el.classList.remove('missing'));
  if (!showErrors) return;
  list.forEach((m) => {
    m.el.classList.add('missing');
    const div = document.createElement('div');
    div.className = 'err-msg';
    div.textContent = m.msg;
    if (m.inside) { m.el.appendChild(div); return; }
    // 欄位下方有灰字說明時，紅字放在說明後面
    const next = m.el.nextElementSibling;
    (next && next.classList.contains('eg') ? next : m.el).insertAdjacentElement('afterend', div);
  });
}

const TOTAL_ITEMS = 4 + CHECKS.length; // 事由、姓名、麥克風、投影機＋確認項目

function update() {
  const missing = findMissing();
  const ready = missing.length === 0;

  const done = CHECKS.filter((id) => checkEl(id).checked).length + (radio('projector') ? 1 : 0);
  const count = $('checkCount');
  count.textContent = `${done}/${CHECKS.length + 1}`;
  count.classList.toggle('bad', showErrors && done < CHECKS.length + 1);

  const prog = $('progress');
  if (ready) prog.textContent = photos.length ? `全部完成，可以傳送（照片 ${photos.length} 張）` : '文字已完成，還沒有照片';
  else prog.textContent = `已完成 ${Math.max(0, TOTAL_ITEMS - missing.length)}/${TOTAL_ITEMS} 項`;
  prog.classList.toggle('ready', ready && photos.length > 0);

  $('previewCard').hidden = !ready;
  if (ready) $('preview').textContent = buildText();
  markErrors(missing);
  saveState();
}

function showMissing() {
  const list = findMissing();
  if (!list.length) return false;
  showErrors = true;
  update();
  toast(`還有 ${list.length} 處尚未完成，已用紅字標示`);
  const first = list[0].el;
  const top = first.getBoundingClientRect().top + window.scrollY - 90;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  return true;
}

/* ---------- 儲存（填到一半切到 LINE 再回來，不會不見；姓名與字的樣式會一直記住） ---------- */

function saveState() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify({
      ts: Date.now(),
      date: $('date').value,
      purpose: radio('purpose'),
      purposeOther: $('purposeOther').value,
      mics: selectedMics(),
      checks: CHECKS.filter((id) => checkEl(id).checked),
      projector: radio('projector'),
      note: $('note').value,
      pos: photos.map((p) => [p.x, p.y]),
      cur,
    }));
  } catch (e) { /* 無痕模式等情況不能存，照常使用 */ }
}

function loadState() {
  $('date').value = todayStr();
  try { $('names').value = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* ignore */ }
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); } catch (e) { s = null; }
  if (!s || !s.ts || Date.now() - s.ts > STATE_MAX_AGE) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s.date || '')) $('date').value = s.date;
  setRadio('purpose', s.purpose || '');
  $('purposeOther').value = s.purposeOther || '';
  const mics = new Set(s.mics || []);
  document.querySelectorAll('input[name="mic"]').forEach((el) => { el.checked = mics.has(el.value); });
  const checks = new Set(s.checks || []);
  CHECKS.forEach((id) => { checkEl(id).checked = checks.has(id); });
  setRadio('projector', s.projector || '');
  $('note').value = s.note || '';
  savedPos = Array.isArray(s.pos) ? s.pos : [];
  savedCur = Number.isInteger(s.cur) ? s.cur : 0;
  return true;
}

function loadStamp() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STAMP_KEY) || 'null'); } catch (e) { s = null; }
  const out = { ...STAMP_DEFAULT };
  if (s) {
    if (Number.isFinite(s.x)) out.x = clamp(s.x, 0, 1);
    if (Number.isFinite(s.y)) out.y = clamp(s.y, 0, 1);
    if (STAMP_SIZES[s.size]) out.size = s.size;
    if (STAMP_COLORS[s.color]) out.color = s.color;
  }
  return out;
}

function saveStamp() {
  try { localStorage.setItem(STAMP_KEY, JSON.stringify(stamp)); } catch (e) { /* ignore */ }
}

/* 照片存在手機的資料庫裡（和勾選內容一樣保留 2 小時） */
function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('wanlong_av', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbRun(mode, fn) {
  try {
    const db = await idbOpen();
    const out = await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    return out;
  } catch (e) {
    return undefined;
  }
}

const idbSet = (key, value) => idbRun('readwrite', (st) => st.put(value, key));
const idbGet = (key) => idbRun('readonly', (st) => st.get(key));
const idbDel = (key) => idbRun('readwrite', (st) => st.delete(key));

/* ---------- 照片與照片上的字 ---------- */

const toBlob = (canvas, type, q) => new Promise((resolve) => canvas.toBlob(resolve, type, q));

function decodeImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}

// 等比例縮到長邊不超過 max，畫成畫布
function fitCanvas(src, max) {
  const sw = src.naturalWidth || src.width;
  const sh = src.naturalHeight || src.height;
  const k = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k));
  c.height = Math.max(1, Math.round(sh * k));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

// 加一張照片。pos＝[x, y] 指定字的位置（重新整理後放回原位用）；reuse＝blob 已經是縮好的檔案，不用再壓一次
async function addPhoto(blob, pos, reuse) {
  const img = await decodeImage(blob);
  if (!(img.naturalWidth > 0 && img.naturalHeight > 0)) throw new Error('empty');
  const full = fitCanvas(img, PHOTO_MAX);
  const saved = reuse ? blob : (await toBlob(full, 'image/jpeg', 0.92)) || blob;
  const ok = Array.isArray(pos) && Number.isFinite(pos[0]) && Number.isFinite(pos[1]);
  photos.push({
    full,
    view: fitCanvas(full, VIEW_MAX),
    blob: saved,
    x: ok ? clamp(pos[0], 0, 1) : stamp.x,
    y: ok ? clamp(pos[1], 0, 1) : stamp.y,
  });
}

function persistPhotos() {
  if (photos.length) idbSet('photos', { ts: Date.now(), blobs: photos.map((p) => p.blob) });
  else idbDel('photos');
}

// 縮圖列：點一下切換要調整的那一張
function renderThumbs() {
  const box = $('thumbs');
  box.textContent = '';
  box.hidden = photos.length < 2;
  $('photoCount').textContent = photos.length ? `已加入 ${photos.length} 張（最多 ${PHOTO_LIMIT} 張）` : `最多 ${PHOTO_LIMIT} 張`;
  $('photoPos').textContent = photos.length > 1 ? `第 ${cur + 1} 張／共 ${photos.length} 張` : '';
  $('photoDelete').textContent = photos.length > 1 ? `刪除第 ${cur + 1} 張照片` : '刪除這張照片';
  if (photos.length < 2) return;
  photos.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = i === cur ? 'thumb on' : 'thumb';
    btn.dataset.thumb = String(i);
    btn.setAttribute('aria-label', `第 ${i + 1} 張照片`);
    btn.setAttribute('aria-pressed', i === cur ? 'true' : 'false');
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const side = Math.min(p.view.width, p.view.height); // 取中間的正方形
    c.getContext('2d').drawImage(p.view, (p.view.width - side) / 2, (p.view.height - side) / 2, side, side, 0, 0, 128, 128);
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(i + 1);
    btn.append(c, num);
    box.appendChild(btn);
  });
}

// 顯示第 i 張（沒有照片時收起預覽）
function showPhoto(i) {
  cur = clamp(i, 0, photos.length - 1);
  const p = curPhoto();
  $('stampBlock').hidden = !p;
  renderThumbs();
  if (!p) { lastLayout = null; return; }
  const canvas = $('stageCanvas');
  canvas.width = p.view.width;
  canvas.height = p.view.height;
  drawStage();
}

// 照片有增減：重畫、存起來，之前先畫好的送出圖片作廢
function photosChanged() {
  imagePromise = null;
  $('photoCard').classList.remove('missing');
  showPhoto(cur);
  update();
  persistPhotos();
}

function removePhoto(i) {
  const [gone] = photos.splice(i, 1);
  if (gone) { gone.full.width = 0; gone.view.width = 0; } // 釋放記憶體
  if (cur > i || cur >= photos.length) cur = Math.max(0, cur - 1);
  photosChanged();
}

function clearPhotos() {
  photos.forEach((p) => { p.full.width = 0; p.view.width = 0; });
  photos = [];
  cur = 0;
  imagePromise = null;
  showPhoto(0);
  idbDel('photos');
}

// 照片上的兩行字：日期、事由簡稱（還沒選事由時只有日期）
function stampLines() {
  const p = dateParts();
  const lines = [];
  if (p) lines.push(`${p.y}/${p.m}/${p.d}`);
  const short = purposeShort();
  if (short) lines.push(short);
  return lines;
}

const fontOf = (size) => `700 ${size}px ${FONT}`;

// 算出字的大小與位置（pos＝這張照片的 x、y）；字太長時自動縮小到不超出照片，位置超出邊界時拉回照片內
function stampLayout(ctx, W, H, pos) {
  const lines = stampLines();
  if (!lines.length) return null;
  let fs = W * STAMP_SIZES[stamp.size];
  const widest = () => Math.max(...lines.map((t) => ctx.measureText(t).width));
  ctx.font = fontOf(fs);
  let bw = widest();
  const maxW = W * 0.92;
  if (bw > maxW) {
    fs *= maxW / bw;
    ctx.font = fontOf(fs);
    bw = widest();
  }
  let lh = fs * 1.3;
  if (lh * lines.length > H * 0.9) {
    const k = (H * 0.9) / (lh * lines.length);
    fs *= k;
    lh *= k;
    ctx.font = fontOf(fs);
    bw = widest();
  }
  const bh = lh * lines.length;
  const pad = fs * 0.22;
  const cx = clamp(pos.x * W, bw / 2 + pad, W - bw / 2 - pad);
  const top = clamp(pos.y * H, pad, H - bh - pad);
  return { lines, fs, lh, bw, bh, pad, cx, top, W, H };
}

function drawStamp(ctx, W, H, pos) {
  const L = stampLayout(ctx, W, H, pos);
  if (!L) return null;
  const [fill, stroke] = STAMP_COLORS[stamp.color];
  ctx.save();
  ctx.font = fontOf(L.fs);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = L.fs * 0.2;
  ctx.strokeStyle = stroke;
  ctx.fillStyle = fill;
  L.lines.forEach((t, i) => {
    const y = L.top + L.lh * (i + 0.5);
    ctx.strokeText(t, L.cx, y);
    ctx.fillText(t, L.cx, y);
  });
  ctx.restore();
  return L;
}

// 重畫預覽，並把拖曳框對到字的位置
function drawStage() {
  const p = curPhoto();
  if (!p) return;
  const canvas = $('stageCanvas');
  const ctx = canvas.getContext('2d');
  ctx.drawImage(p.view, 0, 0);
  const L = drawStamp(ctx, canvas.width, canvas.height, p);
  lastLayout = L;
  const h = $('handle');
  h.hidden = !L;
  if (!L) return;
  h.style.left = `${((L.cx - L.bw / 2 - L.pad) / L.W) * 100}%`;
  h.style.top = `${((L.top - L.pad) / L.H) * 100}%`;
  h.style.width = `${((L.bw + L.pad * 2) / L.W) * 100}%`;
  h.style.height = `${((L.bh + L.pad * 2) / L.H) * 100}%`;
}

// 字或樣式改了：重畫，之前先畫好的送出圖片作廢
function stampChanged() {
  imagePromise = null;
  drawStage();
}

// 把實際畫出來的位置記下來（被拉回邊界內的位置）；之後新加的照片也先放在這個位置
function settleStamp() {
  const p = curPhoto();
  if (p && lastLayout) {
    p.x = lastLayout.cx / lastLayout.W;
    p.y = lastLayout.top / lastLayout.H;
    stamp.x = p.x;
    stamp.y = p.y;
  }
  saveStamp();
  saveState();
}

/* 拖曳照片上的字 */
let drag = null;

$('handle').addEventListener('pointerdown', (e) => {
  if (!lastLayout) return;
  e.preventDefault();
  const rect = $('stageCanvas').getBoundingClientRect();
  drag = {
    id: e.pointerId,
    px: e.clientX,
    py: e.clientY,
    x: lastLayout.cx / lastLayout.W,
    y: lastLayout.top / lastLayout.H,
    w: rect.width || 1,
    h: rect.height || 1,
  };
  try { $('handle').setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  $('handle').classList.add('dragging');
});

$('handle').addEventListener('pointermove', (e) => {
  const p = curPhoto();
  if (!drag || e.pointerId !== drag.id || !p) return;
  p.x = clamp(drag.x + (e.clientX - drag.px) / drag.w, 0, 1);
  p.y = clamp(drag.y + (e.clientY - drag.py) / drag.h, 0, 1);
  stampChanged();
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  drag = null;
  $('handle').classList.remove('dragging');
  settleStamp();
}
$('handle').addEventListener('pointerup', endDrag);
$('handle').addEventListener('pointercancel', endDrag);

// 鍵盤（電腦版）：方向鍵微調位置
$('handle').tabIndex = 0;
$('handle').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  const p = curPhoto();
  if (!step || !lastLayout || !p) return;
  e.preventDefault();
  p.x = clamp(lastLayout.cx / lastLayout.W + step[0] * 0.02, 0, 1);
  p.y = clamp(lastLayout.top / lastLayout.H + step[1] * 0.02, 0, 1);
  stampChanged();
  settleStamp();
});

$('stampReset').addEventListener('click', () => {
  const p = curPhoto();
  if (!p) return;
  p.x = STAMP_DEFAULT.x;
  p.y = STAMP_DEFAULT.y;
  stampChanged();
  settleStamp();
});

/* 加照片：拍照一次一張；選照片可以一次多選 */
async function onPickPhoto(e) {
  const files = [...(e.target.files || [])];
  e.target.value = ''; // 同一張照片可以再選一次
  if (!files.length) return;
  const room = PHOTO_LIMIT - photos.length;
  if (room <= 0) {
    toast(`最多 ${PHOTO_LIMIT} 張，請先刪除不要的照片`);
    return;
  }
  const first = photos.length;
  let failed = 0;
  for (const file of files.slice(0, room)) {
    try { await addPhoto(file); } catch (err) { failed += 1; }
  }
  if (photos.length > first) {
    cur = first; // 跳到新加的第一張，方便調整字的位置
    photosChanged();
  }
  if (failed) toast(failed === files.length ? '無法讀取照片，請改選另一張' : `有 ${failed} 張照片無法讀取`);
  else if (files.length > room) toast(`最多 ${PHOTO_LIMIT} 張，只加入前 ${room} 張`, 3200);
}

['shoot', 'pick'].forEach((id) => {
  $(id).addEventListener('change', onPickPhoto);
  // 已經滿了就不開相機、相簿
  $(id).addEventListener('click', (e) => {
    if (photos.length < PHOTO_LIMIT) return;
    e.preventDefault();
    toast(`最多 ${PHOTO_LIMIT} 張，請先刪除不要的照片`);
  });
});

$('thumbs').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-thumb]');
  if (!btn) return;
  showPhoto(Number(btn.dataset.thumb));
  saveState();
});

$('photoDelete').addEventListener('click', () => {
  if (!curPhoto()) return;
  const n = cur + 1;
  const many = photos.length > 1;
  removePhoto(cur);
  toast(many ? `已刪除第 ${n} 張照片` : '已刪除照片');
});

/* 產生加好字的照片檔（每張照片一個檔案）；失敗回傳 null */
async function makeImageFiles() {
  if (!photos.length) return null;
  try {
    const d = dateParts();
    const base = `wanlong-${d ? d.y + d.m + d.d : 'photo'}`;
    const list = photos.slice();
    const c = document.createElement('canvas');
    const files = [];
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      c.width = p.full.width;
      c.height = p.full.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(p.full, 0, 0);
      drawStamp(ctx, c.width, c.height, p);
      const blob = await toBlob(c, 'image/jpeg', 0.9);
      if (!blob) return null;
      files.push(new File([blob], list.length > 1 ? `${base}-${i + 1}.jpg` : `${base}.jpg`, { type: 'image/jpeg' }));
    }
    c.width = 0;
    return files;
  } catch (e) {
    return null;
  }
}

/* ---------- 提示訊息、複製 ---------- */

let toastTimer = null;
function toast(msg, ms = 2400) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  }
}

/* ---------- 畫面上的操作 ---------- */

function syncOtherInput() {
  $('purposeOther').hidden = radio('purpose') !== 'other';
}

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.type === 'file') return;
  if (t.name === 'stampSize' || t.name === 'stampColor') {
    stamp.size = radio('stampSize') || stamp.size;
    stamp.color = radio('stampColor') || stamp.color;
    stampChanged();
    settleStamp();
    return;
  }
  if (t.name === 'purpose') {
    syncOtherInput();
    if (t.value === 'other') $('purposeOther').focus();
  }
  if (t.id === 'date') showDateLabel();
  if (t.id === 'date' || t.name === 'purpose') stampChanged();
  update();
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t.matches('input[type="text"]')) return;
  if (t.id === 'names') {
    try { localStorage.setItem(NAME_KEY, t.value.trim()); } catch (err) { /* ignore */ }
  }
  if (t.id === 'purposeOther') stampChanged();
  update();
});

/* ---------- 傳送到 LINE：文字與圖片、只傳文字、只傳圖片 ---------- */

function openSheet() {
  $('sheet').hidden = false;
  if (photos.length && !imagePromise) imagePromise = makeImageFiles(); // 先畫好，按傳送時可以馬上分享
}

function closeSheet() {
  $('sheet').hidden = true;
}

$('lineBtn').addEventListener('click', () => {
  if (showMissing()) return;
  openSheet();
});

$('sendText').addEventListener('click', () => {
  saveState();
  const url = 'https://line.me/R/share?text=' + encodeURIComponent(buildText());
  if (IS_DESKTOP) window.open(url, '_blank', 'noopener');
  else window.location.href = url;
});

function downloadFiles(files) {
  files.forEach((file, i) => setTimeout(() => {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }, i * 400));
  const n = files.length > 1 ? ` ${files.length} 張` : '';
  toast(IS_DESKTOP ? `已下載${n}圖片，請從「下載」資料夾拖進 LINE` : `已下載${n}圖片，請從相簿傳到 LINE`, 3200);
}

// 要傳圖片但還沒有照片：提示並捲到照片區
function needPhoto() {
  if (photos.length) return false;
  closeSheet();
  toast('請先拍照或選照片');
  $('photoCard').classList.add('missing');
  $('photoCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
  return true;
}

// 一次把全部照片交給 LINE；text 有值時連文字一起交（LINE 會不會帶入文字由 LINE 決定）
async function shareImages(text) {
  const files = await (imagePromise || (imagePromise = makeImageFiles()));
  if (!files) {
    imagePromise = null;
    toast('無法產生圖片，請直接從相簿傳照片');
    return;
  }
  const canShare = !IS_DESKTOP && navigator.share && navigator.canShare && navigator.canShare({ files });
  if (!canShare) {
    downloadFiles(files);
    return;
  }
  const data = { files };
  if (text && navigator.canShare({ files, text })) data.text = text;
  try {
    await navigator.share(data);
    if (text) toast('文字已複製。LINE 如果沒有帶入文字，請在聊天室長按貼上', 6000);
  } catch (e) {
    if (e && e.name !== 'AbortError') downloadFiles(files);
  }
}

$('sendBoth').addEventListener('click', () => {
  if (needPhoto()) return;
  const text = buildText();
  copyText(text); // 先複製好：LINE 只收到照片時，可以直接貼上文字
  shareImages(text);
});

$('sendImage').addEventListener('click', () => {
  if (needPhoto()) return;
  shareImages('');
});

document.querySelectorAll('#sheet [data-close]').forEach((el) => el.addEventListener('click', closeSheet));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('sheet').hidden) closeSheet();
});

$('copyBtn').addEventListener('click', async () => {
  if (showMissing()) return;
  const ok = await copyText(buildText());
  toast(ok ? '已複製，可以貼到 LINE' : '無法自動複製，請長按下方傳送內容複製');
});

function resetForm() {
  showErrors = false;
  $('date').value = todayStr();
  setRadio('purpose', '');
  $('purposeOther').value = '';
  document.querySelectorAll('input[name="mic"]').forEach((el) => { el.checked = false; });
  CHECKS.forEach((id) => { checkEl(id).checked = false; });
  setRadio('projector', '');
  $('note').value = '';
  clearPhotos();
  syncOtherInput();
  showDateLabel();
  update();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

let resetArmed = false;
$('resetBtn').addEventListener('click', () => {
  if (!resetArmed) {
    resetArmed = true;
    toast('再按一次「重新填寫」會清除內容與照片（姓名會保留）', 3000);
    setTimeout(() => { resetArmed = false; }, 3000);
    return;
  }
  resetArmed = false;
  resetForm();
  toast('已清除，可以重新填寫');
});

/* ---------- 啟動 ---------- */

// 電腦版沒有手機的分享：只留「傳送文字」「下載圖片」
if (IS_DESKTOP) {
  $('sendBoth').hidden = true;
  $('sendText').textContent = '傳送文字';
  $('sendText').className = 'primary';
  $('sendImage').textContent = '下載圖片';
}

const restored = loadState();
setRadio('stampSize', stamp.size);
setRadio('stampColor', stamp.color);
syncOtherInput();
showDateLabel();
showPhoto(0);
update();

// 2 小時內回來：把剛才的照片也放回來（字的位置照舊）；否則清掉舊照片
(async () => {
  idbDel('photo'); // v1.0.0 留下的單張照片，不再使用
  const saved = await idbGet('photos');
  if (!saved) return;
  if (!restored || !Array.isArray(saved.blobs)) {
    idbDel('photos');
    return;
  }
  if (photos.length) return; // 等待時使用者已經加了新照片，就不放回舊的
  const pos = savedPos;
  for (let i = 0; i < saved.blobs.length && photos.length < PHOTO_LIMIT; i += 1) {
    try { await addPhoto(saved.blobs[i], pos[i], true); } catch (e) { /* 這張讀不回來就略過 */ }
  }
  if (!photos.length) {
    idbDel('photos');
    return;
  }
  imagePromise = null;
  showPhoto(savedCur);
  update();
})();

window.addEventListener('resize', () => { if (curPhoto()) drawStage(); });

/* ---------- 有新版本時提示更新 ---------- */

function showUpdateBar() {
  $('updateBar').hidden = false;
}

$('updateBar').addEventListener('click', () => {
  saveState(); // 已填的內容先存起來，重新整理後還在
  window.location.reload();
});

let swReg = null;

/* 點頁尾版號：清掉手機裡存的舊檔案，重新載入最新版（萬一卡住時用） */
async function forceUpdate() {
  saveState();
  toast('正在載入最新版…');
  try {
    if (swReg) await swReg.update();
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('wanlong-')).map((k) => caches.delete(k)));
  } catch (e) { /* ignore */ }
  window.location.reload();
}
document.querySelector('.foot').addEventListener('click', forceUpdate);

if ('serviceWorker' in navigator) {
  // 第一次安裝不提示；之前已有舊版在運作，換成新版時才提示
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showUpdateBar();
  });
  window.addEventListener('load', () => {
    // updateViaCache: 'none'：檢查新版時不用手機暫存的 service-worker.js（iPhone 主畫面 App 才會更新）
    navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).then((reg) => {
      swReg = reg;
      reg.update().catch(() => {});
      // iPhone 主畫面 App 從背景切回來時不會重新載入，所以切回來時主動檢查有沒有新版
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  });
}
