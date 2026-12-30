import { $, $$, el, api, attempt, toast } from './core.js';

const box = $('.case'), dialog = $('dialog'), search = $('#search');
const CLOTH = { تاريخ: ['#7A2E22', '#8C3B2A', '#692419'], أدب: ['#1E4B6B', '#2A5C80', '#183E59'], شعر: ['#6A2C5B', '#7D3A6D', '#59214C'], علوم: ['#5C6B2A', '#6F7F35', '#4B5820'], رحلات: ['#B4762A', '#A3661D', '#C08536'], فلسفة: ['#3A3A44', '#4A4A57', '#2E2E37'] };
let books = [], subject = '', perShelf = 0, timer;
const cloth = b => ({ '--c': CLOTH[b.subject][b.id % 3], '--t': b.subject === 'رحلات' ? '#1F1206' : '#F0D9A0' });

function shelves() {
  const next = innerWidth < 720 ? 6 : innerWidth < 1100 ? 9 : 12;
  if (next === perShelf || !books.length) return;
  perShelf = next;
  const rows = [];
  for (let i = 0; i < books.length; i += perShelf) rows.push(el('div', { class: 'shelf' }, books.slice(i, i + perShelf).map((b, k) =>
    el('button', { class: 'spine', 'data-id': b.id, 'aria-label': `${b.title}، ${b.author}`, onclick: () => open(b.id), style: { ...cloth(b), '--i': i + k, '--h': 72 + ((b.id * 37) % 27) + '%', '--w': 2.4 + ((b.id * 13) % 20) / 10 + 'rem' } }, el('span', {}, b.title)))));
  box.replaceChildren(...rows);
  mark(new Set(books.map(b => b.id)));
}
function mark(found) {
  $$('.spine').forEach(s => {
    const b = books.find(x => x.id === +s.dataset.id);
    s.classList.toggle('away', !found.has(b.id));
    s.classList.toggle('out', b.free < 1);
  });
}
async function find() {
  const q = new FormData(search).get('q').trim();
  const { books: found } = await api(`/books?q=${encodeURIComponent(q)}&subject=${encodeURIComponent(subject)}`);
  mark(new Set(found.map(b => b.id)));
  $('.count').textContent = !found.length ? 'لا يوجد كتاب بهذه الكلمات. جرّب اسم المؤلف وحده.' : q || subject ? `وجدنا ${found.length} في الرفوف${q ? `، الأقرب: ${found[0].title}` : ''}` : `${books.length} كتاباً في الرفوف. الكتب الباهتة خارج المكتبة الآن.`;
}
function open(id) {
  const b = books.find(x => x.id === id), free = b.free > 0;
  dialog.replaceChildren(el('div', { class: 'open' },
    el('div', { class: 'cover', style: cloth(b) }, el('h2', {}, b.title), el('p', {}, b.author)),
    el('div', { class: 'leaf' }, el('dl', {}, [['الموضوع', b.subject], ['القرن', `${b.century} الميلادي`], ['الرف', b.shelf], ['المتوفر', `${Math.max(0, b.free)} من ${b.copies}`]].flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      el('button', { class: 'btn', onclick: () => attempt(async () => {
        const r = await api('/loans', { book: id });
        dialog.close();
        toast(r.status === 'ready' ? 'الكتاب محجوز لك ثلاثة أيام' : 'أضفناك إلى قائمة الانتظار');
        await load(); $('.mine').scrollIntoView({ block: 'center' });
      }) }, free ? 'احجز الكتاب' : 'انضم إلى قائمة الانتظار'),
      el('button', { class: 'plain', onclick: () => dialog.close() }, 'أعده إلى الرف'))));
  dialog.showModal();
}
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

async function load() {
  const [all, mine] = await Promise.all([api('/books'), api('/loans')]);
  books = all.books;
  if (!$('.subjects').children.length) $('.subjects').append(...['', ...all.subjects].map(s => el('button', { type: 'button', 'aria-pressed': String(s === ''), onclick: e => {
    subject = s;
    $$('.subjects button').forEach(x => x.setAttribute('aria-pressed', String(x === e.target)));
    attempt(find);
  } }, s || 'كل الرفوف')));
  shelves();
  await find();
  const act = (l, step, label) => el('button', { onclick: () => attempt(async () => { await api(`/loans/${l.code}/${step}`, {}); toast('تم: ' + label); await load(); }) }, label);
  $('.loans').replaceChildren(...(mine.loans.length ? mine.loans.map(l => el('article', { class: 'slip', style: { '--c': cloth(books.find(b => b.id === l.book_id))['--c'] } },
    el('h3', {}, l.title), el('p', {}, l.label, l.status === 'waiting' ? `، أمامك ${l.ahead}` : l.due ? `، ${l.status === 'ready' ? 'استلمه قبل' : 'أعده قبل'} ${l.due}` : ''), el('p', {}, 'الرمز ', el('bdi', { dir: 'ltr' }, l.code)),
    ['waiting', 'ready'].includes(l.status) && act(l, 'cancel', 'ألغِ الحجز'), l.status === 'out' && !l.renewed && act(l, 'renew', 'مدّد أسبوعين'))) : [el('p', {}, 'لم تحجز شيئاً بعد. اضغط على أي كتاب في الرف.')]));
}
search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => attempt(find), 220); });
search.addEventListener('submit', e => { e.preventDefault(); attempt(find); });
addEventListener('resize', shelves);
attempt(load);
