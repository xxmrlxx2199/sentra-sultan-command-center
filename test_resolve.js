const https = require('https');

const url = 'https://news.google.com/rss/articles/CBMilwFBVV95cUxNY3hFT3ZDLXp6MDVfVlU5OG00Y2k4UTBMNXBWN2hjOUR2dDBXdzN2V1M4SHVGZ2tVcV9iT2tpTFNGWWVLNGhmcTJrSVQ3QWtmSThyUDV3SGVJMVFHZl9OdGpiZk44bGZKNWJaMlJ6X29lUmxOR2dQVkpRMDNmNHNOSTM3dVU3LWFmZFNXYzZvR3AwNTluYlRZ?oc=5';

https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }, (res) => {
  console.log('Status code:', res.statusCode);
  console.log('Location header:', res.headers.location);
});
