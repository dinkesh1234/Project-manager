import { createRequire } from 'node:module';
import { PROJECT_TYPES, type ProjectType } from '@task-manager/shared';

const require = createRequire(import.meta.url);
const featuresLib = require('./features.json') as FeaturesLibraryFile;

interface ProjectTypeConfig {
  label: string;
  keywords: string[];
  suggestedFeatures: string[];
}

interface FeatureDefinition {
  name: string;
  synonyms: string[];
}

interface FeaturesLibraryFile {
  projectTypes: Record<ProjectType, ProjectTypeConfig>;
  features: FeatureDefinition[];
}

export function getProjectTypesMeta(): Record<ProjectType, ProjectTypeConfig> {
  return featuresLib.projectTypes;
}

export function getAllLibraryFeatures(): string[] {
  return featuresLib.features.map((f) => f.name);
}

/**
 * Extracts structural signals (headings, bullet points, and module/tab/dashboard phrases)
 * from up to 1,000,000 characters in a single fast pass.
 */
function extractStructuralText(idea: string): string {
  const lines = idea.split(/\r?\n/);
  const signals: string[] = [];
  const signalLineRe = /\b(module|tab|dashboard|management|system|portal|page|screen|feature)\b/i;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i]!.trim();
    if (!trimmed) continue;

    if (
      /^#{1,6}\s+/.test(trimmed) ||
      /^[-*•]\s+/.test(trimmed) ||
      /^\d+[.)]\s+/.test(trimmed) ||
      signalLineRe.test(trimmed)
    ) {
      signals.push(trimmed);
    }
  }

  return signals.join('\n').toLowerCase();
}

function matchesTerm(haystack: string, term: string): boolean {
  const lowerTerm = term.toLowerCase();
  if (lowerTerm.includes(' ') || lowerTerm.includes('/')) {
    return haystack.includes(lowerTerm);
  }
  const escaped = lowerTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack);
}

/**
 * Infers the best-matching project type from the idea text.
 */
export function detectProjectType(idea: string): ProjectType {
  const lower = idea.toLowerCase();
  let bestType: ProjectType = 'other';
  let bestScore = 0;

  for (const typeKey of PROJECT_TYPES) {
    if (typeKey === 'other') continue;
    const cfg = featuresLib.projectTypes[typeKey];
    let score = 0;
    for (const kw of cfg.keywords) {
      if (matchesTerm(lower, kw)) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestType = typeKey;
    }
  }

  return bestType;
}

/**
 * Analyzes the full idea text (headings, bullets, repeated words, and module/tab phrases)
 * and returns detected projectType + matched features from features.json.
 */
export function analyzeIdeaText(
  idea: string,
  explicitProjectType?: ProjectType,
): { projectType: ProjectType; detectedFeatures: string[] } {
  const projectType = explicitProjectType ?? detectProjectType(idea);
  const fullLower = idea.toLowerCase();
  const structuralLower = extractStructuralText(idea);

  const scored: Array<{ name: string; score: number }> = [];

  for (const feat of featuresLib.features) {
    let score = 0;
    const allTerms = [feat.name.toLowerCase(), ...feat.synonyms];

    for (const term of allTerms) {
      if (structuralLower && matchesTerm(structuralLower, term)) {
        score += 3;
      } else if (matchesTerm(fullLower, term)) {
        score += 1;
      }
    }

    if (score > 0) {
      scored.push({ name: feat.name, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const detectedSet = new Set(scored.map((s) => s.name));

  // If very few features were detected, add usual suggestions for the project type
  if (detectedSet.size < 3) {
    const suggested = featuresLib.projectTypes[projectType]?.suggestedFeatures ?? [];
    for (const s of suggested) {
      detectedSet.add(s);
    }
  }

  return {
    projectType,
    detectedFeatures: Array.from(detectedSet),
  };
}

const MODULE_TO_FEATURE: Record<string, string> = {
  Login: 'Login/Auth',
  Payments: 'Payment Gateway',
  'AI/ML': 'Own AI/ML Module',
};

/**
 * Auto-tags a task/step with one or more matching features.
 */
export function autoTagStepFeatures(
  title: string,
  notes: string | null,
  moduleKey: string | null,
  projectFeatures: string[],
): string[] {
  const matched = new Set<string>();
  const available = new Set(projectFeatures);

  if (moduleKey) {
    const mapped = MODULE_TO_FEATURE[moduleKey] ?? moduleKey;
    if (available.size === 0 || available.has(mapped)) {
      if (featuresLib.features.some((f) => f.name === mapped) || available.has(mapped)) {
        matched.add(mapped);
      }
    }
  }

  const text = `${title} ${notes ?? ''}`.toLowerCase();
  for (const feat of featuresLib.features) {
    if (available.size > 0 && !available.has(feat.name)) continue;
    if (
      matchesTerm(text, feat.name) ||
      feat.synonyms.some((syn) => matchesTerm(text, syn))
    ) {
      matched.add(feat.name);
    }
  }

  return Array.from(matched);
}
