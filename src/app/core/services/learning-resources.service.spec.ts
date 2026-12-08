import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { LearningResourcesService } from './learning-resources.service';

describe('LearningResourcesService', () => {
  let service: LearningResourcesService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LearningResourcesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should aggregate real API resources across all 5 categories', async () => {
    const promise = firstValueFrom(
      service.fetchResourcesForSkill('Python', 'Data Scientist', 'Data Science', true),
    );

    const escoSearch = httpMock.expectOne((req) =>
      req.url.includes('ec.europa.eu/esco/api/search') && req.params.get('type') === 'skill',
    );
    escoSearch.flush({
      _embedded: {
        results: [{ uri: 'http://data.europa.eu/esco/skill/python', title: 'Python' }],
      },
    });

    const ghReq = httpMock.expectOne((req) =>
      req.url.includes('api.github.com/search/repositories'),
    );
    ghReq.flush({
      items: [
        {
          id: 101,
          name: 'python-ml-starter',
          full_name: 'org/python-ml-starter',
          html_url: 'https://github.com/org/python-ml-starter',
          description: 'Starter ML project in Python',
          stargazers_count: 420,
          language: 'Python',
          owner: { login: 'org' },
        },
      ],
    });

    const olReq = httpMock.expectOne((req) => req.url.includes('openlibrary.org/search.json'));
    olReq.flush({
      docs: [
        {
          key: '/works/OL123W',
          title: 'Fluent Python',
          author_name: ['Luciano Ramalho'],
          first_publish_year: 2015,
          cover_i: 999,
          edition_count: 3,
        },
      ],
    });

    const devtoReq = httpMock.expectOne((req) => req.url.includes('dev.to/api/articles'));
    devtoReq.flush([
      {
        id: 201,
        title: 'Python Data Pipelines Step by Step',
        description: 'Build clean pipelines',
        url: 'https://dev.to/author/python-pipelines',
        reading_time_minutes: 8,
        user: { name: 'Dev Author' },
      },
    ]);

    const wbReq = httpMock.expectOne((req) => req.url.includes('en.wikibooks.org/w/api.php'));
    wbReq.flush({
      query: {
        search: [{ pageid: 1, title: 'Python Programming', snippet: 'Learn Python basics' }],
      },
    });

    const wvReq = httpMock.expectOne((req) => req.url.includes('en.wikiversity.org/w/api.php'));
    wvReq.flush({
      query: {
        search: [{ pageid: 2, title: 'Introduction to Python', snippet: 'Open course' }],
      },
    });

    const oaReq = httpMock.expectOne((req) => req.url.includes('api.openalex.org/works'));
    oaReq.flush({
      results: [],
    });

    const escoQual = httpMock.expectOne((req) =>
      req.url.includes('ec.europa.eu/esco/api/search') && req.params.get('type') === 'qualification',
    );
    escoQual.flush({ _embedded: { results: [] } });

    const officialCerts = httpMock.expectOne('http://localhost:3000/officialCertifications');
    officialCerts.flush([
      {
        id: 'cert-python-pcep',
        title: 'PCEP – Certified Entry-Level Python Programmer',
        provider: 'Python Institute',
        level: 'Entry',
        url: 'https://pythoninstitute.org/pcep',
        tags: ['python', 'data science'],
      },
    ]);

    const escoSkillDetail = httpMock.expectOne((req) =>
      req.url.includes('ec.europa.eu/esco/api/resource/skill'),
    );
    escoSkillDetail.flush({
      title: 'Python',
      description: { en: { literal: '<p>General-purpose programming language.</p>' } },
      _links: {
        isEssentialForOccupation: [{ uri: 'occ-1', title: 'Data Scientist' }],
      },
    });

    const bundle = await promise;
    expect(bundle.lessons.length).toBeGreaterThanOrEqual(2);
    expect(bundle.courses.length).toBeGreaterThanOrEqual(1);
    expect(bundle.projects.length).toBe(1);
    expect(bundle.books.length).toBe(1);
    expect(bundle.certifications.length).toBe(1);
    expect(bundle.escoDetail?.description).toBe('General-purpose programming language.');
  });

  it('should handle API errors and empty results without throwing or faking data', async () => {
    const promise = firstValueFrom(
      service.fetchResourcesForSkill('ObscureSkill', 'Custom Career', '', true),
    );

    httpMock
      .expectOne((req) => req.url.includes('ec.europa.eu/esco/api/search') && req.params.get('type') === 'skill')
      .flush({}, { status: 503, statusText: 'Unavailable' });

    httpMock
      .expectOne((req) => req.url.includes('api.github.com/search/repositories'))
      .flush({}, { status: 403, statusText: 'Rate Limit' });

    httpMock
      .expectOne((req) => req.url.includes('openlibrary.org/search.json'))
      .flush({ docs: [] });
    // fallback Open Library query since domain was empty? No, refineBookQuery returns skillName directly when single-word without domain
    // Wait: let's handle any remaining requests cleanly:
    httpMock.expectOne((req) => req.url.includes('dev.to/api/articles')).flush([]);
    httpMock.expectOne((req) => req.url.includes('en.wikibooks.org/w/api.php')).flush({ query: { search: [] } });
    httpMock.expectOne((req) => req.url.includes('en.wikiversity.org/w/api.php')).flush({ query: { search: [] } });
    httpMock.expectOne((req) => req.url.includes('api.openalex.org/works')).flush({ results: [] });
    httpMock
      .expectOne((req) => req.url.includes('ec.europa.eu/esco/api/search') && req.params.get('type') === 'qualification')
      .flush({ _embedded: { results: [] } });
    httpMock.expectOne('http://localhost:3000/officialCertifications').flush([]);

    const bundle = await promise;
    expect(bundle.lessons).toEqual([]);
    expect(bundle.projects).toEqual([]);
    expect(bundle.books).toEqual([]);
    expect(bundle.certifications).toEqual([]);
    expect(bundle.statuses.some((s) => s.status === 'error')).toBe(true);
    expect(bundle.statuses.some((s) => s.status === 'empty')).toBe(true);
  });
});
