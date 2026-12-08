import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { vi } from 'vitest';
import { CareerSelection } from '../models/career-selection.model';
import { CareerService } from './career.service';
import { DataCatalogService } from './data-catalog.service';
import { LearningResourcesService, SkillResourcesBundle } from './learning-resources.service';
import { RoadmapService } from './roadmap.service';
import { SkillService } from './skill.service';

describe('RoadmapService', () => {
  let service: RoadmapService;
  let skillService: SkillService;

  const mockBundle = (skillName: string): SkillResourcesBundle => ({
    escoDetail: null,
    lessons: [
      {
        id: `${skillName}-l1`,
        title: `${skillName} Basics`,
        type: 'lesson',
        url: `https://example.com/${skillName}/1`,
        stepOrder: 1,
        completed: false,
      },
      {
        id: `${skillName}-l2`,
        title: `${skillName} Practice`,
        type: 'lesson',
        url: `https://example.com/${skillName}/2`,
        stepOrder: 2,
        completed: false,
      },
    ],
    courses: [
      {
        id: `${skillName}-c1`,
        title: `${skillName} Course`,
        url: `https://example.com/${skillName}/course`,
        source: 'Wikiversity',
      },
    ],
    certifications: [
      {
        id: `${skillName}-cert1`,
        title: `${skillName} Certificate`,
        url: `https://example.com/${skillName}/cert`,
        source: 'Official Catalog',
      },
    ],
    projects: [
      {
        id: `${skillName}-p1`,
        title: `${skillName} Project`,
        url: `https://github.com/org/${skillName}`,
        source: 'GitHub',
      },
    ],
    books: [
      {
        id: `${skillName}-b1`,
        title: `${skillName} Book`,
        url: `https://openlibrary.org/works/${skillName}`,
        source: 'Open Library',
      },
    ],
    statuses: [],
  });

  beforeEach(() => {
    localStorage.clear();
    const mockResources = {
      fetchResourcesForSkill: vi.fn((skillName: string) => of(mockBundle(skillName))),
    };
    const mockCareerService = {
      getEscoForCareer: vi.fn(() => of(null)),
      getOccupation: vi.fn(() => of(null)),
    };
    const mockDataCatalog = {
      getCareers: vi.fn(() =>
        of([
          {
            id: 'frontend-developer',
            title: 'Frontend Developer',
            emoji: '🎨',
            domain: 'Web Development',
            description: 'Builds UI',
            requiredSkills: [],
          },
          {
            id: 'mobile-developer',
            title: 'Mobile Developer',
            emoji: '📱',
            domain: 'Mobile Development',
            description: 'Builds mobile apps',
            requiredSkills: [],
          },
        ]),
      ),
      getSkillCatalog: vi.fn(() =>
        of([
          { id: 'angular', name: 'Angular', category: 'technical' },
          { id: 'typescript', name: 'TypeScript', category: 'technical' },
        ]),
      ),
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LearningResourcesService, useValue: mockResources },
        { provide: CareerService, useValue: mockCareerService },
        { provide: DataCatalogService, useValue: mockDataCatalog },
      ],
    });

    skillService = TestBed.inject(SkillService);
    service = TestBed.inject(RoadmapService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should exclude 100%-mastered skills and generate roadmap only for remaining skills', async () => {
    skillService.upsertSkill({
      name: 'Angular',
      catalogId: 'angular',
      level: 4,
      category: 'technical',
      verified: true,
      score: 100,
    });

    const selection: CareerSelection = {
      careerId: 'frontend-developer',
      careerName: 'Frontend Developer',
      matchPercentage: 65,
      matchedSkills: [
        { skillId: 'html', name: 'HTML', required: 4, current: 4, status: 'mastered' },
      ],
      missingSkills: [
        { skillId: 'angular', name: 'Angular', required: 3, current: 2, status: 'improve' },
        { skillId: 'typescript', name: 'TypeScript', required: 3, current: 1, status: 'improve' },
        { skillId: 'figma', name: 'Figma', required: 2, current: 0, status: 'missing' },
      ],
    };

    const roadmap = await firstValueFrom(service.generateRoadmapForSelection(selection));

    expect(roadmap.skills.map((s) => s.id)).toEqual(['typescript', 'figma']);
    expect(roadmap.excludedMasteredSkills).toContain('HTML');
    expect(roadmap.excludedMasteredSkills).toContain('Angular');
    expect(roadmap.progress).toBe(0);
    expect(roadmap.skills[0].status).toBe('not_started');
    expect(roadmap.skills[0].courses.length).toBe(1);
    expect(roadmap.skills[0].projects.length).toBe(1);
    expect(roadmap.skills[0].books.length).toBe(1);
    expect(roadmap.skills[0].certifications.length).toBe(1);
  });

  it('should update skill status, skill progress, and global progress when toggling any activity', async () => {
    const selection: CareerSelection = {
      careerId: 'mobile-developer',
      careerName: 'Mobile Developer',
      matchPercentage: 40,
      matchedSkills: [],
      missingSkills: [
        { skillId: 'flutter', name: 'Flutter', required: 3, current: 0, status: 'missing' },
        { skillId: 'kotlin', name: 'Kotlin', required: 3, current: 0, status: 'missing' },
      ],
    };

    // Each skill has 6 total activities (2 lessons, 1 course, 1 cert, 1 project, 1 book) -> 12 total
    const roadmap = await firstValueFrom(service.generateRoadmapForSelection(selection));

    service.toggleActivity(roadmap.id, 'flutter', 'lessons', 'Flutter-l1');
    service.toggleActivity(roadmap.id, 'flutter', 'courses', 'Flutter-c1');
    service.toggleActivity(roadmap.id, 'flutter', 'projects', 'Flutter-p1');

    // 3/6 = 50% for Flutter (in_progress), 3/12 = 25% for roadmap
    let updated = service.getRoadmapById(roadmap.id)!;
    expect(updated.skills[0].progress).toBe(50);
    expect(updated.skills[0].status).toBe('in_progress');
    expect(updated.progress).toBe(25);
    expect(service.globalProgress()).toBe(25);

    service.toggleActivity(roadmap.id, 'flutter', 'lessons', 'Flutter-l2');
    service.toggleActivity(roadmap.id, 'flutter', 'books', 'Flutter-b1');
    service.toggleActivity(roadmap.id, 'flutter', 'certifications', 'Flutter-cert1');

    // 6/6 = 100% for Flutter (completed), 6/12 = 50% for roadmap
    updated = service.getRoadmapById(roadmap.id)!;
    expect(updated.skills[0].progress).toBe(100);
    expect(updated.skills[0].status).toBe('completed');
    expect(updated.progress).toBe(50);
    expect(service.globalProgress()).toBe(50);

    // Deleting roadmap clears associated progress store
    service.deleteRoadmap(roadmap.id);
    expect(localStorage.getItem('pathfinder_track_progress')).toBeNull();
  });
});
