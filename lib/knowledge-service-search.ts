import {
  CHINESE_STOP_PHRASES,
  ENGLISH_STOPWORDS,
  compactText,
  queryTerms,
  uniquePreserveOrder
} from "./knowledge-service-text";

const EMBEDDING_DIMENSION = 96;

function tokenize(text: unknown) {
  const normalized = compactText(text).toLowerCase();
  if (!normalized) return [];

  const tokens: string[] = [];
  const englishTokens = normalized.match(/[a-z][a-z0-9+#/\-]{1,20}/g) || [];
  for (const token of englishTokens) {
    if (!ENGLISH_STOPWORDS.has(token)) {
      tokens.push(token);
    }
  }

  const chineseBlocks = normalized.match(/[\u4e00-\u9fff]{2,32}/gu) || [];
  for (const block of chineseBlocks) {
    if (!CHINESE_STOP_PHRASES.has(block) && block.length <= 8) {
      tokens.push(block);
    }
    for (let size = 2; size <= Math.min(4, block.length); size += 1) {
      for (let index = 0; index <= block.length - size; index += 1) {
        tokens.push(block.slice(index, index + size));
      }
    }
  }

  return uniquePreserveOrder(tokens);
}

function hashToken(token: string) {
  let hash = 2166136261;
  for (let index = 0; index < token.length; index += 1) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalizeVector(vector: number[]) {
  const magnitude = Math.sqrt(
    vector.reduce((sum, value) => sum + value * value, 0)
  );
  if (!magnitude) return vector;
  return vector.map(
    (value) => Math.round((value / magnitude) * 1_000_000) / 1_000_000
  );
}

export function buildEmbedding(text: unknown) {
  const vector = new Array(EMBEDDING_DIMENSION).fill(0);
  const tokens = tokenize(text);

  for (const token of tokens) {
    const hash = hashToken(token);
    const index = hash % EMBEDDING_DIMENSION;
    const sign = (hash & 1) === 0 ? 1 : -1;
    const weight = Math.min(Math.max(token.length / 2, 1), 3.2);
    vector[index] += sign * weight;
  }

  return normalizeVector(vector);
}

function cosineSimilarity(left: number[], right: number[]) {
  if (!left.length || !right.length) return 0;
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] * left[index];
    rightNorm += right[index] * right[index];
  }

  if (!leftNorm || !rightNorm) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}

export function composeEmbeddingDocument(item: {
  title: string;
  category: string;
  tags: string[];
  summary: string;
  content: string;
}) {
  return [
    item.title,
    item.title,
    item.category,
    item.tags.join(" "),
    item.tags.join(" "),
    item.summary,
    item.content
  ]
    .filter(Boolean)
    .join("\n");
}

export function calculateLexicalScore(
  item: { title: string; summary: string; content: string; tags: string[] },
  query: string
) {
  const terms = queryTerms(query);
  if (!terms.length) return 1;

  const title = String(item.title).toLowerCase();
  const summary = String(item.summary).toLowerCase();
  const content = String(item.content).toLowerCase();
  const tags = item.tags.join(" ").toLowerCase();

  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 8;
    if (tags.includes(term)) score += 6;
    if (summary.includes(term)) score += 4;
    const count = content.split(term).length - 1;
    if (count > 0) score += Math.min(count, 6) * 1.6;
  }

  return Math.round(score * 100) / 100;
}

export function calculateSemanticScore(
  item: { embedding?: number[] },
  queryVector: number[]
) {
  if (!queryVector?.length || !item.embedding?.length) return 0;
  return (
    Math.round(cosineSimilarity(item.embedding, queryVector) * 10_000) / 10_000
  );
}

export function combineScores(lexicalScore: number, semanticScore: number) {
  return Math.round((lexicalScore + semanticScore * 18) * 100) / 100;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export function buildScopedRankedKnowledge<
  T extends {
    title: string;
    summary: string;
    content: string;
    tags: string[];
    embedding?: number[];
    usage_count?: number;
    updated_at?: string;
  }
>(items: T[], query: string) {
  const queryVector = query ? buildEmbedding(query) : [];
  return items
    .map((item) => {
      const lexicalScore = calculateLexicalScore(item, query);
      const semanticScore = query
        ? calculateSemanticScore(item, queryVector)
        : 0;
      return {
        ...clone(item),
        lexical_score: lexicalScore,
        semantic_score: semanticScore,
        match_score: query ? combineScores(lexicalScore, semanticScore) : 1
      };
    })
    .filter((item) => {
      if (!query) return true;
      return item.lexical_score > 0 || item.semantic_score > 0.06;
    })
    .sort((left, right) => {
      if (right.match_score !== left.match_score)
        return right.match_score - left.match_score;
      if (right.semantic_score !== left.semantic_score)
        return right.semantic_score - left.semantic_score;
      if (right.usage_count !== left.usage_count)
        return Number(right.usage_count || 0) - Number(left.usage_count || 0);
      return String(right.updated_at).localeCompare(String(left.updated_at));
    });
}
