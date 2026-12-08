import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SettingsService } from '../../../core/services/settings.service';
import { SettingsPage } from './settings-page';

describe('SettingsPage', () => {
  let component: SettingsPage;
  let fixture: ComponentFixture<SettingsPage>;
  let settingsService: SettingsService;

  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('pf-dark', 'pf-reduce-motion');

    await TestBed.configureTestingModule({
      imports: [SettingsPage],
    }).compileComponents();

    settingsService = TestBed.inject(SettingsService);
    fixture = TestBed.createComponent(SettingsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    document.documentElement.classList.remove('pf-dark', 'pf-reduce-motion');
    document.documentElement.style.fontSize = '';
    localStorage.clear();
  });

  it('should toggle night mode and apply pf-dark class on root element', () => {
    expect(settingsService.settings().theme).toBe('light');
    expect(document.documentElement.classList.contains('pf-dark')).toBe(false);

    component.setTheme('dark');
    fixture.detectChanges();

    expect(settingsService.settings().theme).toBe('dark');
    expect(document.documentElement.classList.contains('pf-dark')).toBe(true);

    const saved = JSON.parse(localStorage.getItem('pf_app_settings') ?? '{}');
    expect(saved.theme).toBe('dark');
  });

  it('should update font scale, reduced motion, and reset settings cleanly', () => {
    component.setFontScale('large');
    component.toggleReduceMotion();
    component.setWeeklyStudyGoal(12);
    fixture.detectChanges();

    expect(document.documentElement.style.fontSize).toBe('16px');
    expect(document.documentElement.classList.contains('pf-reduce-motion')).toBe(true);
    expect(settingsService.settings().weeklyStudyGoalHours).toBe(12);

    component.resetSettings();
    fixture.detectChanges();

    expect(settingsService.settings().theme).toBe('light');
    expect(settingsService.settings().fontScale).toBe('default');
    expect(settingsService.settings().reduceMotion).toBe(false);
  });
});
