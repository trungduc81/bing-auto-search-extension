const DAILY_TARGET = 33;

function randomInterval(min, max, random = Math.random) {
  const fraction = (random() + random()) / 2;
  return Math.round(min + (max - min) * fraction);
}

const SEARCH_TOPICS = [
  "best programming languages to learn",
  "how to improve productivity at work",
  "healthy breakfast recipes easy",
  "latest technology trends",
  "how to learn machine learning",
  "best movies to watch this year",
  "climate change solutions",
  "tips for better sleep",
  "javascript tutorial for beginners",
  "best laptop for students",
  "how to save money effectively",
  "world history interesting facts",
  "travel destinations in Asia",
  "how to start a small business",
  "artificial intelligence applications",
  "best books to read",
  "home workout exercises",
  "photography tips for beginners",
  "electric vehicles comparison",
  "online learning platforms",
  "mental health awareness tips",
  "best coffee brewing methods",
  "space exploration discoveries",
  "sustainable living ideas",
  "data science career path",
  "cooking tips and tricks",
  "digital marketing strategies",
  "meditation benefits research",
  "renewable energy sources",
  "smartphone comparison review",
  "cybersecurity best practices",
  "remote work productivity tips",
  "healthy snack ideas",
  "web development frameworks",
  "personal finance management",
  "indoor gardening for beginners",
  "cloud computing services",
  "yoga poses for flexibility",
  "vintage car restoration",
  "creative writing prompts",
  "blockchain technology explained",
  "nutrition myths debunked",
  "best hiking trails near me",
  "time management techniques",
  "mobile app development guide",
  "pet care essential tips",
  "interior design trends",
  "music production software",
  "environmental conservation",
  "stock market investing basics",
  "diy home improvement projects",
  "science experiments at home",
  "language learning techniques",
  "best video games this year",
  "natural remedies for headaches",
  "podcast recommendations",
  "graphic design principles",
  "fitness nutrition guide",
  "robotics engineering basics",
  "virtual reality applications"
];

const VARIATIONS = ['', ' tips', ' guide', ' review', ' how to', ' best'];

function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function getRandomQuery({ usedQueries = [], remainingTopics = [] } = {}, random = Math.random, year = new Date().getFullYear()) {
  const variations = [...VARIATIONS, ` ${year}`, ` ${year - 1}`];
  const used = new Set(usedQueries);
  let topics = [...remainingTopics];
  let reshuffled = false;
  while (topics.length || !reshuffled) {
    if (!topics.length) {
      topics = shuffle(SEARCH_TOPICS, random);
      reshuffled = true;
    }
    const topic = topics.pop();
    const choices = variations.filter(suffix => !used.has(topic + suffix));
    if (choices.length) {
      const query = topic + choices[Math.floor(random() * choices.length)];
      return { query, remainingTopics: topics };
    }
  }
  throw new Error('No unused search queries left today.');
}

function shouldRetry(error, retries = 0) {
  if (retries >= 2) return false;
  const reason = error?.code || error?.message || error;
  return reason === 'missingBox' || reason === 'pageTimeout' ||
    /receiving end does not exist|message (?:channel|port) closed/i.test(error?.message || error);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DAILY_TARGET, SEARCH_TOPICS, VARIATIONS, shuffle, getRandomQuery, randomInterval, shouldRetry };
}
