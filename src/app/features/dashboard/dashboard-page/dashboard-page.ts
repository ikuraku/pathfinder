import { DatePipe, PercentPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { CareerSelection } from '../../../core/models/career-selection.model';
import { MatchResult } from '../../../core/models/match-result.model';
import { Preferences } from '../../../core/models/preferences.model';
import { Skill } from '../../../core/models/skill.model';
import { CareerSelectionService } from '../../../core/services/career-selection.service';
import { MatchingService } from '../../../core/services/matching.service';
import { PreferenceService } from '../../../core/services/preference.service';
import { ProfileService } from '../../../core/services/profile.service';
import { ProgressService } from '../../../core/services/progress.service';
import { RoadmapService } from '../../../core/services/roadmap.service';
import { SkillService } from '../../../core/services/skill.service';
import { Icon } from '../../../shared/components/icon/icon';

const RADAR_COLORS = ['#1d5fd1', '#3aa743', '#f7c948', '#f26b38', '#8b5cf6'];

@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, Icon, DatePipe, PercentPipe],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private profileService = inject(ProfileService);
  private skillService = inject(SkillService);
  private preferenceService = inject(PreferenceService);
  private matchingService = inject(MatchingService);
  private selectionService = inject(CareerSelectionService);
  private roadmapService = inject(RoadmapService);
  private progressService = inject(ProgressService);

  private profile = toSignal(this.profileService.profile$, {
    initialValue: this.profileService.snapshot,
  });
  private userSkills = toSignal(this.skillService.skills$, {
    initialValue: this.skillService.snapshot as Skill[],
  });
  private preferences = toSignal(this.preferenceService.preferences$, {
    initialValue: this.preferenceService.snapshot as Preferences,
  });
  private matches = toSignal(this.matchingService.matches$, {
    initialValue: [] as MatchResult[],
  });
  private selection = toSignal(this.selectionService.selection$, {
    initialValue: this.selectionService.snapshot as CareerSelection | null,
  });

  roadmaps = this.roadmapService.roadmaps;
  readonly today = new Date();

  userName = computed(() => this.profile()?.fullName.split(' ')[0] || 'Guest');
  hasProfile = computed(() => !!this.profile());

  // --- Top Career Match ---
  private topMatch = computed(() => this.matches()[0] ?? null);

  profileMatch = computed(() => {
    const sel = this.selection();
    if (sel) return sel.matchPercentage;
    const top = this.topMatch();
    return top ? top.score : 0;
  });

  matchSummary = computed(() => {
    const score = this.profileMatch();
    const target = this.selection()?.careerName ?? this.topMatch()?.career.title;

    if (score >= 75 && target) {
      return {
        title: 'Excellent match',
        subtitle: `Your profile aligns strongly with ${target} and similar paths.`,
        colorClass: 'text-pf-green',
        stroke: '#3aa743',
      };
    }
    if (score >= 45 && target) {
      return {
        title: 'Good potential',
        subtitle: `Keep building skills to raise your compatibility with ${target}.`,
        colorClass: 'text-pf-blue',
        stroke: '#1d5fd1',
      };
    }
    if (score > 0 && target) {
      return {
        title: 'Growing profile',
        subtitle: `Add more relevant skills or preferences to boost your ${target} match.`,
        colorClass: 'text-pf-orange',
        stroke: '#f26b38',
      };
    }
    return {
      title: 'No match yet',
      subtitle: 'Add your skills and preferences to calculate your career compatibility.',
      colorClass: 'text-pf-muted',
      stroke: '#94a3b8',
    };
  });

  // --- Skills Overview (up to 5 top skills) ---
  skills = computed(() => {
    const sorted = [...this.userSkills()].sort(
      (a, b) => (b.score ?? b.level * 25) - (a.score ?? a.level * 25),
    );
    return sorted.slice(0, 5).map((skill, idx) => ({
      name: skill.name,
      value: Math.min(100, Math.max(0, skill.score ?? skill.level * 25)),
      color: RADAR_COLORS[idx % RADAR_COLORS.length],
    }));
  });

  // --- Recommended Careers (top 3 from MatchingService) ---
  careers = computed(() =>
    this.matches()
      .slice(0, 3)
      .map((m) => ({
        id: m.career.id,
        title: m.career.title,
        emoji: m.career.emoji,
        label:
          m.score >= 75
            ? 'Strong match'
            : m.score >= 45
              ? 'Good match'
              : 'Skill gap to close',
        tags: m.career.requiredSkills
          .slice(0, 3)
          .map((s) => s.name)
          .join(' · '),
        score: m.score,
        bg:
          m.score >= 75
            ? 'bg-pf-green-light text-pf-green'
            : m.score >= 45
              ? 'bg-pf-blue-light text-pf-blue'
              : 'bg-pf-orange-light text-pf-orange',
        badge:
          m.score >= 75
            ? 'bg-pf-green-light text-pf-green'
            : m.score >= 45
              ? 'bg-pf-blue-light text-pf-blue'
              : 'bg-pf-yellow-light text-pf-orange',
      })),
  );

  // --- Active Roadmap Timeline ---
  activeRoadmap = computed(() => {
    const list = this.roadmaps();
    if (!list.length) return null;
    const selId = this.selection()?.careerId;
    return (selId ? list.find((r) => r.careerId === selId) : null) ?? list[0];
  });

  roadmapSteps = computed(() => {
    const rm = this.activeRoadmap();
    if (!rm) return [];

    let assignedCurrent = false;
    return rm.skills.slice(0, 4).map((skill, idx) => {
      const counts = this.progressService.getSkillActivityCounts(skill);
      let state: 'done' | 'current' | 'locked' = 'locked';
      if (skill.status === 'completed') {
        state = 'done';
      } else if (skill.status === 'in_progress' || !assignedCurrent) {
        state = 'current';
        assignedCurrent = true;
      }

      return {
        title: `${idx + 1}. ${skill.name}`,
        sub:
          counts.total > 0
            ? `${counts.completed}/${counts.total} activities · ${skill.progress}%`
            : `${this.progressService.statusLabel(skill.status)}`,
        state,
      };
    });
  });

  // --- Overall Progress & Onboarding Checklist ---
  checklist = computed(() => {
    const raw = [
      { label: 'Profile Complete', done: !!this.profile() },
      { label: 'Skills Added', done: this.userSkills().length > 0 },
      { label: 'Preferences Set', done: this.preferences().interests.length > 0 },
      { label: 'Roadmap Generated', done: this.roadmaps().length > 0 },
    ];

    let currentAssigned = false;
    return raw.map((item) => {
      if (!item.done && !currentAssigned) {
        currentAssigned = true;
        return { ...item, current: true };
      }
      return { ...item, current: false };
    });
  });

  progress = computed(() => {
    const rm = this.activeRoadmap();
    if (rm) return rm.progress;
    const items = this.checklist();
    const done = items.filter((i) => i.done).length;
    return Math.round((done / items.length) * 100);
  });

  progressCaption = computed(() =>
    this.activeRoadmap() ? 'Roadmap Progress' : 'Setup Progress',
  );

  // --- Skill Gap Analysis ---
  targetCareerName = computed(() => {
    const sel = this.selection();
    if (sel) return sel.careerName;
    const rm = this.activeRoadmap();
    if (rm) return rm.careerName;
    return this.topMatch()?.career.title ?? null;
  });

  gaps = computed(() => {
    const barColors = ['bg-pf-blue', 'bg-pf-green', 'bg-pf-orange', 'bg-purple-500'];
    const sel = this.selection();
    const matches = this.matches();

    // Prefer live match gaps for the chosen career (or top match)
    const targetMatch = sel
      ? matches.find((m) => m.career.id === sel.careerId) ?? null
      : this.topMatch();

    if (targetMatch) {
      return targetMatch.gaps
        .filter((g) => g.status !== 'mastered')
        .slice(0, 4)
        .map((g, idx) => ({
          name: g.name,
          value: Math.round((g.current / g.required) * 100),
          color: barColors[idx % barColors.length],
        }));
    }

    if (sel) {
      return sel.missingSkills.slice(0, 4).map((g, idx) => ({
        name: g.name,
        value: Math.round((g.current / Math.max(g.required, 1)) * 100),
        color: barColors[idx % barColors.length],
      }));
    }

    return [];
  });

  // --- Calculs pour les graphiques SVG ---
  readonly radarCenter = 100;
  readonly radarRadius = 70;

  private radarPoint(index: number, ratio: number): [number, number] {
    const count = Math.max(this.skills().length, 1);
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    return [
      this.radarCenter + Math.cos(angle) * this.radarRadius * ratio,
      this.radarCenter + Math.sin(angle) * this.radarRadius * ratio,
    ];
  }

  radarPolygon(ratio = 1, useValues = false): string {
    const list = this.skills();
    if (list.length < 3) return '';
    return list
      .map((s, i) => this.radarPoint(i, useValues ? s.value / 100 : ratio).join(','))
      .join(' ');
  }

  radarLabel(index: number): { x: number; y: number } {
    const [x, y] = this.radarPoint(index, 1.28);
    return { x, y };
  }

  // Cercle (donut) : circonférence pour r = 45
  readonly circumference = 2 * Math.PI * 45;

  dash(percent: number): string {
    const clamped = Math.min(100, Math.max(0, percent));
    const filled = (this.circumference * clamped) / 100;
    return `${filled} ${this.circumference - filled}`;
  }
}
