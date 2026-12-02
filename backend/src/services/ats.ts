const STOP_WORDS = new Set(`about ability after again against also among an and any are around as at based be because been before being between both but by can candidate could does during each either experience for from further had has have having he her here hers herself him himself his how if in into is it its itself job just looking more most need nor not of off on once only or other our ours out over own preferred requirement requirements role same she should since so some such team than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with within work working would you your yours`.split(' '));

export type AtsMatch = {
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
};

function tokens(text: string) {
  return text.toLowerCase().match(/(?:[a-z][a-z0-9+#]*)(?:\.[a-z0-9+#]+)*|\b\d+\b/g) ?? [];
}

export function scoreAtsMatch(resume: string, jobTitle: string, jobDescription: string): AtsMatch {
  const titleTerms = [...new Set(tokens(jobTitle).filter((term) => term.length > 2 && !STOP_WORDS.has(term)))];
  const counts = new Map<string, number>();
  for (const term of tokens(jobDescription)) {
    if (term.length > 2 && !STOP_WORDS.has(term)) counts.set(term, (counts.get(term) ?? 0) + 1);
  }

  const keywords = [...new Set([
    ...titleTerms,
    ...[...counts].sort((a, b) => b[1] - a[1]).map(([term]) => term),
  ])].slice(0, 15);
  const resumeTerms = new Set(tokens(resume));
  const matchedKeywords = keywords.filter((term) => resumeTerms.has(term));
  const missingKeywords = keywords.filter((term) => !resumeTerms.has(term));

  return {
    score: keywords.length ? Math.round((matchedKeywords.length / keywords.length) * 100) : 0,
    matchedKeywords,
    missingKeywords,
  };
}