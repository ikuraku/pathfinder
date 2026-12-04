export type {
  LearningResourceItem,
  ResourceCategory,
  ResourceSourceStatus,
  RoadmapLesson,
  RoadmapSkill,
  RoadmapSkillStatus,
} from './roadmap-skill.model';
import { RoadmapSkill } from './roadmap-skill.model';

export interface Roadmap {
  id: string;
  careerId: string;
  careerName: string;
  careerDomain?: string;
  careerDescription?: string;
  escoOccupationUri?: string;
  matchPercentage: number;
  progress: number;
  createdAt: string;
  updatedAt?: string;
  excludedMasteredSkills?: string[];
  skills: RoadmapSkill[];
}
