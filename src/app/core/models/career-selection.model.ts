import {SkillGap} from './skill-gap.model';


export interface CareerSelection {
  careerId: string;
  careerName: string;
  matchedSkills: SkillGap[];
  missingSkills: SkillGap[]; // status 'improve' ou 'missing'
  matchPercentage: number;
}
