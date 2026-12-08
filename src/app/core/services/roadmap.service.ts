import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Observable,
  forkJoin,
  from,
  map,
  mergeMap,
  of,
  switchMap,
  toArray,
} from 'rxjs';
import { CareerSelection } from '../models/career-selection.model';
import {
  ResourceCategory,
  Roadmap,
  RoadmapSkill,
} from '../models/roadmap.model';
import { SkillGap } from '../models/skill-gap.model';
import { CatalogSkill, Skill } from '../models/skill.model';
import { resolveSkillId } from '../utils/matching.util';
import { CareerService, EscoOccupation } from './career.service';
import { DataCatalogService } from './data-catalog.service';
import { LearningResourcesService, SkillResourcesBundle } from './learning-resources.service';
import { ProgressService } from './progress.service';
import { SkillService } from './skill.service';
import { StorageService } from './storage.service';

@Injectable({
  providedIn: 'root',
})
export class RoadmapService {
  private readonly STORAGE_KEY = 'pathfinder_roadmaps';

  private storage = inject(StorageService);
  private progressService = inject(ProgressService);
  private careerService = inject(CareerService);
  private dataCatalog = inject(DataCatalogService);
  private skillService = inject(SkillService);
  private learningResources = inject(LearningResourcesService);

  private roadmapsSignal = signal<Roadmap[]>(this.loadRoadmaps());

  // Liste de toutes les roadmaps
  roadmaps = this.roadmapsSignal.asReadonly();

  // Nombre total de roadmaps
  totalRoadmaps = computed(() => this.roadmapsSignal().length);

  // Progression globale de toutes les roadmaps
  globalProgress = computed(() =>
    this.progressService.calculateGlobalProgress(this.roadmapsSignal()),
  );

  private loadRoadmaps(): Roadmap[] {
    const data = this.storage.get<Roadmap[]>(this.STORAGE_KEY);
    if (!Array.isArray(data)) return [];
    return data.map((r) => this.normalizeRoadmap(r));
  }

  private saveRoadmaps(): void {
    this.storage.set(this.STORAGE_KEY, this.roadmapsSignal());
  }

  private normalizeRoadmap(raw: Roadmap): Roadmap {
    const skills = (raw.skills ?? [])
      .filter((s) => !s.mastered)
      .map((skill) => {
        const lessons = (skill.lessons ?? []).map((l, idx) => ({
          ...l,
          stepOrder: l.stepOrder ?? idx + 1,
          completed: !!l.completed,
        }));
        return {
          ...skill,
          lessons,
          courses: (skill.courses ?? []).map((c) => ({ ...c, completed: !!c.completed })),
          certifications: (skill.certifications ?? []).map((cert) => ({
            ...cert,
            completed: !!cert.completed,
          })),
          projects: (skill.projects ?? []).map((p) => ({ ...p, completed: !!p.completed })),
          books: (skill.books ?? []).map((b) => ({ ...b, completed: !!b.completed })),
          resourceStatuses: skill.resourceStatuses ?? [],
        };
      });

    return this.progressService.applyStoredProgress({
      ...raw,
      skills,
    });
  }

  // Récupérer toutes les roadmaps
  getRoadmaps(): Roadmap[] {
    return this.roadmapsSignal();
  }

  // Récupérer une roadmap par son ID
  getRoadmapById(id: string): Roadmap | undefined {
    return this.roadmapsSignal().find((r) => r.id === id);
  }

  // Récupérer une roadmap par careerId
  getRoadmapByCareerId(careerId: string): Roadmap | undefined {
    return this.roadmapsSignal().find((r) => r.careerId === careerId);
  }

  // Ajouter une nouvelle roadmap
  addRoadmap(roadmap: Roadmap): Roadmap {
    const existing = this.roadmapsSignal().find((r) => r.careerId === roadmap.careerId);
    if (existing) {
      return existing;
    }

    const normalized = this.normalizeRoadmap(roadmap);
    this.roadmapsSignal.update((list) => [...list, normalized]);
    this.saveRoadmaps();
    return normalized;
  }

  // Supprimer une roadmap et ses données de progression associées
  deleteRoadmap(id: string): void {
    this.roadmapsSignal.update((list) => list.filter((roadmap) => roadmap.id !== id));
    this.progressService.removeRoadmapProgress(id);
    this.saveRoadmaps();
  }

  // Mettre à jour une roadmap
  updateRoadmap(updatedRoadmap: Roadmap): void {
    const normalized = this.normalizeRoadmap(updatedRoadmap);
    this.roadmapsSignal.update((list) =>
      list.map((roadmap) => (roadmap.id === normalized.id ? normalized : roadmap)),
    );
    this.saveRoadmaps();
  }

  /**
   * Generate (or update) a personalized roadmap for the chosen CareerSelection.
   * Automatically ignores skills that are already 100% mastered and fetches
   * real learning resources from external APIs for each remaining skill.
   */
  generateRoadmapForSelection(
    selection: CareerSelection,
    forceRefresh = false,
  ): Observable<Roadmap> {
    const existing = this.getRoadmapByCareerId(selection.careerId);

    return forkJoin({
      careers: this.dataCatalog.getCareers(),
      skillCatalog: this.dataCatalog.getSkillCatalog(),
    }).pipe(
      switchMap(({ careers, skillCatalog }) => {
        const catalogCareer = careers.find((c) => c.id === selection.careerId);

        const escoOccupation$: Observable<EscoOccupation | null> = catalogCareer
          ? this.careerService.getEscoForCareer(catalogCareer)
          : selection.careerId.startsWith('http')
            ? this.careerService.getOccupation(selection.careerId)
            : of(null);

        const { remainingGaps, excludedNames } = this.partitionSkillsByMastery(
          selection,
          this.skillService.snapshot,
          skillCatalog,
        );

        return escoOccupation$.pipe(
          switchMap((escoOcc) => {
            if (!remainingGaps.length) {
              const emptyRoadmap = this.buildRoadmapObject(
                selection,
                catalogCareer?.domain,
                escoOcc?.description ?? catalogCareer?.description,
                escoOcc?.uri ?? (selection.careerId.startsWith('http') ? selection.careerId : undefined),
                excludedNames,
                [],
                existing,
              );
              this.upsertRoadmap(emptyRoadmap);
              return of(emptyRoadmap);
            }

            const careerDomain = catalogCareer?.domain ?? '';
            const existingSkillsMap = new Map(
              (existing?.skills ?? []).map((s) => [s.id, s]),
            );

            return from(remainingGaps).pipe(
              mergeMap((gap) => {
                const existingSkill = existingSkillsMap.get(gap.skillId);
                const hasHealthyResources =
                  !!existingSkill?.resourcesLoaded &&
                  !(existingSkill.resourceStatuses ?? []).some((st) => st.status === 'error');

                if (!forceRefresh && existingSkill && hasHealthyResources) {
                  return of(this.syncExistingSkillLevel(existingSkill, gap));
                }

                return this.learningResources
                  .fetchResourcesForSkill(
                    gap.name,
                    selection.careerName,
                    careerDomain,
                    forceRefresh,
                  )
                  .pipe(
                    map((bundle) =>
                      this.buildRoadmapSkill(gap, bundle, existingSkill),
                    ),
                  );
              }, 2),
              toArray(),
              map((builtSkills) => {
                // Preserve the original skill order from remainingGaps
                const orderMap = new Map(remainingGaps.map((g, index) => [g.skillId, index]));
                const orderedSkills = [...builtSkills].sort(
                  (a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0),
                );

                const roadmap = this.buildRoadmapObject(
                  selection,
                  careerDomain,
                  escoOcc?.description ?? catalogCareer?.description,
                  escoOcc?.uri ?? (selection.careerId.startsWith('http') ? selection.careerId : undefined),
                  excludedNames,
                  orderedSkills,
                  existing,
                );
                this.upsertRoadmap(roadmap);
                return roadmap;
              }),
            );
          }),
        );
      }),
    );
  }

  /** Retry fetching external API resources for a single skill inside a roadmap. */
  refreshSkillResources(roadmapId: string, skillId: string): Observable<Roadmap | undefined> {
    const roadmap = this.getRoadmapById(roadmapId);
    if (!roadmap) return of(undefined);

    const targetSkill = roadmap.skills.find((s) => s.id === skillId);
    if (!targetSkill) return of(roadmap);

    return this.learningResources
      .fetchResourcesForSkill(
        targetSkill.name,
        roadmap.careerName,
        roadmap.careerDomain ?? '',
        true,
      )
      .pipe(
        map((bundle) => {
          const gap: SkillGap = {
            skillId: targetSkill.id,
            name: targetSkill.name,
            current: targetSkill.currentLevel,
            required: targetSkill.targetLevel as 1 | 2 | 3 | 4,
            status: targetSkill.currentLevel > 0 ? 'improve' : 'missing',
          };
          const refreshedSkill = this.buildRoadmapSkill(gap, bundle, targetSkill);
          const updatedSkills = roadmap.skills.map((s) =>
            s.id === skillId ? refreshedSkill : s,
          );
          const updatedRoadmap: Roadmap = {
            ...roadmap,
            skills: updatedSkills,
            progress: this.progressService.calculateRoadmapProgress(updatedSkills),
            updatedAt: new Date().toISOString(),
          };
          this.updateRoadmap(updatedRoadmap);
          return this.getRoadmapById(roadmapId);
        }),
      );
  }

  // Marquer une leçon comme terminée ou non terminée
  toggleLesson(roadmapId: string, skillId: string, lessonId: string): void {
    this.toggleActivity(roadmapId, skillId, 'lessons', lessonId);
  }

  // Marquer n'importe quelle activité (leçon, cours, projet, livre, certification) comme terminée ou non
  toggleActivity(
    roadmapId: string,
    skillId: string,
    category: ResourceCategory,
    activityId: string,
  ): void {
    let nextCompletedState = false;
    let changed = false;

    this.roadmapsSignal.update((roadmaps) =>
      roadmaps.map((roadmap) => {
        if (roadmap.id !== roadmapId) return roadmap;

        const updatedSkills = roadmap.skills.map((skill) => {
          if (skill.id !== skillId) return skill;

          const toggleItem = <T extends { id: string; completed?: boolean }>(items: T[]): T[] =>
            items.map((item) => {
              if (item.id !== activityId) return item;
              nextCompletedState = !item.completed;
              changed = true;
              return { ...item, completed: nextCompletedState };
            });

          const updatedSkill: RoadmapSkill = {
            ...skill,
            lessons: category === 'lessons' ? toggleItem(skill.lessons) : skill.lessons,
            courses: category === 'courses' ? toggleItem(skill.courses) : skill.courses,
            projects: category === 'projects' ? toggleItem(skill.projects) : skill.projects,
            books: category === 'books' ? toggleItem(skill.books) : skill.books,
            certifications:
              category === 'certifications'
                ? toggleItem(skill.certifications)
                : skill.certifications,
          };

          return this.progressService.recalculateSkill(updatedSkill);
        });

        return {
          ...roadmap,
          skills: updatedSkills,
          progress: this.progressService.calculateRoadmapProgress(updatedSkills),
          updatedAt: new Date().toISOString(),
        };
      }),
    );

    if (changed) {
      this.progressService.saveActivityState(
        roadmapId,
        skillId,
        category,
        activityId,
        nextCompletedState,
      );
      this.saveRoadmaps();
    }
  }

  /**
   * Filter out 100%-mastered skills (from CareerSelection matchedSkills and live SkillService state).
   */
  private partitionSkillsByMastery(
    selection: CareerSelection,
    userSkills: Skill[],
    skillCatalog: CatalogSkill[] = [],
  ): { remainingGaps: SkillGap[]; excludedNames: string[] } {
    const byId = new Map<string, Skill>();
    const byName = new Map<string, Skill>();

    for (const s of userSkills) {
      byId.set(resolveSkillId(s, skillCatalog), s);
      byName.set(s.name.trim().toLowerCase(), s);
    }

    const excludedNames: string[] = selection.matchedSkills.map((g) => g.name);
    const remainingGaps: SkillGap[] = [];

    for (const gap of selection.missingSkills) {
      const userSkill = byId.get(gap.skillId) ?? byName.get(gap.name.trim().toLowerCase());
      const effectiveLevel = userSkill ? userSkill.level : gap.current;
      const isMastered100 =
        gap.status === 'mastered' ||
        userSkill?.score === 100 ||
        effectiveLevel >= 4 ||
        effectiveLevel >= gap.required;

      if (isMastered100) {
        if (!excludedNames.includes(gap.name)) {
          excludedNames.push(gap.name);
        }
        continue;
      }

      remainingGaps.push({
        ...gap,
        current: effectiveLevel,
        status: effectiveLevel > 0 ? 'improve' : 'missing',
      });
    }

    return { remainingGaps, excludedNames };
  }

  private buildRoadmapSkill(
    gap: SkillGap,
    bundle: SkillResourcesBundle,
    previousSkill?: RoadmapSkill,
  ): RoadmapSkill {
    const completedLessons = new Set(
      (previousSkill?.lessons ?? []).filter((l) => l.completed).map((l) => l.id),
    );
    const completedCourses = new Set(
      (previousSkill?.courses ?? []).filter((c) => c.completed).map((c) => c.id),
    );
    const completedProjects = new Set(
      (previousSkill?.projects ?? []).filter((p) => p.completed).map((p) => p.id),
    );
    const completedBooks = new Set(
      (previousSkill?.books ?? []).filter((b) => b.completed).map((b) => b.id),
    );
    const completedCerts = new Set(
      (previousSkill?.certifications ?? []).filter((c) => c.completed).map((c) => c.id),
    );

    const lessons = bundle.lessons.map((lesson, idx) => ({
      ...lesson,
      stepOrder: lesson.stepOrder ?? idx + 1,
      completed: completedLessons.has(lesson.id),
    }));

    const courses = bundle.courses.map((c) => ({ ...c, completed: completedCourses.has(c.id) }));
    const projects = bundle.projects.map((p) => ({ ...p, completed: completedProjects.has(p.id) }));
    const books = bundle.books.map((b) => ({ ...b, completed: completedBooks.has(b.id) }));
    const certifications = bundle.certifications.map((c) => ({
      ...c,
      completed: completedCerts.has(c.id),
    }));

    return this.progressService.recalculateSkill({
      id: gap.skillId,
      name: gap.name,
      currentLevel: gap.current,
      targetLevel: gap.required,
      progress: 0,
      status: 'not_started',
      mastered: false,
      escoUri: bundle.escoDetail?.uri,
      escoDescription: bundle.escoDetail?.description ?? undefined,
      relatedOccupations: bundle.escoDetail?.relatedOccupations,
      broaderSkills: bundle.escoDetail?.broaderSkills,
      lessons,
      courses,
      certifications,
      projects,
      books,
      resourceStatuses: bundle.statuses,
      resourcesLoaded: true,
    });
  }

  private syncExistingSkillLevel(skill: RoadmapSkill, gap: SkillGap): RoadmapSkill {
    return this.progressService.recalculateSkill({
      ...skill,
      currentLevel: gap.current,
      targetLevel: gap.required,
      mastered: false,
    });
  }

  private buildRoadmapObject(
    selection: CareerSelection,
    careerDomain: string | undefined,
    careerDescription: string | undefined,
    escoOccupationUri: string | undefined,
    excludedMasteredSkills: string[],
    skills: RoadmapSkill[],
    existing?: Roadmap,
  ): Roadmap {
    const now = new Date().toISOString();
    return {
      id: existing?.id ?? crypto.randomUUID(),
      careerId: selection.careerId,
      careerName: selection.careerName,
      careerDomain,
      careerDescription,
      escoOccupationUri,
      matchPercentage: selection.matchPercentage,
      progress: this.progressService.calculateRoadmapProgress(skills),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      excludedMasteredSkills,
      skills,
    };
  }

  private upsertRoadmap(roadmap: Roadmap): void {
    const synced = this.progressService.applyStoredProgress(roadmap);
    this.progressService.syncRoadmapToStore(synced);
    const exists = this.roadmapsSignal().some((r) => r.id === synced.id);
    if (exists) {
      this.roadmapsSignal.update((list) =>
        list.map((item) => (item.id === synced.id ? synced : item)),
      );
    } else {
      this.roadmapsSignal.update((list) => [...list, synced]);
    }
    this.saveRoadmaps();
  }
}
