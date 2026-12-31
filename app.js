const status = document.getElementById('status');
const text = document.body.dataset;

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = value;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

document.addEventListener('click', async e => {
  const button = e.target.closest('.row .copy, .block .copy');
  if (!button) return;
  const code = button.parentElement.querySelector('code');
  const ok = await copyText(code.textContent);
  if (!ok) getSelection().selectAllChildren(code);
  document.querySelectorAll('.copy.done').forEach(b => { b.classList.remove('done'); b.textContent = text.copy; });
  button.textContent = ok ? text.done : text.fail;
  button.classList.add('done');
  status.textContent = button.textContent;
});

// 繁简都能搜：两边都换成同一种字再比，不影响显示和复制的内容。
const pairs = [...document.body.dataset.variants];
const variants = {};
for (let i = 0; i < pairs.length; i += 2) variants[pairs[i]] = pairs[i + 1];
const plain = s => s.toLowerCase().replace(/[\u4e00-\u9fff]/g, c => variants[c] || c).replace(/裂痕/g, '裂隙');

const filter = document.getElementById('filter');
const query = () => plain(filter.value.trim()).split(/\s+/).filter(Boolean);
if (filter) filter.value = new URLSearchParams(location.search).get('q') || filter.value;
if (document.getElementById('hits')) homePage();
if (document.querySelector('.card')) regexPage();

// 切换繁简：记住选择，搜索词和滚动位置都带过去。
const KEY = 'scroll';
document.querySelectorAll('.lang a').forEach(a => a.addEventListener('click', () => {
  try {
    localStorage.lang = a.dataset.lang;
    sessionStorage[KEY] = scrollY;
  } catch {}
  a.search = filter?.value ? '?q=' + encodeURIComponent(filter.value) : '';
  a.hash = location.hash;
}));
try {
  if (sessionStorage[KEY]) scrollTo(0, +sessionStorage[KEY]);
  sessionStorage.removeItem(KEY);
} catch {}


// ---------- 首页：全站搜索 ----------
function homePage() {
  const $ = id => document.getElementById(id);
  const el = (tag, value) => Object.assign(document.createElement(tag), { textContent: value });
  let sections = [];

  function snippet(section, word) {
    const p = el('p', '');
    const at = plain(section.t).indexOf(word);
    if (at < 0) { p.textContent = section.t.slice(0, 90); return p; }
    const from = Math.max(0, at - 30);
    const end = at + word.length;
    p.append((from ? '…' : '') + section.t.slice(from, at), el('mark', section.t.slice(at, end)), section.t.slice(end, end + 60) + '…');
    return p;
  }

  function search() {
    const words = query();
    const every = value => words.every(w => value.includes(w));
    const hits = !words.length ? [] : sections
      .map(s => ({ s, head: plain(s.p + ' ' + s.h), all: plain(s.p + ' ' + s.h + ' ' + s.t) }))
      .filter(x => every(x.all))
      .sort((a, b) => every(b.head) - every(a.head))
      .slice(0, 30);
    $('hits').querySelector('ul').replaceChildren(...hits.map(({ s }) => {
      const li = document.createElement('li');
      const a = el('a', s.h === s.p ? s.p : `${s.p} › ${s.h}`);
      a.href = s.u;
      li.append(a, snippet(s, words.find(w => plain(s.t).includes(w)) || words[0]));
      return li;
    }));
    $('hits').hidden = !hits.length;
    $('browse').hidden = words.length > 0;
    $('empty').hidden = !words.length || hits.length > 0 || !sections.length;
  }
  filter.addEventListener('input', search);
  search();
  fetch('search.json').then(r => r.json()).then(data => { sections = data; search(); });
}

// ---------- 正则页 ----------
function regexPage() {
function search() {
  const words = query();
  let shown = 0;
  document.querySelectorAll('.card').forEach(card => {
    const text = plain(card.dataset.alias + card.textContent);
    card.hidden = !words.every(w => text.includes(w));
    if (!card.hidden) shown++;
  });
  document.getElementById('empty').hidden = shown > 0;
}
filter.addEventListener('input', search);

// 目录：先清掉搜索，免得要跳的卡片被藏起来。
document.querySelectorAll('.side a').forEach(a => a.addEventListener('click', () => {
  if (filter.value) { filter.value = ''; search(); }
}));

// 正则平时只占一行，点一下展开全文。
const toggle = pre => { if (pre && !String(getSelection())) pre.classList.toggle('open'); };
document.addEventListener('click', e => toggle(e.target.closest('.row pre')));
document.addEventListener('keydown', e => { if (e.key === 'Enter') toggle(e.target.closest('.row pre')); });

// 自己加的正则：只存在这个浏览器里，繁中和简中各存一份。
const STORE = 'mine-' + document.documentElement.lang;
let mine = {};
try { mine = JSON.parse(localStorage[STORE] || '{}'); } catch {}

function save(next) {
  try { localStorage[STORE] = JSON.stringify(next); } catch { return false; }
  mine = next;
  return true;
}
const clone = id => document.getElementById(id).content.firstElementChild.cloneNode(true);

function drawMine(card) {
  const key = card.dataset.alias;
  const name = card.querySelector('h2').textContent;
  card.querySelector('.mine').replaceChildren(...(mine[key] || []).map((item, i) => {
    const row = clone('row');
    const label = item.n || clone('form').elements.n.placeholder;
    row.querySelector('h3').textContent = label;
    row.querySelector('code').textContent = item.r;
    for (const b of row.querySelectorAll('button')) b.setAttribute('aria-label', `${b.textContent}：${name} ${label}`);
    row.querySelector('.edit').onclick = () => openForm(card, i);
    // 点一下变成「确定？」，再点才删；移开或过几秒就还原
    const del = row.querySelector('.del'), word = del.textContent, aria = del.getAttribute('aria-label');
    const reset = () => { del.textContent = word; del.setAttribute('aria-label', aria); del.classList.remove('sure'); };
    del.onblur = reset;
    del.onclick = () => {
      if (del.classList.contains('sure')) {
        if (save({ ...mine, [key]: mine[key].filter((_, k) => k !== i) })) { drawMine(card); search(); card.querySelector('.add').focus(); } else reset();
        return;
      }
      del.textContent = del.dataset.sure;
      del.setAttribute('aria-label', del.dataset.sure + aria);
      del.classList.add('sure');
      setTimeout(reset, 4000);
    };
    return row;
  }));
}

function openForm(card, index) {
  drawAll();
  const key = card.dataset.alias;
  const list = mine[key] || [];
  const form = clone('form');
  const add = card.querySelector('.add');
  const { n, r } = form.elements;
  if (index >= 0) { n.value = list[index].n; r.value = list[index].r; }
  form.querySelector('.remove').hidden = !(index >= 0);
  const done = items => {
    if (!save({ ...mine, [key]: items })) { form.querySelector('.error').hidden = false; return; }
    close();
  };
  const close = () => { drawAll(); search(); add.focus(); };
  form.onsubmit = e => {
    e.preventDefault();
    const item = { n: n.value.trim(), r: r.value.trim() };
    if (!item.r) { r.value = ''; r.reportValidity(); return; }
    done(index >= 0 ? list.map((x, i) => i === index ? item : x) : [...list, item]);
  };
  form.querySelector('.cancel').onclick = close;
  form.querySelector('.remove').onclick = () => done(list.filter((_, i) => i !== index));
  form.onkeydown = e => { if (e.key === 'Escape') close(); };
  const slot = card.querySelector('.mine');
  if (index >= 0) slot.children[index].replaceWith(form); else slot.append(form);
  add.hidden = true;
  n.focus();
}

function drawAll() {
  document.querySelectorAll('.card').forEach(card => {
    drawMine(card);
    card.querySelector('.add').hidden = false;
  });
}
document.querySelectorAll('.add').forEach(b => { b.onclick = () => openForm(b.closest('.card'), -1); });
drawAll();
search();
}
