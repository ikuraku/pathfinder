export type RoadmapSkillStatus = 'not_started' | 'in_progress' | 'completed';

export type ResourceCategory =
  | 'lessons'
  | 'courses'
  | 'certifications'
  | 'projects'
  | 'books';

export interface LearningResourceItem {
  id: string;
  title: string;
  url: string;
  source: string;
  description?: string;
  authorOrOwner?: string;
  meta?: string;
  coverUrl?: string;
  provider?: string;
  completed?: boolean;
}

export interface ResourceSourceStatus {
  category: ResourceCategory;
  source: string;
  status: 'ok' | 'empty' | 'error';
  message?: string;
}

export interface RoadmapLesson {
  id: string;
  title: string;
  type: 'lesson' | 'course' | 'video' | 'documentation' | 'project' | 'book';
  description?: string;
  source?: string;
  url?: string;
  stepOrder?: number;
  completed: boolean;
}

export interface RoadmapSkill {
  id: string;
  name: string;
  currentLevel: number;
  targetLevel: number;
  progress: number;
  status: RoadmapSkillStatus;
  mastered: boolean;
  escoUri?: string;
  escoDescription?: string;
  relatedOccupations?: string[];
  broaderSkills?: string[];
  lessons: RoadmapLesson[];
  courses: LearningResourceItem[];
  certifications: LearningResourceItem[];
  projects: LearningResourceItem[];
  books: LearningResourceItem[];
  resourceStatuses?: ResourceSourceStatus[];
  resourcesLoaded?: boolean;
}
