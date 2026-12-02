export type User = { id: string; name: string; email: string; hasResume: boolean; hasCriteria: boolean };

export type Criteria = {
  titles: string[]; locations: string[];
  workMode: 'any' | 'remote' | 'hybrid' | 'onsite';
  jobType: 'any' | 'full_time' | 'part_time' | 'contract';
  experienceLevel: 'any' | 'entry' | 'mid' | 'senior' | 'lead';
  salaryMin: number | null; includeKeywords: string[]; excludeKeywords: string[];
  searchEnabled: boolean; minMatchScore: number; lastSearchAt: string | null;
  useFeeds: boolean; useAiSearch: boolean;
};

export type Status = 'new' | 'ready' | 'applied' | 'dismissed';

export type MatchJob = {
  id: string; matchScore: number | null; matchReason: string | null; status: Status; origin: 'auto' | 'manual';
  source: string; hasResume: boolean; tailoredAt: string | null; createdAt: string;
  title: string; company: string; location: string; url: string;
  salaryMin: number | null; salaryMax: number | null; contractTime: string | null; postedAt: string | null;
};
export type AtsMatch = { score: number; matchedKeywords: string[]; missingKeywords: string[] };
export type MatchDetail = MatchJob & { description: string; tailoredResume: string | null; atsMatch: AtsMatch | null };

export type MarketJob = {
  source: string; externalId: string; title: string; company: string; location: string; description: string; url: string;
  salaryMin: number | null; salaryMax: number | null; contractTime: string | null; category: string | null;
  postedAt: string | null; trackedId: string | null;
};

export type ChatMsg = { role: 'user' | 'assistant'; content: string };
export type Session = { id: string; roleTitle: string; messages: ChatMsg[] };
export type SessionSummary = { id: string; roleTitle: string; createdAt: string; messageCount: number };
