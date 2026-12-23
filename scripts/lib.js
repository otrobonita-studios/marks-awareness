import path from 'path';

// Limits. They bound what one run can cost, whatever the model or the feed returns.
export const MAX_TOPICS = 25;
export const MAX_RAW_CHARS = 100_000;
export const FEED_TIMEOUT_MS = 15_000;
export const MAX_FEED_BYTES = 5 * 1024 * 1024;

const VALID_TOPIC = /^[a-z0-9_]{1,64}$/;

/**
 * Turn the model's topic list into names that are safe to use as file names.
 * Invalid names are rejected, never rewritten.
 */
export function selectTopics(topics) {
  if (!Array.isArray(topics)) {
    throw new Error('Topic extraction did not return an array.');
  }
  const isValid = (topic) => typeof topic === 'string' && VALID_TOPIC.test(topic);
  const valid = [...new Set(topics.filter(isValid))];
  const rejected = topics.filter((topic) => !isValid(topic));
  if (topics.length > 0 && valid.length === 0) {
    throw new Error('Topic extraction returned no valid topic name.');
  }
  return {
    accepted: valid.slice(0, MAX_TOPICS),
    rejected,
    dropped: valid.slice(MAX_TOPICS)
  };
}

/**
 * Path of a topic page. Throws if the name is invalid or the path leaves topicsDir.
 */
export function topicPath(topicsDir, topicName) {
  if (typeof topicName !== 'string' || !VALID_TOPIC.test(topicName)) {
    throw new Error(`Invalid topic name: ${JSON.stringify(topicName)}`);
  }
  const root = path.resolve(topicsDir);
  const filePath = path.resolve(root, `${topicName}.md`);
  if (path.dirname(filePath) !== root) {
    throw new Error(`Topic path leaves the topics directory: ${filePath}`);
  }
  return filePath;
}

export function truncateRaw(rawContent) {
  return rawContent.length > MAX_RAW_CHARS ? rawContent.slice(0, MAX_RAW_CHARS) : rawContent;
}

/**
 * Fetch a feed with a time limit and a size limit. The time limit covers the body too.
 */
export async function fetchFeed(url, { timeoutMs = FEED_TIMEOUT_MS, maxBytes = MAX_FEED_BYTES } = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) {
    throw new Error(`Failed to fetch RSS: ${response.status} ${response.statusText}`);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) {
      throw new Error(`RSS response is larger than ${maxBytes} bytes.`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function cleanText(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    // Decode common XML entities. &amp; goes last, so that &amp;lt; becomes &lt; and not a tag.
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/<[^>]*>/g, '')
    .trim();
}

/**
 * Extract the items of an RSS feed. Regular expressions are a deliberate shortcut: the feed is
 * fixed and known. Use an XML parser if the source ever becomes configurable.
 */
export function parseRssItems(xml) {
  const field = (itemXml, tag) =>
    cleanText((itemXml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1] || '');

  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, itemXml]) => ({
    title: field(itemXml, 'title'),
    link: field(itemXml, 'link'),
    pubDate: field(itemXml, 'pubDate'),
    description: field(itemXml, 'description')
  }));
}
