import { TestBed } from '@angular/core/testing';
import { Roadmap, RoadmapLesson, RoadmapSkill } from '../models/roadmap.model';
import { ProgressService } from './progress.service';

describe('ProgressService', () => {
  let service: ProgressService;

  const makeLesson = (id: string, completed: boolean): RoadmapLesson => ({
    id,
    title: `Lesson ${id}`,
    type: 'lesson',
    completed,
  });

  const makeSkill = (
    id: string,
    lessons: RoadmapLesson[],
    coursesCount = 0,
    coursesCompleted = 0,
    mastered = false,
  ): RoadmapSkill => {
    const courses = Array.from({ length: coursesCount }, (_, i) => ({
      id: `${id}-c-${i}`,
      title: `Course ${i}`,
      url: 'https://example.com',
      source: 'Wikiversity',
      completed: i < coursesCompleted,
    }));
    return service.recalculateSkill({
      id,
      name: id,
      currentLevel: 0,
      targetLevel: 3,
      progress: 0,
      status: 'not_started',
      mastered,
      lessons,
      courses,
      certifications: [],
      projects: [],
      books: [],
    });
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProgressService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should compute skill progress across all activity categories and status transitions', () => {
    const skillNone = makeSkill('python', [makeLesson('1', false)], 1, 0);
    const skillHalf = makeSkill('python', [makeLesson('1', true)], 1, 0);
    const skillDone = makeSkill('python', [makeLesson('1', true)], 1, 1);

    expect(skillNone.progress).toBe(0);
    expect(skillNone.status).toBe('not_started');

    expect(skillHalf.progress).toBe(50);
    expect(skillHalf.status).toBe('in_progress');

    expect(skillDone.progress).toBe(100);
    expect(skillDone.status).toBe('completed');
  });

  it('should compute global roadmap progress from total completed activities / total activities', () => {
    const skills = [
      makeSkill('python', [makeLesson('a', true), makeLesson('b', true)], 0, 0), // 2/2 = 100%
      makeSkill('docker', [makeLesson('c', true)], 3, 0), // 1/4 = 25%
      makeSkill('sql', [makeLesson('e', false), makeLesson('f', false)], 2, 0), // 0/4 = 0%
    ];

    const roadmap: Roadmap = {
      id: 'rm-1',
      careerId: 'ai-engineer',
      careerName: 'AI Engineer',
      matchPercentage: 70,
      progress: service.calculateRoadmapProgress(skills),
      createdAt: new Date().toISOString(),
      skills,
    };

    const summary = service.getRoadmapSummary(roadmap);
    expect(summary.totalSkills).toBe(3);
    expect(summary.completedSkills).toBe(1);
    expect(summary.inProgressSkills).toBe(1);
    expect(summary.notStartedSkills).toBe(1);
    expect(summary.totalActivities).toBe(10);
    expect(summary.completedActivities).toBe(3);
    expect(summary.overallProgress).toBe(30); // (3 / 10) * 100
  });

  it('should persist scoped progress per roadmapId and clean it up on deletion', () => {
    service.saveActivityState('rm-a', 'python', 'courses', 'c-1', true);
    service.saveActivityState('rm-b', 'python', 'courses', 'c-1', false);

    const baseRoadmap = (id: string): Roadmap => ({
      id,
      careerId: id,
      careerName: id,
      matchPercentage: 50,
      progress: 0,
      createdAt: new Date().toISOString(),
      skills: [makeSkill('python', [], 1, 0)],
    });

    const restoredA = service.applyStoredProgress({
      ...baseRoadmap('rm-a'),
      skills: [
        {
          ...makeSkill('python', [], 0, 0),
          courses: [{ id: 'c-1', title: 'Course', url: 'https://example.com', source: 'Wikiversity' }],
        },
      ],
    });
    const restoredB = service.applyStoredProgress({
      ...baseRoadmap('rm-b'),
      skills: [
        {
          ...makeSkill('python', [], 0, 0),
          courses: [{ id: 'c-1', title: 'Course', url: 'https://example.com', source: 'Wikiversity' }],
        },
      ],
    });

    expect(restoredA.skills[0].progress).toBe(100);
    expect(restoredB.skills[0].progress).toBe(0);

    service.removeRoadmapProgress('rm-a');
    const afterDeleteA = service.applyStoredProgress({
      ...baseRoadmap('rm-a'),
      skills: [
        {
          ...makeSkill('python', [], 0, 0),
          courses: [{ id: 'c-1', title: 'Course', url: 'https://example.com', source: 'Wikiversity' }],
        },
      ],
    });
    expect(afterDeleteA.skills[0].progress).toBe(0);
  });
});
