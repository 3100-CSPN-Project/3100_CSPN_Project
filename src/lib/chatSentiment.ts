import Sentiment from 'sentiment';

const sentiment = new Sentiment();

// comments that score below this are flagged for manual review
export const FLAG_THRESHOLD = -4;

// baseball words the word list doesnt know or scores wrong
const baseballWords = {
  homer: 3,
  dinger: 3,
  'walk-off': 4,
  clutch: 3,
  rally: 2,
  goat: 3,
  mvp: 3,
  lfg: 4,
  choke: -3,
  choked: -3,
  blown: -3,
  error: -2,
  overrated: -2,
  trash: -3,
  washed: -3,
  top: 0,
  strike: 0,
  steal: 0,
  save: 0,
  safe: 0,
  foul: 0,
};

// scores one comment, above 0 is happy and below 0 is upset
export function getScore(comment: string): number {
  return sentiment.analyze(comment, { extras: baseballWords }).score;
}

// returns positive, neutral, or negative for a comment
export function getMood(comment: string): string {
  const score = getScore(comment);

  if (score > 0) {
    return 'positive';
  }
  if (score < 0) {
    return 'negative';
  }
  return 'neutral';
}

// true if the comment is negative enough to need a moderator
export function shouldFlag(comment: string): boolean {
  return getScore(comment) < FLAG_THRESHOLD;
}
