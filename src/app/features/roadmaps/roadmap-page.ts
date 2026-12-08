import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ResourceCategory,
  ResourceSourceStatus,
  Roadmap,
  RoadmapSkill,
  RoadmapSkillStatus,
} from '../../core/models/roadmap.model';
import { CatalogSkill } from '../../core/models/skill.model';
import { CareerSelectionService } from '../../core/services/career-selection.service';
import { DataCatalogService } from '../../core/services/data-catalog.service';
import { ProgressService } from '../../core/services/progress.service';
import { RoadmapService } from '../../core/services/roadmap.service';
import { SettingsService } from '../../core/services/settings.service';
import { SkillLogo } from '../../shared/components/skill-logo/skill-logo';

const LEVEL_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Beginner',
  2: 'Intermediate',
  3: 'Advanced',
  4: 'Expert',
};

@Component({
  selector: 'app-roadmap-page',
  standalone: true,
  imports: [CommonModule, RouterLink, SkillLogo],
  templateUrl: './roadmap-page.html',
  styleUrl: './roadmap-page.css',
})
export class RoadmapPage implements OnInit {
  private roadmapService = inject(RoadmapService);
  private progressService = inject(ProgressService);
  private selectionService = inject(CareerSelectionService);
  private dataCatalog = inject(DataCatalogService);
  private settingsService = inject(SettingsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  private readonly fromCareerExplorer = Boolean(
    this.router.currentNavigation()?.extras.state?.['fromCareerExplorer'] ??
      (typeof history !== 'undefined' ? history.state?.fromCareerExplorer : false),
  );

  roadmaps = this.roadmapService.roadmaps;
  loading = signal(false);
  generationError = signal<string | null>(null);
  activeRoadmapId = signal<string | null>(null);
  expandedSkillIds = signal<Set<string>>(new Set());
  activeTabBySkill = signal<Record<string, ResourceCategory>>({});
  retryingSkillId = signal<string | null>(null);

  activeSelection = signal(this.selectionService.snapshot);

  activeRoadmap = computed<Roadmap | null>(() => {
    const id = this.activeRoadmapId();
    if (!id) return null;
    return this.roadmaps().find((r) => r.id === id) ?? null;
  });

  activeSummary = computed(() => {
    const roadmap = this.activeRoadmap();
    return roadmap ? this.progressService.getRoadmapSummary(roadmap) : null;
  });

  // Nombre total de compétences à apprendre
  totalSkills = computed(() =>
    this.roadmaps().reduce(
      (sum, roadmap) => sum + roadmap.skills.filter((skill) => !skill.mastered).length,
      0,
    ),
  );

  // Nombre de compétences complétées
  completedSkills = computed(() =>
    this.roadmaps().reduce(
      (sum, roadmap) =>
        sum + roadmap.skills.filter((skill) => skill.status === 'completed').length,
      0,
    ),
  );

  // Progression globale basée sur les roadmaps
  overallProgress = computed(() => this.roadmapService.globalProgress());

  readonly resourceTabs: { key: ResourceCategory; label: string }[] = [
    { key: 'lessons', label: 'Lessons' },
    { key: 'courses', label: 'Online Courses' },
    { key: 'projects', label: 'Practical Projects' },
    { key: 'books', label: 'Books' },
    { key: 'certifications', label: 'Certifications' },
  ];

  ngOnInit(): void {
    this.selectionService.selection$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((selection) => this.activeSelection.set(selection));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const routeId = params.get('id');
      if (routeId) {
        this.activeRoadmapId.set(routeId);
        const found = this.roadmapService.getRoadmapById(routeId);
        if (found) {
          this.autoExpandFirstSkill(found);
        }
        return;
      }

      const selection = this.selectionService.snapshot;
      if (selection && (this.fromCareerExplorer || !this.roadmapService.getRoadmapByCareerId(selection.careerId))) {
        this.generateForSelectedCareer(false);
      } else {
        this.activeRoadmapId.set(null);
      }
    });
  }

  generateForSelectedCareer(forceRefresh = false): void {
    const selection = this.selectionService.snapshot;
    if (!selection) return;

    this.loading.set(true);
    this.generationError.set(null);

    this.roadmapService
      .generateRoadmapForSelection(selection, forceRefresh)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (roadmap) => {
          this.activeRoadmapId.set(roadmap.id);
          this.autoExpandFirstSkill(roadmap);
          this.loading.set(false);
        },
        error: () => {
          this.generationError.set(
            'Unable to generate the roadmap right now. Please try again.',
          );
          this.loading.set(false);
        },
      });
  }

  // Ouvrir le détail d'une roadmap
  openRoadmap(id: string): void {
    this.router.navigate(['/roadmaps', id]);
  }

  backToList(): void {
    this.activeRoadmapId.set(null);
    this.router.navigate(['/roadmaps']);
  }

  // Supprimer une roadmap
  deleteRoadmap(id: string): void {
    const confirmed = confirm('Are you sure you want to delete this roadmap?');
    if (!confirmed) return;

    this.roadmapService.deleteRoadmap(id);
    if (this.activeRoadmapId() === id) {
      this.backToList();
    }
  }

  toggleSkill(skillId: string): void {
    this.expandedSkillIds.update((set) => {
      const next = new Set(set);
      if (next.has(skillId)) {
        next.delete(skillId);
      } else {
        next.add(skillId);
      }
      return next;
    });
  }

  isExpanded(skillId: string): boolean {
    return this.expandedSkillIds().has(skillId);
  }

  activeTab(skillId: string): ResourceCategory {
    return this.activeTabBySkill()[skillId] ?? 'lessons';
  }

  setTab(skillId: string, tab: ResourceCategory): void {
    this.activeTabBySkill.update((current) => ({ ...current, [skillId]: tab }));
  }

  toggleLesson(roadmapId: string, skillId: string, lessonId: string): void {
    this.roadmapService.toggleLesson(roadmapId, skillId, lessonId);
  }

  retrySkillResources(roadmapId: string, skillId: string): void {
    this.retryingSkillId.set(skillId);
    this.roadmapService
      .refreshSkillResources(roadmapId, skillId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.retryingSkillId.set(null),
        error: () => this.retryingSkillId.set(null),
      });
  }

  refreshCurrentRoadmap(roadmap: Roadmap): void {
    const selection = this.selectionService.snapshot;
    if (selection && selection.careerId === roadmap.careerId) {
      this.generateForSelectedCareer(true);
      return;
    }

    this.loading.set(true);
    this.roadmapService
      .generateRoadmapForSelection(
        {
          careerId: roadmap.careerId,
          careerName: roadmap.careerName,
          matchPercentage: roadmap.matchPercentage,
          matchedSkills: [],
          missingSkills: roadmap.skills.map((s) => ({
            skillId: s.id,
            name: s.name,
            current: s.currentLevel,
            required: (s.targetLevel || 3) as 1 | 2 | 3 | 4,
            status: s.currentLevel > 0 ? 'improve' : 'missing',
          })),
        },
        true,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.activeRoadmapId.set(updated.id);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  private skillCatalog = toSignal(this.dataCatalog.getSkillCatalog(), {
    initialValue: [] as CatalogSkill[],
  });

  catalogEntry(skill: RoadmapSkill): CatalogSkill | undefined {
    const lower = skill.name.trim().toLowerCase();
    return this.skillCatalog().find(
      (c) => c.id === skill.id || c.name.toLowerCase() === lower,
    );
  }

  completedSkillsCount(roadmap: Roadmap): number {
    return roadmap.skills.filter((s) => s.status === 'completed').length;
  }

  statusLabel(status: RoadmapSkillStatus): string {
    return this.progressService.statusLabel(status);
  }

  statusBadgeClass(status: RoadmapSkillStatus): string {
    switch (status) {
      case 'completed':
        return 'bg-green-50 text-green-700 ring-1 ring-green-200';
      case 'in_progress':
        return 'bg-pf-yellow-light text-amber-800 ring-1 ring-amber-200';
      default:
        return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200';
    }
  }

  levelLabel(level: number): string {
    return LEVEL_LABELS[level] ?? `Level ${level}`;
  }

  tabCount(skill: RoadmapSkill, key: ResourceCategory): number {
    switch (key) {
      case 'lessons':
        return skill.lessons.length;
      case 'courses':
        return skill.courses.length;
      case 'projects':
        return skill.projects.length;
      case 'books':
        return skill.books.length;
      case 'certifications':
        return skill.certifications.length;
    }
  }

  statusForCategory(
    skill: RoadmapSkill,
    category: ResourceCategory,
  ): ResourceSourceStatus | undefined {
    return (skill.resourceStatuses ?? []).find(
      (st) => st.category === category && st.status !== 'ok',
    );
  }

  hasAnyApiWarning(skill: RoadmapSkill): boolean {
    return (skill.resourceStatuses ?? []).some((st) => st.status === 'error');
  }

  private autoExpandFirstSkill(roadmap: Roadmap): void {
    if (!this.settingsService.settings().autoExpandNextSkill) {
      this.expandedSkillIds.set(new Set());
      return;
    }
    const nextSkill =
      roadmap.skills.find((s) => s.status !== 'completed') ?? roadmap.skills[0];
    if (nextSkill) {
      this.expandedSkillIds.set(new Set([nextSkill.id]));
    }
  }

  // Identifier chaque roadmap dans le template
  trackById(index: number, item: Roadmap): string {
    return item.id;
  }
}
