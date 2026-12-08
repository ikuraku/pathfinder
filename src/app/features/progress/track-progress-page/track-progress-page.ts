import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ResourceCategory,
  Roadmap,
  RoadmapSkill,
  RoadmapSkillStatus,
} from '../../../core/models/roadmap.model';
import { CatalogSkill } from '../../../core/models/skill.model';
import { CareerSelectionService } from '../../../core/services/career-selection.service';
import { DataCatalogService } from '../../../core/services/data-catalog.service';
import { ProgressService, SkillActivity } from '../../../core/services/progress.service';
import { RoadmapService } from '../../../core/services/roadmap.service';
import { SettingsService } from '../../../core/services/settings.service';
import { SkillLogo } from '../../../shared/components/skill-logo/skill-logo';

const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  lessons: 'Lesson',
  courses: 'Online Course',
  projects: 'Practical Project',
  books: 'Book',
  certifications: 'Certification',
};

const CATEGORY_BADGES: Record<ResourceCategory, string> = {
  lessons: 'bg-pf-blue-light text-pf-blue',
  courses: 'bg-purple-50 text-purple-700',
  projects: 'bg-slate-900 text-white',
  books: 'bg-amber-50 text-amber-800',
  certifications: 'bg-green-50 text-green-700',
};

@Component({
  selector: 'app-track-progress-page',
  standalone: true,
  imports: [CommonModule, RouterLink, SkillLogo],
  templateUrl: './track-progress-page.html',
  styleUrl: './track-progress-page.css',
})
export class TrackProgressPage implements OnInit {
  private roadmapService = inject(RoadmapService);
  private progressService = inject(ProgressService);
  private selectionService = inject(CareerSelectionService);
  private dataCatalog = inject(DataCatalogService);
  private settingsService = inject(SettingsService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  roadmaps = this.roadmapService.roadmaps;
  selectedRoadmapId = signal<string | null>(null);
  categoryFilter = signal<ResourceCategory | 'all'>(
    this.settingsService.settings().defaultActivityView,
  );
  skillStatusFilter = signal<RoadmapSkillStatus | 'all'>('all');

  readonly categoryOptions: { key: ResourceCategory | 'all'; label: string }[] = [
    { key: 'all', label: 'All Activities' },
    { key: 'lessons', label: 'Lessons' },
    { key: 'courses', label: 'Online Courses' },
    { key: 'projects', label: 'Practical Projects' },
    { key: 'books', label: 'Books' },
    { key: 'certifications', label: 'Certifications' },
  ];

  readonly statusOptions: { key: RoadmapSkillStatus | 'all'; label: string }[] = [
    { key: 'all', label: 'All Skills' },
    { key: 'not_started', label: 'Not Started' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'completed', label: 'Completed' },
  ];

  selectedRoadmap = computed<Roadmap | null>(() => {
    const list = this.roadmaps();
    if (!list.length) return null;

    const chosenId = this.selectedRoadmapId();
    if (chosenId) {
      const found = list.find((r) => r.id === chosenId);
      if (found) return found;
    }

    const activeCareerId = this.selectionService.snapshot?.careerId;
    if (activeCareerId) {
      const matched = list.find((r) => r.careerId === activeCareerId);
      if (matched) return matched;
    }

    return list[0];
  });

  summary = computed(() => {
    const roadmap = this.selectedRoadmap();
    return roadmap ? this.progressService.getRoadmapSummary(roadmap) : null;
  });

  roadmapStatus = computed<RoadmapSkillStatus>(() => {
    const s = this.summary();
    if (!s || s.totalSkills === 0) return 'completed';
    if (s.totalActivities > 0 && s.completedActivities === s.totalActivities) {
      return 'completed';
    }
    if (s.completedActivities > 0) return 'in_progress';
    return 'not_started';
  });

  visibleSkills = computed<RoadmapSkill[]>(() => {
    const roadmap = this.selectedRoadmap();
    if (!roadmap) return [];
    const statusFilter = this.skillStatusFilter();
    if (statusFilter === 'all') return roadmap.skills;
    return roadmap.skills.filter((skill) => skill.status === statusFilter);
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const routeId = params.get('id');
      if (routeId) {
        this.selectedRoadmapId.set(routeId);
      }
    });
  }

  selectRoadmap(roadmapId: string): void {
    this.selectedRoadmapId.set(roadmapId);
  }

  toggleActivity(
    roadmapId: string,
    skillId: string,
    category: ResourceCategory,
    activityId: string,
  ): void {
    this.roadmapService.toggleActivity(roadmapId, skillId, category, activityId);
  }

  activitiesForSkill(skill: RoadmapSkill): SkillActivity[] {
    const all = this.progressService.getSkillActivities(skill);
    const filter = this.categoryFilter();
    if (filter === 'all') return all;
    return all.filter((act) => act.category === filter);
  }

  allSkillActivitiesCount(skill: RoadmapSkill): number {
    return this.progressService.getSkillActivityCounts(skill).total;
  }

  completedSkillActivitiesCount(skill: RoadmapSkill): number {
    return this.progressService.getSkillActivityCounts(skill).completed;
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

  categoryLabel(category: ResourceCategory): string {
    return CATEGORY_LABELS[category];
  }

  categoryBadgeClass(category: ResourceCategory): string {
    return CATEGORY_BADGES[category];
  }
}
