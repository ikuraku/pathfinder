import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { CareerSelectionService } from '../../core/services/career-selection.service';
import { DataCatalogService } from '../../core/services/data-catalog.service';
import { LearningResourcesService, SkillResourcesBundle } from '../../core/services/learning-resources.service';
import { CareerService } from '../../core/services/career.service';
import { RoadmapPage } from './roadmap-page';

describe('RoadmapPage', () => {
  let component: RoadmapPage;
  let fixture: ComponentFixture<RoadmapPage>;
  let selectionService: CareerSelectionService;

  const sampleBundle = (name: string): SkillResourcesBundle => ({
    escoDetail: null,
    lessons: [
      {
        id: `${name}-1`,
        title: `Learn ${name}`,
        type: 'lesson',
        url: 'https://example.com/lesson',
        stepOrder: 1,
        completed: false,
      },
    ],
    courses: [],
    certifications: [],
    projects: [],
    books: [],
    statuses: [],
  });

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [
        provideRouter([]),
        {
          provide: LearningResourcesService,
          useValue: {
            fetchResourcesForSkill: vi.fn((skillName: string) => of(sampleBundle(skillName))),
          },
        },
        {
          provide: CareerService,
          useValue: {
            getEscoForCareer: vi.fn(() => of(null)),
            getOccupation: vi.fn(() => of(null)),
          },
        },
        {
          provide: DataCatalogService,
          useValue: {
            getCareers: vi.fn(() =>
              of([
                {
                  id: 'backend-developer',
                  title: 'Backend Developer',
                  emoji: '⚙️',
                  domain: 'Web Development',
                  description: 'Builds APIs',
                  requiredSkills: [],
                },
              ]),
            ),
            getSkillCatalog: vi.fn(() =>
              of([{ id: 'java', name: 'Java', category: 'technical', logo: 'java' }]),
            ),
          },
        },
      ],
    }).compileComponents();

    selectionService = TestBed.inject(CareerSelectionService);
    selectionService.selectCareer({
      careerId: 'backend-developer',
      careerName: 'Backend Developer',
      matchPercentage: 55,
      matchedSkills: [{ skillId: 'git', name: 'Git', required: 3, current: 3, status: 'mastered' }],
      missingSkills: [{ skillId: 'java', name: 'Java', required: 3, current: 1, status: 'improve' }],
    });

    fixture = TestBed.createComponent(RoadmapPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should generate and display the selected career roadmap and update progress on lesson toggle', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Backend Developer');
    expect(el.textContent).toContain('Java');
    expect(el.textContent).toContain('Not Started');
    expect(el.textContent).toContain('Git');

    const roadmap = component.activeRoadmap()!;
    expect(roadmap).toBeTruthy();
    expect(roadmap.skills.length).toBe(1);

    component.toggleLesson(roadmap.id, 'java', 'Java-1');
    fixture.detectChanges();

    expect(component.activeRoadmap()!.progress).toBe(100);
    expect(component.completedSkills()).toBe(1);
    expect(el.textContent).toContain('Completed');
  });
});
