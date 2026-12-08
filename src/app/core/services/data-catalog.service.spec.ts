import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DataCatalogService, JSON_SERVER_URL } from './data-catalog.service';

describe('DataCatalogService', () => {
  let service: DataCatalogService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DataCatalogService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should fetch careers, skillCatalog, skillQuizzes, demoOpportunities, and officialCertifications from json-server', async () => {
    const careersPromise = firstValueFrom(service.getCareers());
    httpMock.expectOne(`${JSON_SERVER_URL}/careers`).flush([
      { id: 'ai-engineer', title: 'AI Engineer', emoji: '🤖', domain: 'Artificial Intelligence', description: 'AI', requiredSkills: [] },
    ]);
    const careers = await careersPromise;
    expect(careers.length).toBe(1);
    expect(careers[0].id).toBe('ai-engineer');

    const catalogPromise = firstValueFrom(service.getSkillCatalog());
    httpMock.expectOne(`${JSON_SERVER_URL}/skillCatalog`).flush([
      { id: 'python', name: 'Python', category: 'technical', logo: 'python' },
    ]);
    const catalog = await catalogPromise;
    expect(catalog[0].id).toBe('python');

    const quizzesPromise = firstValueFrom(service.getSkillQuizzes());
    httpMock.expectOne(`${JSON_SERVER_URL}/skillQuizzes`).flush([
      {
        id: 'python',
        questions: [{ question: 'Q?', options: ['A', 'B'], answer: 0, difficulty: 1 }],
      },
    ]);
    const quizzes = await quizzesPromise;
    expect(quizzes['python'].length).toBe(1);

    const demoPromise = firstValueFrom(service.getDemoOpportunities());
    httpMock.expectOne(`${JSON_SERVER_URL}/demoOpportunities`).flush([]);
    expect(await demoPromise).toEqual([]);

    const certsPromise = firstValueFrom(service.getOfficialCertifications());
    httpMock.expectOne(`${JSON_SERVER_URL}/officialCertifications`).flush([]);
    expect(await certsPromise).toEqual([]);

    const levelsPromise = firstValueFrom(service.getStudyLevels());
    httpMock.expectOne(`${JSON_SERVER_URL}/studyLevels`).flush([
      { id: 'licence', value: 'licence', label: "Bachelor's degree" },
    ]);
    expect(await levelsPromise).toEqual([{ value: 'licence', label: "Bachelor's degree" }]);

    const yearsPromise = firstValueFrom(service.getStudyYears());
    httpMock.expectOne(`${JSON_SERVER_URL}/studyYears`).flush([
      { id: '1', value: 1, label: '1st year' },
    ]);
    expect(await yearsPromise).toEqual([{ value: 1, label: '1st year' }]);

    const uniPromise = firstValueFrom(service.getUniversities());
    httpMock.expectOne(`${JSON_SERVER_URL}/universities`).flush([
      { id: '1', name: 'ENSI' },
    ]);
    expect(await uniPromise).toEqual(['ENSI']);
  });
});
