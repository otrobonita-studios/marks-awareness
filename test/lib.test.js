import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { MAX_RAW_CHARS, MAX_TOPICS, fetchFeed, parseRssItems, selectTopics, topicPath, truncateRaw } from '../scripts/lib.js';

const HOSTILE = ['../../../evil', '..', '/etc/evil', 'C:\\evil', 'a/b', 'a.b', 'Upper', '', 'x'.repeat(65), 'a\n', 7, null, { a: 1 }];

test('hostile topic names are rejected, not rewritten', () => {
  const { accepted, rejected } = selectTopics(['fair_use', ...HOSTILE]);
  assert.deepEqual(accepted, ['fair_use']);
  assert.deepEqual(rejected, HOSTILE);
  for (const name of HOSTILE) assert.throws(() => topicPath('wiki/topics', name));
});

test('a topic list that is no array, or has no valid name, is an error', () => {
  assert.throws(() => selectTopics({ topics: [] }));
  assert.throws(() => selectTopics(['../evil']));
  assert.deepEqual(selectTopics([]).accepted, []);
});

test('topics are deduplicated and capped', () => {
  const many = Array.from({ length: MAX_TOPICS + 3 }, (_, i) => `topic_${i}`);
  const { accepted, dropped } = selectTopics(['topic_0', ...many]);
  assert.equal(accepted.length, MAX_TOPICS);
  assert.equal(dropped.length, 3);
});

test('a valid topic path stays inside the topics directory', () => {
  assert.equal(topicPath('wiki/topics', 'fair_use'), path.resolve('wiki/topics/fair_use.md'));
});

test('raw logs are truncated to the budget', () => {
  assert.equal(truncateRaw('x'.repeat(MAX_RAW_CHARS + 1)).length, MAX_RAW_CHARS);
  assert.equal(truncateRaw('short'), 'short');
});

test('RSS items are extracted with CDATA, entities and HTML handled', () => {
  const xml = `<rss><channel><title>Feed</title>
    <item><title>Tom &amp; Huck&apos;s &quot;case&quot;</title><link>https://example.com/?a=1&amp;b=2</link>
      <pubDate>Wed, 03 Jun 2026 10:00:00 GMT</pubDate><description>&lt;a href="x"&gt;Read&lt;/a&gt; more</description></item>
    <item><title><![CDATA[Copyright & AI]]></title></item>
    <item><title>The &amp;lt;b&amp;gt; tag</title></item></channel></rss>`;
  const items = parseRssItems(xml);
  assert.deepEqual(items[0], {
    title: 'Tom & Huck\'s "case"',
    link: 'https://example.com/?a=1&b=2',
    pubDate: 'Wed, 03 Jun 2026 10:00:00 GMT',
    description: 'Read more'
  });
  assert.equal(items[1].title, 'Copyright & AI');
  assert.equal(items[1].link, '');
  assert.equal(items[2].title, 'The &lt;b&gt; tag');
  assert.deepEqual(parseRssItems('not xml'), []);
});

test('fetchFeed bounds time and size', async (t) => {
  const server = http.createServer((req, res) => {
    if (req.url === '/ok') res.end('<rss>å</rss>');
    else if (req.url === '/big') res.end('x'.repeat(2000));
    else if (req.url === '/500') res.writeHead(500).end();
    else if (req.url === '/stall-body') res.write('<rss>');
    // any other path: accept the connection and never answer
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;

  assert.equal(await fetchFeed(`${base}/ok`), '<rss>å</rss>');
  await assert.rejects(fetchFeed(`${base}/big`, { maxBytes: 1000 }), /larger than 1000/);
  await assert.rejects(fetchFeed(`${base}/500`), /500/);
  await assert.rejects(fetchFeed(`${base}/stall`, { timeoutMs: 100 }), { name: 'TimeoutError' });
  await assert.rejects(fetchFeed(`${base}/stall-body`, { timeoutMs: 100 }), { name: 'TimeoutError' });
});
