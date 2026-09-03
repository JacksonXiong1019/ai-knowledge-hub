import type { KnowledgePreview } from "./knowledge-types";

export type KnowledgeExtractionContext = {
  content: string;
  fileName?: string;
  titleHint?: string;
};

export type KnowledgeExtractionStrategy = {
  id: string;
  label: string;
  extract: (context: KnowledgeExtractionContext) => KnowledgePreview;
};

type RuleStrategyHelpers = {
  compactText: (text: string, keepLines?: boolean) => string;
  deriveTitle: (text: string, fileName?: string) => string;
  extractCandidateTags: (
    text: string,
    title?: string,
    limit?: number
  ) => string[];
  inferCategory: (title: string, text: string, tags: string[]) => string;
  buildSummary: (
    text: string,
    maxSentences?: number,
    maxChars?: number
  ) => string;
  inferMediaType: (input: {
    fileName?: string;
    content?: string;
    attachmentUrl?: string;
  }) => string;
  buildQualityScore: (
    content: string,
    summary: string,
    tags: string[]
  ) => number;
};

export function createRuleBasedKnowledgeExtractionStrategy(
  helpers: RuleStrategyHelpers
): KnowledgeExtractionStrategy {
  return {
    id: "rule-based",
    label: "规则提炼策略",
    extract({ content, fileName = "", titleHint = "" }) {
      const cleanedContent = helpers.compactText(content, true);
      const title =
        String(titleHint || "").trim() ||
        helpers.deriveTitle(cleanedContent, fileName);
      const tags = helpers.extractCandidateTags(cleanedContent, title);
      const category = helpers.inferCategory(title, cleanedContent, tags);
      const summary = helpers.buildSummary(cleanedContent);
      const mediaType = helpers.inferMediaType({
        fileName,
        content: cleanedContent
      });

      return {
        title,
        category,
        tags,
        status: "available",
        content: cleanedContent,
        summary,
        source_type: fileName ? "document" : "manual",
        source_name: fileName,
        media_type: mediaType,
        attachment_url: "",
        owner: "",
        reviewer: "",
        review_note: "",
        review_status: "approved",
        quality_score: helpers.buildQualityScore(cleanedContent, summary, tags)
      };
    }
  };
}
