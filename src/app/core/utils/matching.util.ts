// core/utils/matching.util.ts
import { Career } from '../models/career.model';
import { CareerSelection } from '../models/career-selection.model';
import { GapStatus } from '../models/skill-gap.model';
import { MatchResult } from '../models/match-result.model';
import { SkillGap } from '../models/skill-gap.model';

import { CatalogSkill, Skill } from '../models/skill.model';
import { EscoMatch } from '../models/esco-match';

import { INTEREST_KEYWORDS, containsWord } from './opportunity.util';
import type { EscoOccupation } from '../services/career.service';
// Intérêt PathFinder -> termes de recherche ESCO
export const INTEREST_ESCO_QUERIES: Record<string, string[]> = {
  'Artificial Intelligence': ['artificial intelligence', 'machine learning'],
  'Cloud Computing': ['cloud'],
  Cybersecurity: ['ICT security'],
  'Web Development': ['web developer', 'software developer'],
  'Mobile Development': ['mobile application developer'],
  'Data Science': ['data scientist', 'data analyst'],
  DevOps: ['DevOps', 'ICT system administrator'],
  Research: ['research'],
  Management: ['ICT project manager'],
  Industry: ['industrial automation'],
};

// Max 6 requêtes pour limiter les appels HTTP
export function buildEscoQueries(skills: Skill[], interests: string[]): string[] {
  const fromInterests = interests.flatMap((i) => INTEREST_ESCO_QUERIES[i] ?? []);
  const fromSkills = skills
    .filter((s) => s.category === 'technical')
    .sort((a, b) => b.level - a.level)
    .slice(0, 3)
    .map((s) => s.name);
  return [...new Set([...fromInterests, ...fromSkills])].slice(0, 6);
}

export function computeEscoMatch(
  occ: EscoOccupation,
  skills: Skill[],
  interests: string[],
): EscoMatch {
  const essential = occ.essentialSkills;
  const matched = matchEscoSkills(occ, skills);
  const matchedLower = matched.map((m) => m.toLowerCase());

  const missing = essential
    .filter((label) => !matchedLower.some((m) => containsWord(label, m)))
    .slice(0, 10);

  const haystack = `${occ.title} ${occ.description ?? ''}`;
  const interestMatch = interests.some((i) =>
    (INTEREST_KEYWORDS[i] ?? []).some((k) => containsWord(haystack, k)),
  );

  const skillPart = skills.length ? Math.min(matched.length / Math.min(skills.length, 4), 1) : 0;
  const score = interests.length && skills.length
    ? skillPart * 70 + (interestMatch ? 30 : 0)
    : skills.length ? skillPart * 100 : interestMatch ? 100 : 0;

  return {
    uri: occ.uri,
    title: occ.title,
    description: occ.description,
    score: Math.round(score),
    matchedSkills: matched,
    missingSkills: missing,
    interestMatch,
  };
}

// Pour la Personne 3 : un métier ESCO choisi devient une CareerSelection
export function escoToSelection(m: EscoMatch): CareerSelection {
  const toGap = (name: string, current: number): SkillGap => ({
    skillId: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name,
    required: 3,
    current,
    status: current > 0 ? 'mastered' : 'missing',
  });
  return {
    careerId: m.uri,
    careerName: m.title,
    matchPercentage: m.score,
    matchedSkills: m.matchedSkills.map((n) => toGap(n, 3)),
    missingSkills: m.missingSkills.map((n) => toGap(n, 0)),
  };
}
// Identifiant fiable d'une compétence utilisateur (pas juste le libellé)
export function resolveSkillId(skill: Skill, catalog: CatalogSkill[] = []): string {
  return (
    skill.catalogId ??
    catalog.find((c) => c.name.toLowerCase() === skill.name.toLowerCase())?.id ??
    skill.name.toLowerCase()
  );
}

export function computeCareerMatch(
  career: Career,
  skills: Skill[],
  interests: string[],
  catalog: CatalogSkill[] = [],
): MatchResult {
  const levels = new Map(skills.map((s) => [resolveSkillId(s, catalog), s.level as number]));

  const gaps: SkillGap[] = career.requiredSkills.map((req) => {
    const current = levels.get(req.skillId) ?? 0;
    const status: GapStatus =
      current >= req.level ? 'mastered' : current > 0 ? 'improve' : 'missing';
    return { skillId: req.skillId, name: req.name, required: req.level, current, status };
  });

  // Chaque compétence rapporte (niveau / niveau requis), plafonné à 1, pondéré
  const totalWeight = career.requiredSkills.reduce((sum, r) => sum + r.weight, 0);
  const earned = career.requiredSkills.reduce((sum, req, i) => {
    return sum + req.weight * Math.min(gaps[i].current / req.level, 1);
  }, 0);
  const skillScore = totalWeight ? (earned / totalWeight) * 100 : 0;

  const interestMatch = interests.includes(career.domain);
  const score = interests.length
    ? skillScore * 0.8 + (interestMatch ? 20 : 0) // 80 % compétences, 20 % intérêts
    : skillScore;

  return {
    career,
    score: Math.round(score),
    skillScore: Math.round(skillScore),
    interestMatch,
    gaps,
  };
}

export function rankCareers(
  careers: Career[],
  skills: Skill[],
  interests: string[],
  catalog: CatalogSkill[] = [],
): MatchResult[] {
  return careers
    .map((c) => computeCareerMatch(c, skills, interests, catalog))
    .sort((a, b) => b.score - a.score);
}


  export function matchEscoSkills(occ: EscoOccupation, skills: Skill[]): string[] {
    const titles = [...occ.essentialSkills, ...occ.optionalSkills];
    return skills
      .filter((s) => titles.some((t) => containsWord(t, s.name)))
      .map((s) => s.name);
  }
export function toSelection(match: MatchResult): CareerSelection {
  return {
    careerId: match.career.id,
    careerName: match.career.title,
    matchPercentage: match.score,
    matchedSkills: match.gaps.filter((g) => g.status === 'mastered'),
    missingSkills: match.gaps.filter((g) => g.status !== 'mastered'),
  };


  // Tes compétences retrouvées dans les compétences ESCO d'un métier

}
