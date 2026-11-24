export interface EscoMatch {
  uri: string;
  title: string;
  description: string | null;
  score: number;             // 0-100, indicatif
  matchedSkills: string[];   // tes compétences retrouvées chez ESCO
  missingSkills: string[];   // compétences essentielles ESCO non retrouvées
  interestMatch: boolean;
}
