import { Career } from "./career.model";
import { SkillGap } from "./skill-gap.model";
export interface MatchResult {
  career: Career;
  score: number; // 0-100
  skillScore: number;
  interestMatch: boolean;
  gaps: SkillGap[];
}
