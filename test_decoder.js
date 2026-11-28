const path = require('path');
const { GoogleDecoder } = require(
  require.resolve('google-news-url-decoder', {
    paths: [__dirname, path.join(__dirname, 'web-app', 'node_modules')],
  })
);
const decoder = new GoogleDecoder();

const googleNewsUrl = 'https://news.google.com/rss/articles/CBMilwFBVV95cUxNY3hFT3ZDLXp6MDVfVlU5OG00Y2k4UTBMNXBWN2hjOUR2dDBXdzN2V1M4SHVGZ2tVcV9iT2tpTFNGWWVLNGhmcTJrSVQ3QWtmSThyUDV3SGVJMVFHZl9OdGpiZk44bGZKNWJaMlJ6X29lUmxOR2dQVkpRMDNmNHNOSTM3dVU3LWFmZFNXYzZvR3AwNTluYlRZ?oc=5';

async function test() {
  try {
    const res = await decoder.decode(googleNewsUrl);
    console.log('Decoded Result:', res);
  } catch (err) {
    console.error('Error decoding:', err);
    process.exitCode = 1;
  }
}
test();


