import { ingest } from './ingest.js';
import { fetchFeed, parseRssItems } from './lib.js';

const searchUrl = 'https://news.google.com/rss/search?q=AI+copyright+technology&hl=en-US&gl=US&ceid=US:en';

async function fetchRss() {
  console.log(`Fetching RSS feed from: ${searchUrl}...`);
  try {
    const xml = await fetchFeed(searchUrl);
    console.log("Successfully fetched RSS content.");

    const items = parseRssItems(xml);
    console.log(`Parsed ${items.length} news items.`);
    
    // Select top 5 latest items
    const topItems = items.slice(0, 5);
    if (topItems.length === 0) {
      console.log("No news items found.");
      return;
    }

    let markdownContent = "### Real-time RSS News Feed Ingestion\n\n";
    topItems.forEach((item, index) => {
      markdownContent += `**Headline ${index + 1}:** ${item.title}\n`;
      markdownContent += `*   **Link:** ${item.link}\n`;
      markdownContent += `*   **Published:** ${item.pubDate}\n`;
      markdownContent += `*   **Description:** ${item.description}\n\n`;
    });

    const logPath = ingest('news', 'RSS Live Crawler', markdownContent);
    console.log(`Live news crawled and logged to: ${logPath}`);
  } catch (err) {
    console.error("Error running RSS crawler:", err);
    process.exit(1);
  }
}

fetchRss();
