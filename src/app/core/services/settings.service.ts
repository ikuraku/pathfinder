import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';

export type ThemeMode = 'light' | 'dark';
export type FontScale = 'compact' | 'default' | 'large';
export type DefaultActivityView =
  | 'all'
  | 'lessons'
  | 'courses'
  | 'projects'
  | 'books'
  | 'certifications';

export interface AppSettings {
  theme: ThemeMode;
  fontScale: FontScale;
  reduceMotion: boolean;
  progressNotifications: boolean;
  autoExpandNextSkill: boolean;
  weeklyStudyGoalHours: number;
  defaultActivityView: DefaultActivityView;
  language: 'en' | 'fr';
}

const SETTINGS_STORAGE_KEY = 'pf_app_settings';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'light',
  fontScale: 'default',
  reduceMotion: false,
  progressNotifications: true,
  autoExpandNextSkill: true,
  weeklyStudyGoalHours: 6,
  defaultActivityView: 'all',
  language: 'en',
};

const FONT_SIZE_PX: Record<FontScale, string> = {
  compact: '14px',
  default: '15px',
  large: '16px',
};

@Injectable({
  providedIn: 'root',
})
export class SettingsService {
  private storage = inject(StorageService);
  private document = inject(DOCUMENT);

  private settingsSignal = signal<AppSettings>(this.loadSettings());
  settings = this.settingsSignal.asReadonly();

  constructor() {
    effect(() => {
      this.applyToDocument(this.settingsSignal());
    });
  }

  private loadSettings(): AppSettings {
    const stored = this.storage.get<Partial<AppSettings>>(SETTINGS_STORAGE_KEY);
    return { ...DEFAULT_APP_SETTINGS, ...(stored ?? {}) };
  }

  private save(next: AppSettings): void {
    this.settingsSignal.set(next);
    this.storage.set(SETTINGS_STORAGE_KEY, next);
  }

  update(patch: Partial<AppSettings>): void {
    this.save({ ...this.settingsSignal(), ...patch });
  }

  toggleTheme(): void {
    const nextTheme: ThemeMode =
      this.settingsSignal().theme === 'dark' ? 'light' : 'dark';
    this.update({ theme: nextTheme });
  }

  resetSettings(): void {
    this.save({ ...DEFAULT_APP_SETTINGS });
  }

  /** Clear cached external API responses (ESCO/GitHub/OpenLibrary/Courses/Opportunities). */
  clearApiCache(): number {
    let removed = 0;
    const keysToRemove: string[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith('pf_skill_resources_') || key === 'pf_opportunities_cache')
      ) {
        keysToRemove.push(key);
      }
    }

    for (const key of keysToRemove) {
      localStorage.removeItem(key);
      removed++;
    }

    return removed;
  }

  /** Build a downloadable JSON snapshot of the user's PathFinder data. */
  exportUserDataJson(): string {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: this.settingsSignal(),
      profile: this.storage.get('pf_profile'),
      skills: this.storage.get('pf_skills'),
      preferences: this.storage.get('pf_preferences'),
      careerSelection: this.storage.get('pf_career_selection'),
      roadmaps: this.storage.get('pathfinder_roadmaps'),
      trackProgress: this.storage.get('pathfinder_track_progress'),
    };
    return JSON.stringify(payload, null, 2);
  }

  private applyToDocument(settings: AppSettings): void {
    const root = this.document?.documentElement;
    if (!root) return;

    root.classList.toggle('pf-dark', settings.theme === 'dark');
    root.classList.toggle('pf-reduce-motion', settings.reduceMotion);
    root.style.fontSize = FONT_SIZE_PX[settings.fontScale] ?? FONT_SIZE_PX.default;
  }
}
