import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RoadmapService } from '../../../core/services/roadmap.service';
import {
  DefaultActivityView,
  FontScale,
  SettingsService,
  ThemeMode,
} from '../../../core/services/settings.service';

@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.css',
})
export class SettingsPage {
  private settingsService = inject(SettingsService);
  private roadmapService = inject(RoadmapService);

  settings = this.settingsService.settings;
  savedRoadmapsCount = computed(() => this.roadmapService.roadmaps().length);
  feedback = signal<string | null>(null);

  readonly fontScales: { value: FontScale; label: string }[] = [
    { value: 'compact', label: 'Compact' },
    { value: 'default', label: 'Default' },
    { value: 'large', label: 'Large' },
  ];

  readonly activityViews: { value: DefaultActivityView; label: string }[] = [
    { value: 'all', label: 'All Activities' },
    { value: 'lessons', label: 'Lessons' },
    { value: 'courses', label: 'Online Courses' },
    { value: 'projects', label: 'Practical Projects' },
    { value: 'books', label: 'Books' },
    { value: 'certifications', label: 'Certifications' },
  ];

  setTheme(theme: ThemeMode): void {
    this.settingsService.update({ theme });
    this.showFeedback(theme === 'dark' ? 'Night mode enabled.' : 'Light mode enabled.');
  }

  setFontScale(fontScale: FontScale): void {
    this.settingsService.update({ fontScale });
    this.showFeedback('Text size updated.');
  }

  toggleReduceMotion(): void {
    const next = !this.settings().reduceMotion;
    this.settingsService.update({ reduceMotion: next });
    this.showFeedback(next ? 'Animations reduced.' : 'Standard animations restored.');
  }

  toggleProgressNotifications(): void {
    const next = !this.settings().progressNotifications;
    this.settingsService.update({ progressNotifications: next });
    this.showFeedback('Notification preference saved.');
  }

  toggleAutoExpandNextSkill(): void {
    const next = !this.settings().autoExpandNextSkill;
    this.settingsService.update({ autoExpandNextSkill: next });
    this.showFeedback('Roadmap display preference saved.');
  }

  setWeeklyStudyGoal(hours: number): void {
    this.settingsService.update({ weeklyStudyGoalHours: Number(hours) });
  }

  setDefaultActivityView(view: DefaultActivityView): void {
    this.settingsService.update({ defaultActivityView: view });
    this.showFeedback('Default Track Progress filter updated.');
  }

  clearApiCache(): void {
    const removed = this.settingsService.clearApiCache();
    this.showFeedback(
      removed > 0
        ? `Cleared ${removed} cached external API entries.`
        : 'External API cache is already empty.',
    );
  }

  exportData(): void {
    const json = this.settingsService.exportUserDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pathfinder-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    this.showFeedback('Backup JSON exported.');
  }

  resetSettings(): void {
    this.settingsService.resetSettings();
    this.showFeedback('Settings restored to default.');
  }

  clearAllRoadmaps(): void {
    if (!this.savedRoadmapsCount()) return;
    const confirmed = confirm(
      'Delete all saved roadmaps and their tracked progress? This cannot be undone.',
    );
    if (!confirmed) return;

    for (const roadmap of [...this.roadmapService.getRoadmaps()]) {
      this.roadmapService.deleteRoadmap(roadmap.id);
    }
    this.showFeedback('All roadmaps and progress data have been cleared.');
  }

  private showFeedback(message: string): void {
    this.feedback.set(message);
  }
}
