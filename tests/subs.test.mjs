import test from 'node:test';
import assert from 'node:assert/strict';
import '../app/subs.js';
const { parse, merge, align, sentences } = globalThis.ParroSubs;
const srt = `1\n00:00:01,000 --> 00:00:03,500\n<i>So in college,</i>\n\n2\n00:00:03,500 --> 00:00:06,000\nI was a government\nmajor,\n\n3\n00:00:06,000 --> 00:00:09,000\nwhich means I wrote 20 papers.\n`;
test('srt: times, tags and wrapped lines', () => {
  const c = parse(srt); assert.equal(c.length, 3); assert.deepEqual(c[0], { t: 1, e: 3.5, en: 'So in college,' }); assert.equal(c[1].en, 'I was a government major,');
});
test('a caption that is only a number is kept', () => assert.equal(parse('00:00:01.000 --> 00:00:02.000\n42\n')[0].en, '42'));
test('vtt with hours and header', () => assert.equal(parse('WEBVTT\nKind: captions\n\n01:02:03.500 --> 01:02:05.000\nHi')[0].t, 3723.5));
test('YouTube transcript: time on its own line, spoken labels, or time before the text', () => {
  assert.deepEqual(parse('0:01\nHello there.\n1:05\n1 minute, 5 seconds\nBye now.').map(x => [x.t, x.e, x.en]), [[1, 65, 'Hello there.'], [65, undefined, 'Bye now.']]);
  assert.equal(parse('0:01\n1 秒\n你好\n0:03\n3 秒\n再見')[1].en, '再見');
  assert.deepEqual(parse('0:01 Hello\n0:04 World').map(x => x.en), ['Hello', 'World']);
});
test('text without times gives no cues', () => assert.deepEqual(parse('Meet me at noon.\nOk.'), []));
test('overlapping auto captions end where the next one starts', () => assert.equal(parse('00:01.000 --> 00:05.000\na\n\n00:03.000 --> 00:06.000\nb')[0].e, 3));
test('fragments join into sentences; unpunctuated captions stay as they are', () => {
  const m = merge(parse(srt)); assert.equal(m.length, 1); assert.equal(m[0].en, 'So in college, I was a government major, which means I wrote 20 papers.'); assert.equal(m[0].e, 9);
  assert.equal(merge(parse('0:01\na b\n0:02\nc d\n0:03\ne f\n0:04\ng h')).length, 4);
  assert.equal(merge([{ t: 0, e: 1, en: 'One' }, { t: 9, e: 10, en: 'two.' }, { t: 10, e: 11, en: 'Three.' }]).length, 3, 'a long pause splits');
});
test('Japanese joins without spaces', () => assert.equal(merge(parse('0:01\n今日は\n0:02\nいい天気です。\n0:03\nはい。'), 'ja')[0].en, '今日はいい天気です。'));
test('Chinese track: matched by time after joining', () => {
  const lines = merge(parse(srt)); assert.deepEqual(align(lines, '0:01\n大學的時候，\n0:03\n我主修政治，\n0:06\n我寫了 20 份報告。'), ['大學的時候，我主修政治，我寫了 20 份報告。']);
  const raw = parse(srt); assert.deepEqual(align(raw, '0:01\n大學的時候，\n0:03\n我主修政治，\n0:06\n我寫了報告。'), ['大學的時候，', '我主修政治，', '我寫了報告。']);
});
test('Chinese without times: by line, by sentence, or refused', () => {
  const l = [{ en: 'Hi.' }, { en: 'Bye.' }]; assert.deepEqual(align(l, '嗨。\n再見。'), ['嗨。', '再見。']); assert.deepEqual(align(l, '嗨。再見。'), ['嗨。', '再見。']); assert.equal(align(l, '一。二。三。'), null);
});
test('plain text splits into sentences and keeps decimals whole', () => {
  assert.deepEqual(sentences('It costs 3.5 dollars. Really? Yes!', 'en'), ['It costs 3.5 dollars.', 'Really?', 'Yes!']);
  assert.deepEqual(sentences('今日は。元気？はい', 'ja'), ['今日は。', '元気？', 'はい']);
});
