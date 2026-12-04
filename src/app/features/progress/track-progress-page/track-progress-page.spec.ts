import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Roadmap } from '../../../core/models/roadmap.model';
import { RoadmapService } from '../../../core/services/roadmap.service';
import { TrackProgressPage } from './track-progress-page';

describe('TrackProgressPage', () => {
  let component: TrackProgressPage;
  let fixture: ComponentFixture<TrackProgressPage>;
  let roadmapService: RoadmapService;

  const roadmapA: Roadmap = {
    id: 'rm-frontend',
    careerId: 'frontend-developer',
    careerName: 'Frontend Developer',
    careerDomain: 'Web Development',
    matchPercentage: 75,
    progress: 0,
    createdAt: '2026-12-01T10:00:00.000Z',
    skills: [
      {
        id: 'typescript',
        name: 'TypeScript',
        currentLevel: 1,
        targetLevel: 3,
        progress: 0,
        status: 'not_started',
        mastered: false,
        lessons: [
          { id: 'ts-l1', title: 'TS Types Basics', type: 'lesson', completed: false },
        ],
        courses: [
          {
            id: 'ts-c1',
            title: 'TypeScript Deep Dive',
            url: 'https://example.com/ts-course',
            source: 'Wikiversity',
          },
        ],
        projects: [
          {
            id: 'ts-p1',
            title: 'org/ts-starter',
            url: 'https://github.com/org/ts-starter',
            source: 'GitHub',
          },
        ],
        books: [
          {
            id: 'ts-b1',
            title: 'Programming TypeScript',
            url: 'https://openlibrary.org/works/OL1W',
            source: 'Open Library',
          },
        ],
        certifications: [],
      },
    ],
  };

  const roadmapB: Roadmap = {
    id: 'rm-ai',
    careerId: 'ai-engineer',
    careerName: 'AI Engineer',
    careerDomain: 'Artificial Intelligence',
    matchPercentage: 60,
    progress: 0,
    createdAt: '2026-12-02T10:00:00.000Z',
    skills: [
      {
        id: 'typescript',
        name: 'TypeScript',
        currentLevel: 0,
        targetLevel: 2,
        progress: 0,
        status: 'not_started',
        mastered: false,
        lessons: [
          { id: 'ts-l1', title: 'TS Types Basics', type: 'lesson', completed: false },
        ],
        courses: [],
        projects: [],
        books: [],
        certifications: [],
      },
      {
        id: 'pytorch',
        name: 'PyTorch',
        currentLevel: 0,
        targetLevel: 3,
        progress: 0,
        status: 'not_started',
        mastered: false,
        lessons: [
          { id: 'pt-l1', title: 'Tensors 101', type: 'lesson', completed: false },
        ],
        courses: [],
        projects: [],
        books: [],
        certifications: [
          {
            id: 'pt-cert',
            title: 'ML Specialization',
            url: 'https://example.com/ml',
            source: 'Official Catalog',
          },
        ],
      },
    ],
  };

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [TrackProgressPage],
      providers: [provideRouter([])],
    }).compileComponents();

    roadmapService = TestBed.inject(RoadmapService);
    roadmapService.addRoadmap(roadmapA);
    roadmapService.addRoadmap(roadmapB);

    fixture = TestBed.createComponent(TrackProgressPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should display the selected roadmap skills and allow switching between roadmaps', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Track Progress');
    expect(el.textContent).toContain('Frontend Developer');
    expect(el.textContent).toContain('TypeScript');
    expect(el.textContent).not.toContain('PyTorch');

    component.selectRoadmap('rm-ai');
    fixture.detectChanges();

    expect(component.selectedRoadmap()?.id).toBe('rm-ai');
    expect(el.textContent).toContain('PyTorch');
  });

  it('should update skill and global progress independently per roadmap and persist changes', () => {
    // Roadmap A has 4 activities in TypeScript (1 lesson, 1 course, 1 project, 1 book)
    component.toggleActivity('rm-frontend', 'typescript', 'lessons', 'ts-l1');
    component.toggleActivity('rm-frontend', 'typescript', 'courses', 'ts-c1');
    fixture.detectChanges();

    expect(component.selectedRoadmap()!.skills[0].progress).toBe(50);
    expect(component.selectedRoadmap()!.skills[0].status).toBe('in_progress');
    expect(component.summary()!.overallProgress).toBe(50);

    // Complete remaining 2 activities -> 100% Completed
    component.toggleActivity('rm-frontend', 'typescript', 'projects', 'ts-p1');
    component.toggleActivity('rm-frontend', 'typescript', 'books', 'ts-b1');
    fixture.detectChanges();

    expect(component.selectedRoadmap()!.skills[0].progress).toBe(100);
    expect(component.selectedRoadmap()!.skills[0].status).toBe('completed');
    expect(component.summary()!.overallProgress).toBe(100);

    // Switching to Roadmap B shows 0% (progress is never mixed even for shared skillId 'typescript')
    component.selectRoadmap('rm-ai');
    fixture.detectChanges();
    expect(component.selectedRoadmap()!.skills[0].progress).toBe(0);
    expect(component.selectedRoadmap()!.skills[0].status).toBe('not_started');
    expect(component.summary()!.overallProgress).toBe(0);

    // Verify localStorage persistence for Roadmap A
    const saved = JSON.parse(localStorage.getItem('pathfinder_roadmaps') ?? '[]') as Roadmap[];
    const savedFrontend = saved.find((r) => r.id === 'rm-frontend')!;
    expect(savedFrontend.progress).toBe(100);
    expect(savedFrontend.skills[0].status).toBe('completed');
  });
});
