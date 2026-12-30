import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, normalize, score } from '../src/domain.ts';

test('spelling differences do not hide a book', () => {
  assert.equal(normalize('مُقدِّمة الأدَب'), 'مقدمه الادب');
  assert.ok(score('المقدمه', 'المقدمة', 'ابن خلدون', 'تاريخ') > 0);
  assert.ok(score('مقدمة', 'المقدمة', 'ابن خلدون', 'تاريخ') > 0);
});
test('every word must appear somewhere', () => {
  assert.ok(score('مقدمة خلدون', 'المقدمة', 'ابن خلدون', 'تاريخ') > 0);
  assert.equal(score('مقدمة الجاحظ', 'المقدمة', 'ابن خلدون', 'تاريخ'), 0);
});
test('a title match beats an author match', () => {
  assert.ok(score('الحيوان', 'الحيوان', 'الجاحظ', 'علوم') > score('الحيوان', 'كتاب آخر', 'صاحب الحيوان', 'علوم'));
});
test('due dates cross month ends', () => assert.equal(addDays('2026-12-25', 14), '2027-01-08'));
