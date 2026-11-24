import { SkillLevel } from "./skill.model";
export type GapStatus = 'mastered' | 'improve' | 'missing';
export interface SkillGap {
  skillId: string;
  name: string;
  required: SkillLevel;
  current: number; // 0 = pas de compétence
  status: GapStatus;
}
