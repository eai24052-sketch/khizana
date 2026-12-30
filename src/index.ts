import { z } from 'zod';
import { IN_SCOPE, audit, body, createApp, fail, insertRows, limit, newCode, scope, type Board, type Ctx } from './core.ts';
import { LOAN_DAYS, addDays, normalize, score } from './domain.ts';

type Book = { id: number; title: string; author: string; subject: string; century: number; copies: number; shelf: string; free: number };
type Status = 'waiting' | 'ready' | 'out' | 'returned' | 'cancelled';
const STATUS: Record<Status, string> = { waiting: 'في قائمة الانتظار', ready: 'جاهز للاستلام', out: 'معك الآن', returned: 'أُعيد', cancelled: 'أُلغي' };
const today = () => new Date().toISOString().slice(0, 10);

const BOOKS: [string, string, string, number, number][] = [
  ['المقدمة', 'ابن خلدون', 'تاريخ', 14, 3], ['تاريخ الرسل والملوك', 'الطبري', 'تاريخ', 10, 2], ['مروج الذهب', 'المسعودي', 'تاريخ', 10, 1], ['الكامل في التاريخ', 'ابن الأثير', 'تاريخ', 13, 2], ['فتوح البلدان', 'البلاذري', 'تاريخ', 9, 1], ['وفيات الأعيان', 'ابن خلكان', 'تاريخ', 13, 1],
  ['البيان والتبيين', 'الجاحظ', 'أدب', 9, 2], ['البخلاء', 'الجاحظ', 'أدب', 9, 3], ['كليلة ودمنة', 'ابن المقفع', 'أدب', 8, 4], ['الأغاني', 'أبو الفرج الأصفهاني', 'أدب', 10, 1], ['مقامات الحريري', 'الحريري', 'أدب', 12, 2], ['رسالة الغفران', 'أبو العلاء المعري', 'أدب', 11, 2], ['العقد الفريد', 'ابن عبد ربه', 'أدب', 10, 1], ['طوق الحمامة', 'ابن حزم', 'أدب', 11, 2], ['الإمتاع والمؤانسة', 'أبو حيان التوحيدي', 'أدب', 10, 1],
  ['ديوان المتنبي', 'المتنبي', 'شعر', 10, 3], ['ديوان أبي نواس', 'أبو نواس', 'شعر', 9, 1], ['ديوان أبي تمام', 'أبو تمام', 'شعر', 9, 1], ['اللزوميات', 'أبو العلاء المعري', 'شعر', 11, 1],
  ['الحيوان', 'الجاحظ', 'علوم', 9, 2], ['القانون في الطب', 'ابن سينا', 'علوم', 11, 2], ['المناظر', 'ابن الهيثم', 'علوم', 11, 1], ['الجبر والمقابلة', 'الخوارزمي', 'علوم', 9, 2], ['الحاوي في الطب', 'الرازي', 'علوم', 10, 1], ['الجامع في الحيل', 'الجزري', 'علوم', 13, 1], ['عجائب المخلوقات', 'القزويني', 'علوم', 13, 1],
  ['معجم البلدان', 'ياقوت الحموي', 'رحلات', 13, 2], ['رحلة ابن بطوطة', 'ابن بطوطة', 'رحلات', 14, 3], ['رحلة ابن جبير', 'ابن جبير', 'رحلات', 12, 1], ['رسالة ابن فضلان', 'ابن فضلان', 'رحلات', 10, 1], ['أحسن التقاسيم', 'المقدسي', 'رحلات', 10, 1],
  ['حي بن يقظان', 'ابن طفيل', 'فلسفة', 12, 2], ['تهافت التهافت', 'ابن رشد', 'فلسفة', 12, 1], ['تهافت الفلاسفة', 'الغزالي', 'فلسفة', 11, 1], ['آراء أهل المدينة الفاضلة', 'الفارابي', 'فلسفة', 10, 2], ['تهذيب الأخلاق', 'مسكويه', 'فلسفة', 11, 1]];

const app = createApp({
  tables: ['loans', 'books'],
  seed: ({ DB }) => {
    const now = Date.now(), counters: Record<string, number> = {};
    return [
      insertRows(DB, 'books', ['id', 'title', 'author', 'subject', 'century', 'copies', 'shelf', 'keys'], BOOKS.map(([title, author, subject, century, copies], i) => {
        counters[subject] = (counters[subject] ?? 0) + 1;
        return [i + 1, title, author, subject, century, copies, `${subject} ${counters[subject]}`, normalize(`${title} ${author} ${subject}`)];
      })),
      insertRows(DB, 'loans', ['code', 'owner', 'book_id', 'status', 'due', 'created_at'], [
        [newCode(), '', 3, 'out', addDays(today(), 6), now - 8e8], [newCode(), '', 10, 'out', addDays(today(), -2), now - 1.4e9], [newCode(), '', 22, 'out', addDays(today(), 3), now - 9e8],
        [newCode(), '', 22, 'waiting', null, now - 3e8], [newCode(), '', 9, 'ready', addDays(today(), 2), now - 1e8], [newCode(), '', 28, 'out', addDays(today(), 10), now - 4e8]])];
  },
});

const FREE = `copies - (SELECT COUNT(*) FROM loans WHERE book_id = books.id AND status IN ('ready', 'out'))`;

app.get('/books', async c => {
  const query = (c.req.query('q') ?? '').slice(0, 60), subject = (c.req.query('subject') ?? '').slice(0, 20);
  const { results } = await c.env.DB.prepare(`SELECT id, title, author, subject, century, copies, shelf, ${FREE} AS free FROM books WHERE (?1 = '' OR subject = ?1) LIMIT 500`).bind(subject).all<Book>();
  const books = results.map(b => ({ ...b, rank: score(query, b.title, b.author, b.subject) })).filter(b => b.rank > 0);
  if (query) books.sort((a, b) => b.rank - a.rank);
  return c.json({ books, subjects: [...new Set(BOOKS.map(b => b[2]))] });
});

app.get('/loans', async c => {
  const { results } = await c.env.DB.prepare(`SELECT code, title, status, due, renewed, book_id,
      (SELECT COUNT(*) FROM loans w WHERE w.book_id = loans.book_id AND w.status = 'waiting' AND w.id < loans.id) AS ahead
    FROM loans JOIN books ON books.id = book_id WHERE owner = ? ORDER BY loans.id DESC LIMIT 50`).bind(c.get('owner'))
    .all<{ code: string; title: string; status: Status; due: string | null; renewed: number; ahead: number }>();
  return c.json({ loans: results.map(l => ({ ...l, label: STATUS[l.status] })) });
});

app.post('/loans', async c => {
  await limit(c, 'loans', 20, 600);
  const { book } = await body(c, z.object({ book: z.number().int() }));
  const active = await c.env.DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(book_id = ?2), 0) AS same FROM loans WHERE owner = ?1 AND status IN ('waiting', 'ready', 'out')`).bind(c.get('owner'), book).first<{ n: number; same: number }>();
  if (active!.same) fail(409, 'هذا الكتاب في قائمتك بالفعل');
  if (active!.n >= 5) fail(409, 'لديك خمسة كتب، أعد أحدها أولاً');
  const code = newCode();
  // Availability is decided inside the insert, so two readers cannot take the last copy
  const row = await c.env.DB.prepare(`INSERT INTO loans (code, owner, book_id, status, due, created_at)
    SELECT ?1, ?2, id, CASE WHEN ${FREE} > 0 THEN 'ready' ELSE 'waiting' END, CASE WHEN ${FREE} > 0 THEN ?3 END, ?4 FROM books WHERE id = ?5 RETURNING status`)
    .bind(code, c.get('owner'), addDays(today(), 3), Date.now(), book).first<{ status: Status }>();
  if (!row) return fail(404, 'الكتاب غير موجود');
  await audit(c, STATUS[row.status], code, 'public');
  return c.json({ code, status: row.status }, 201);
});

/** A copy came back or was given up: the first reader in line gets it */
const promote = (c: Ctx, book: number) => c.env.DB.prepare(`UPDATE loans SET status = 'ready', due = ?2 WHERE id = (SELECT id FROM loans WHERE book_id = ?1 AND status = 'waiting' ORDER BY id LIMIT 1)
  AND (SELECT ${FREE} FROM books WHERE id = ?1) > 0`).bind(book, addDays(today(), 3)).run();

app.post('/loans/:code/:step{renew|cancel}', async c => {
  const code = c.req.param('code'), renew = c.req.param('step') === 'renew';
  const row = await (renew
    ? c.env.DB.prepare(`UPDATE loans SET due = date(due, '+${LOAN_DAYS} days'), renewed = 1 WHERE code = ? AND owner = ? AND status = 'out' AND renewed = 0
        AND NOT EXISTS (SELECT 1 FROM loans w WHERE w.book_id = loans.book_id AND w.status = 'waiting') RETURNING book_id`)
    : c.env.DB.prepare(`UPDATE loans SET status = 'cancelled', due = NULL WHERE code = ? AND owner = ? AND status IN ('waiting', 'ready') RETURNING book_id`)).bind(code, c.get('owner')).first<{ book_id: number }>();
  if (!row) return fail(409, renew ? 'لا يمكن التمديد: مُدّد من قبل أو ينتظره قارئ آخر' : 'لا يمكن الإلغاء بعد استلام الكتاب');
  if (!renew) await promote(c, row.book_id);
  await audit(c, renew ? 'تمديد إعارة' : 'إلغاء حجز', code, 'public');
  return c.json({ ok: true });
});

app.get('/staff/board', async c => {
  const { results } = await c.env.DB.prepare(`SELECT loans.id, code, title, shelf, status, due FROM loans JOIN books ON books.id = book_id WHERE status IN ('waiting', 'ready', 'out') AND ${IN_SCOPE} ORDER BY due IS NULL, due LIMIT 200`).bind(scope(c))
    .all<{ id: number; code: string; title: string; shelf: string; status: Status; due: string | null }>();
  const late = (l: { status: Status; due: string | null }) => l.status === 'out' && !!l.due && l.due < today();
  return c.json<Board>({
    stats: [{ label: 'كتاب خارج المكتبة', value: results.filter(l => l.status === 'out').length }, { label: 'جاهز للاستلام', value: results.filter(l => l.status === 'ready').length }, { label: 'متأخر', value: results.filter(late).length }],
    columns: ['الكتاب', 'الرف', 'الحالة', 'التاريخ', 'الرمز'],
    rows: results.map(l => ({
      cells: [l.title, l.shelf, late(l) ? 'متأخر' : l.status === 'out' ? 'عند القارئ' : STATUS[l.status], l.due ?? '', l.code], tone: late(l) ? 'bad' as const : l.status === 'waiting' ? 'warn' as const : 'good' as const,
      actions: l.status === 'ready' ? [{ label: 'سلّم الكتاب', path: `/staff/loans/${l.id}/out` }] : l.status === 'out' ? [{ label: 'استلم الكتاب', path: `/staff/loans/${l.id}/returned` }] : [],
    })),
  });
});

app.post('/staff/loans/:id/:to{out|returned}', async c => {
  const out = c.req.param('to') === 'out';
  const row = await c.env.DB.prepare(`UPDATE loans SET status = ?2, due = ?3 WHERE id = ?4 AND status = ?5 AND ${IN_SCOPE} RETURNING book_id`)
    .bind(scope(c), out ? 'out' : 'returned', out ? addDays(today(), LOAN_DAYS) : null, Number(c.req.param('id')), out ? 'ready' : 'out').first<{ book_id: number }>();
  if (!row) return fail(409, 'سُجّلت هذه الخطوة من قبل');
  if (!out) await promote(c, row.book_id);
  await audit(c, out ? 'تسليم كتاب' : 'استلام كتاب', c.req.param('id'));
  return c.json({ ok: true });
});

export default app;
