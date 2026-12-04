import { Injectable, inject } from '@angular/core';
import {
  ResourceCategory,
  Roadmap,
  RoadmapLesson,
  RoadmapSkill,
  RoadmapSkillStatus,
} from '../models/roadmap.model';
import { StorageService } from './storage.service';

export interface SkillActivity {
  id: string;
  category: ResourceCategory;
  title: string;
  url?: string;
  source?: string;
  meta?: string;
  description?: string;
  completed: boolean;
}

export interface RoadmapProgressSummary {
  totalSkills: number;
  completedSkills: number;
  inProgressSkills: number;
  notStartedSkills: number;
  totalLessons: number;
  completedLessons: number;
  totalActivities: number;
  completedActivities: number;
  overallProgress: number;
}

// Stored per roadmapId -> skillId -> "category:activityId" -> boolean
type StoredProgressMap = Record<string, Record<string, Record<string, boolean>>>;

const PROGRESS_STORAGE_KEY = 'pathfinder_track_progress';

@Injectable({
  providedIn: 'root',
})
export class ProgressService {
  private storage = inject(StorageService);

  private activityKey(category: ResourceCategory, activityId: string): string {
    return `${category}:${activityId}`;
  }

  private readStore(): StoredProgressMap {
    const data = this.storage.get<StoredProgressMap>(PROGRESS_STORAGE_KEY);
    return data && typeof data === 'object' ? data : {};
  }

  private writeStore(store: StoredProgressMap): void {
    this.storage.set(PROGRESS_STORAGE_KEY, store);
  }

  /** Collect all trackable activities for a skill (lessons, courses, projects, books, certifications). */
  getSkillActivities(skill: RoadmapSkill): SkillActivity[] {
    const lessons: SkillActivity[] = (skill.lessons ?? []).map((l) => ({
      id: l.id,
      category: 'lessons',
      title: l.title,
      url: l.url,
      source: l.source,
      description: l.description,
      completed: !!l.completed,
    }));

    const courses: SkillActivity[] = (skill.courses ?? []).map((c) => ({
      id: c.id,
      category: 'courses',
      title: c.title,
      url: c.url,
      source: c.source,
      meta: c.meta,
      description: c.description,
      completed: !!c.completed,
    }));

    const projects: SkillActivity[] = (skill.projects ?? []).map((p) => ({
      id: p.id,
      category: 'projects',
      title: p.title,
      url: p.url,
      source: p.source,
      meta: p.meta,
      description: p.description,
      completed: !!p.completed,
    }));

    const books: SkillActivity[] = (skill.books ?? []).map((b) => ({
      id: b.id,
      category: 'books',
      title: b.title,
      url: b.url,
      source: b.source,
      meta: b.meta ?? b.authorOrOwner,
      description: b.description,
      completed: !!b.completed,
    }));

    const certifications: SkillActivity[] = (skill.certifications ?? []).map((cert) => ({
      id: cert.id,
      category: 'certifications',
      title: cert.title,
      url: cert.url,
      source: cert.source,
      meta: cert.meta ?? cert.provider,
      description: cert.description,
      completed: !!cert.completed,
    }));

    return [...lessons, ...courses, ...projects, ...books, ...certifications];
  }

  /** Return completed and total activity counts for a skill. */
  getSkillActivityCounts(skill: RoadmapSkill): { total: number; completed: number } {
    const activities = this.getSkillActivities(skill);
    const completed = activities.filter((a) => a.completed).length;
    return { total: activities.length, completed };
  }

  /**
   * Calculate skill completion percentage:
   * (Nombre d'activités terminées / Nombre total d'activités) × 100
   */
  calculateSkillProgress(skillOrLessons: RoadmapSkill | RoadmapLesson[]): number {
    if (Array.isArray(skillOrLessons)) {
      if (!skillOrLessons.length) return 0;
      const completed = skillOrLessons.filter((l) => l.completed).length;
      return Math.round((completed / skillOrLessons.length) * 100);
    }

    const { total, completed } = this.getSkillActivityCounts(skillOrLessons);
    if (!total) return 0;
    return Math.round((completed / total) * 100);
  }

  /** Determine skill status from its progress and total activities. */
  computeSkillStatus(
    progress: number,
    totalOrLessons: number | RoadmapLesson[],
  ): RoadmapSkillStatus {
    const total = Array.isArray(totalOrLessons)
      ? totalOrLessons.length
      : totalOrLessons;
    if (!total || progress <= 0) return 'not_started';
    if (progress >= 100) return 'completed';
    return 'in_progress';
  }

  /**
   * Calculate overall roadmap progress:
   * (Nombre total d'activités terminées / Nombre total d'activités de la roadmap) × 100
   */
  calculateRoadmapProgress(skills: RoadmapSkill[]): number {
    const learningSkills = skills.filter((skill) => !skill.mastered);
    if (!learningSkills.length) return 100;

    let totalActivities = 0;
    let completedActivities = 0;

    for (const skill of learningSkills) {
      const counts = this.getSkillActivityCounts(skill);
      totalActivities += counts.total;
      completedActivities += counts.completed;
    }

    if (totalActivities === 0) return 0;
    return Math.round((completedActivities / totalActivities) * 100);
  }

  /** Calculate global progress across all saved roadmaps. */
  calculateGlobalProgress(roadmaps: Roadmap[]): number {
    if (!roadmaps.length) return 0;
    const total = roadmaps.reduce((sum, r) => sum + r.progress, 0);
    return Math.round(total / roadmaps.length);
  }

  /** Return human-readable status label matching the UI specification. */
  statusLabel(status: RoadmapSkillStatus): string {
    switch (status) {
      case 'completed':
        return 'Completed';
      case 'in_progress':
        return 'In Progress';
      default:
        return 'Not Started';
    }
  }

  /** Recompute progress and status fields for a skill after an activity toggle or update. */
  recalculateSkill(skill: RoadmapSkill): RoadmapSkill {
    const { total } = this.getSkillActivityCounts(skill);
    const progress = this.calculateSkillProgress(skill);
    const status = this.computeSkillStatus(progress, total);
    return {
      ...skill,
      progress,
      status,
    };
  }

  /** Persist a single activity completion flag scoped to (roadmapId, skillId). */
  saveActivityState(
    roadmapId: string,
    skillId: string,
    category: ResourceCategory,
    activityId: string,
    completed: boolean,
  ): void {
    const store = this.readStore();
    const roadmapProgress = { ...(store[roadmapId] ?? {}) };
    const skillProgress = { ...(roadmapProgress[skillId] ?? {}) };
    const key = this.activityKey(category, activityId);

    if (completed) {
      skillProgress[key] = true;
    } else {
      delete skillProgress[key];
    }

    if (Object.keys(skillProgress).length > 0) {
      roadmapProgress[skillId] = skillProgress;
    } else {
      delete roadmapProgress[skillId];
    }

    if (Object.keys(roadmapProgress).length > 0) {
      store[roadmapId] = roadmapProgress;
    } else {
      delete store[roadmapId];
    }

    this.writeStore(store);
  }

  /** Synchronize all activity completion states of a roadmap into the scoped progress store. */
  syncRoadmapToStore(roadmap: Roadmap): void {
    const store = this.readStore();
    const roadmapEntry: Record<string, Record<string, boolean>> = {};

    for (const skill of roadmap.skills ?? []) {
      const skillEntry: Record<string, boolean> = {};
      for (const act of this.getSkillActivities(skill)) {
        if (act.completed) {
          skillEntry[this.activityKey(act.category, act.id)] = true;
        }
      }
      if (Object.keys(skillEntry).length > 0) {
        roadmapEntry[skill.id] = skillEntry;
      }
    }

    if (Object.keys(roadmapEntry).length > 0) {
      store[roadmap.id] = roadmapEntry;
    } else {
      delete store[roadmap.id];
    }

    this.writeStore(store);
  }

  /** Restore stored completion states scoped to this roadmapId and skillId, then recalculate. */
  applyStoredProgress(roadmap: Roadmap): Roadmap {
    const store = this.readStore();
    const roadmapProgress = store[roadmap.id];

    const skills = (roadmap.skills ?? []).map((skill) => {
      const skillProgress = roadmapProgress?.[skill.id];
      const lessons = (skill.lessons ?? []).map((l) => ({
        ...l,
        completed: skillProgress
          ? !!(skillProgress[this.activityKey('lessons', l.id)] ?? l.completed)
          : !!l.completed,
      }));
      const courses = (skill.courses ?? []).map((c) => ({
        ...c,
        completed: skillProgress
          ? !!(skillProgress[this.activityKey('courses', c.id)] ?? c.completed)
          : !!c.completed,
      }));
      const projects = (skill.projects ?? []).map((p) => ({
        ...p,
        completed: skillProgress
          ? !!(skillProgress[this.activityKey('projects', p.id)] ?? p.completed)
          : !!p.completed,
      }));
      const books = (skill.books ?? []).map((b) => ({
        ...b,
        completed: skillProgress
          ? !!(skillProgress[this.activityKey('books', b.id)] ?? b.completed)
          : !!b.completed,
      }));
      const certifications = (skill.certifications ?? []).map((cert) => ({
        ...cert,
        completed: skillProgress
          ? !!(skillProgress[this.activityKey('certifications', cert.id)] ?? cert.completed)
          : !!cert.completed,
      }));

      return this.recalculateSkill({
        ...skill,
        lessons,
        courses,
        projects,
        books,
        certifications,
      });
    });

    return {
      ...roadmap,
      skills,
      progress: this.calculateRoadmapProgress(skills),
    };
  }

  /** Remove all saved progress associated with a deleted roadmap. */
  removeRoadmapProgress(roadmapId: string): void {
    const store = this.readStore();
    if (roadmapId in store) {
      delete store[roadmapId];
      if (Object.keys(store).length === 0) {
        this.storage.remove(PROGRESS_STORAGE_KEY);
      } else {
        this.writeStore(store);
      }
    }
  }

  /** Aggregate detailed progress metrics for a single roadmap. */
  getRoadmapSummary(roadmap: Roadmap): RoadmapProgressSummary {
    const skills = roadmap.skills ?? [];
    const completedSkills = skills.filter((s) => s.status === 'completed').length;
    const inProgressSkills = skills.filter((s) => s.status === 'in_progress').length;
    const notStartedSkills = skills.filter((s) => s.status === 'not_started').length;
    const totalLessons = skills.reduce((sum, s) => sum + (s.lessons?.length ?? 0), 0);
    const completedLessons = skills.reduce(
      (sum, s) => sum + (s.lessons?.filter((l) => l.completed).length ?? 0),
      0,
    );

    let totalActivities = 0;
    let completedActivities = 0;
    for (const skill of skills) {
      const counts = this.getSkillActivityCounts(skill);
      totalActivities += counts.total;
      completedActivities += counts.completed;
    }

    return {
      totalSkills: skills.length,
      completedSkills,
      inProgressSkills,
      notStartedSkills,
      totalLessons,
      completedLessons,
      totalActivities,
      completedActivities,
      overallProgress: this.calculateRoadmapProgress(skills),
    };
  }
}
