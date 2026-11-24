import { SkillLevel } from "./skill.model";
export interface RequiredSkill {
  skillId: string; 
  name: string;
  level: SkillLevel;
  weight: 1 | 2 | 3;
}
