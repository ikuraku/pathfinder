import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { CareerSelectionService } from '../../../core/services/career-selection.service';
import { DataCatalogService } from '../../../core/services/data-catalog.service';
import { PreferenceService } from '../../../core/services/preference.service';
import { ProfileService } from '../../../core/services/profile.service';
import { RoadmapService } from '../../../core/services/roadmap.service';
import { SkillService } from '../../../core/services/skill.service';
import { DashboardPage } from './dashboard-page';

describe('DashboardPage', () => {
  let component: DashboardPage;
  let fixture: ComponentFixture<DashboardPage>;
  let profileService: ProfileService;
  let skillService: SkillService;
  let preferenceService: PreferenceService;
  let selectionService: CareerSelectionService;
  let roadmapService: RoadmapService;

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DataCatalogService,
          useValue: {
            getCareers: vi.fn(() =>
              of([
                {
                  id: 'frontend-developer',
                  title: 'Frontend Developer',
                  emoji: '🎨',
                  domain: 'Web Development',
                  description: 'Builds web UIs',
                  requiredSkills: [
                    { skillId: 'angular', name: 'Angular', level: 3, weight: 3 },
                    { skillId: 'typescript', name: 'TypeScript', level: 3, weight: 2 },
                  ],
                },
              ]),
            ),
            getSkillCatalog: vi.fn(() =>
              of([
                { id: 'angular', name: 'Angular', category: 'technical' },
                { id: 'typescript', name: 'TypeScript', category: 'technical' },
              ]),
            ),
          },
        },
      ],
    }).compileComponents();

    profileService = TestBed.inject(ProfileService);
    skillService = TestBed.inject(SkillService);
    preferenceService = TestBed.inject(PreferenceService);
    selectionService = TestBed.inject(CareerSelectionService);
    roadmapService = TestBed.inject(RoadmapService);

    profileService.updateProfile({
      fullName: 'Amine Ben Ali',
      email: 'amine@example.com',
      university: 'ENSI',
      studyField: 'Software Engineering',
      studyLevel: 'ingenieur',
      studyYear: 3,
      experienceYears: 1,
      goal: 'Frontend Engineer',
    });

    skillService.upsertSkill({
      name: 'Angular',
      catalogId: 'angular',
      level: 3,
      category: 'technical',
      verified: true,
      score: 85,
    });

    preferenceService.updatePreferences({
      interests: ['Web Development'],
      workEnvironment: 'hybrid',
      workType: 'internship',
      location: 'Tunis',
    });

    selectionService.selectCareer({
      careerId: 'frontend-developer',
      careerName: 'Frontend Developer',
      matchPercentage: 78,
      matchedSkills: [{ skillId: 'angular', name: 'Angular', required: 3, current: 3, status: 'mastered' }],
      missingSkills: [{ skillId: 'typescript', name: 'TypeScript', required: 3, current: 0, status: 'missing' }],
    });

    roadmapService.addRoadmap({
      id: 'rm-fe',
      careerId: 'frontend-developer',
      careerName: 'Frontend Developer',
      matchPercentage: 78,
      progress: 50,
      createdAt: '2026-12-08T10:00:00.000Z',
      skills: [
        {
          id: 'typescript',
          name: 'TypeScript',
          currentLevel: 0,
          targetLevel: 3,
          progress: 50,
          status: 'in_progress',
          mastered: false,
          lessons: [
            { id: 'l1', title: 'TS Basics', type: 'lesson', completed: true },
            { id: 'l2', title: 'TS Generics', type: 'lesson', completed: false },
          ],
          courses: [],
          certifications: [],
          projects: [],
          books: [],
        },
      ],
    });

    fixture = TestBed.createComponent(DashboardPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should render dynamic user name, skills, careers, roadmap, progress, and skill gaps', () => {
    const el = fixture.nativeElement as HTMLElement;

    expect(component.userName()).toBe('Amine');
    expect(component.profileMatch()).toBe(78);
    expect(component.skills().map((s) => s.name)).toEqual(['Angular']);
    expect(component.careers()[0].title).toBe('Frontend Developer');
    expect(component.progress()).toBe(50);
    expect(component.checklist().every((item) => item.done)).toBe(true);
    expect(component.gaps().map((g) => g.name)).toEqual(['TypeScript']);

    expect(el.textContent).toContain('Hello Amine');
    expect(el.textContent).toContain('Frontend Developer');
    expect(el.textContent).toContain('1. TypeScript');
    expect(el.textContent).toContain('50%');
  });
});
