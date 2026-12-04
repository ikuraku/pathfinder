import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  forkJoin,
  map,
  of,
  shareReplay,
  switchMap,
  timeout,
} from 'rxjs';
import {
  LearningResourceItem,
  ResourceCategory,
  ResourceSourceStatus,
  RoadmapLesson,
} from '../models/roadmap-skill.model';
import { containsWord, safeUrl, stripHtml, truncate } from '../utils/opportunity.util';
import { CareerService, EscoSkillDetail } from './career.service';
import { StorageService } from './storage.service';

export interface SkillResourcesBundle {
  escoDetail: EscoSkillDetail | null;
  lessons: RoadmapLesson[];
  courses: LearningResourceItem[];
  certifications: LearningResourceItem[];
  projects: LearningResourceItem[];
  books: LearningResourceItem[];
  statuses: ResourceSourceStatus[];
}

interface SourceFetchResult<T> {
  items: T[];
  status: ResourceSourceStatus;
}

interface GitHubRepoRaw {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  language: string | null;
  owner?: { login?: string };
}

interface OpenLibraryDocRaw {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  edition_count?: number;
}

interface DevToArticleRaw {
  id: number;
  title: string;
  description?: string;
  url: string;
  reading_time_minutes?: number;
  positive_reactions_count?: number;
  user?: { name?: string };
}

interface MediaWikiSearchRaw {
  query?: {
    search?: {
      pageid: number;
      title: string;
      snippet?: string;
    }[];
  };
}

interface OpenAlexWorkRaw {
  id: string;
  title?: string;
  publication_year?: number;
  primary_location?: {
    landing_page_url?: string;
    source?: { display_name?: string };
  };
  open_access?: { oa_url?: string };
  authorships?: { author?: { display_name?: string } }[];
}

interface OfficialCertificationRaw {
  id: string;
  title: string;
  provider: string;
  level: string;
  url: string;
  tags: string[];
}

const CACHE_PREFIX = 'pf_skill_resources_v1_';
const CACHE_TTL = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

const DEVTO_TAG_ALIASES: Record<string, string> = {
  'c++': 'cpp',
  'c#': 'csharp',
  'node.js': 'node',
  'vue.js': 'vue',
  'spring boot': 'springboot',
  'tailwind css': 'tailwindcss',
  postgresql: 'postgres',
  'google cloud': 'gcp',
  'microsoft azure': 'azure',
  'cloud computing': 'cloud',
  'problem solving': 'productivity',
  'time management': 'productivity',
  'critical thinking': 'career',
  communication: 'career',
  leadership: 'leadership',
  teamwork: 'career',
  creativity: 'creativity',
  adaptability: 'career',
};

@Injectable({
  providedIn: 'root',
})
export class LearningResourcesService {
  private http = inject(HttpClient);
  private careerService = inject(CareerService);
  private storage = inject(StorageService);

  private officialCerts$: Observable<OfficialCertificationRaw[]> | null = null;

  /**
   * Fetch real learning resources from external APIs for a specific skill and target career.
   * Uses localStorage cache when available and healthy unless forceRefresh is true.
   */
  fetchResourcesForSkill(
    skillName: string,
    careerName: string,
    careerDomain = '',
    forceRefresh = false,
  ): Observable<SkillResourcesBundle> {
    const cacheKey = this.buildCacheKey(skillName, careerDomain || careerName);
    if (!forceRefresh) {
      const cached = this.storage.get<{ time: number; bundle: SkillResourcesBundle }>(cacheKey);
      if (cached && Date.now() - cached.time < CACHE_TTL) {
        return of(cached.bundle);
      }
    }

    return forkJoin({
      esco: this.fetchEscoSkill(skillName),
      projects: this.fetchGitHubProjects(skillName, careerDomain || careerName),
      books: this.fetchOpenLibraryBooks(skillName, careerDomain),
      devto: this.fetchDevToTutorials(skillName),
      wikibooks: this.fetchMediaWikiResources(
        'https://en.wikibooks.org/w/api.php',
        'https://en.wikibooks.org/wiki/',
        'Wikibooks',
        'lessons',
        skillName,
      ),
      wikiversity: this.fetchMediaWikiResources(
        'https://en.wikiversity.org/w/api.php',
        'https://en.wikiversity.org/wiki/',
        'Wikiversity',
        'courses',
        skillName,
      ),
      openAlex: this.fetchOpenAlexCourses(skillName, careerDomain),
      escoQuals: this.fetchEscoQualifications(skillName),
      officialCerts: this.fetchOfficialCatalogCertifications(skillName, careerName, careerDomain),
    }).pipe(
      map((res) => {
        const lessons = this.buildProgressiveLessons(
          skillName,
          res.wikibooks.items,
          res.devto.items,
          res.wikiversity.items,
          res.esco.detail,
        );

        const lessonUrls = new Set(lessons.map((l) => l.url).filter(Boolean));
        const courses = this.dedupeResources([
          ...res.wikiversity.items,
          ...res.devto.items.filter((item) => !lessonUrls.has(item.url)),
          ...res.openAlex.items,
        ]).slice(0, 5);

        const certifications = this.dedupeResources([
          ...res.officialCerts.items,
          ...res.escoQuals.items,
        ]).slice(0, 5);

        const statuses: ResourceSourceStatus[] = [
          res.esco.status,
          this.summarizeCategoryStatus('lessons', 'DEV.to & Wikibooks', lessons.length, [
            res.devto.status,
            res.wikibooks.status,
          ]),
          this.summarizeCategoryStatus('courses', 'Wikiversity & OpenAlex', courses.length, [
            res.wikiversity.status,
            res.openAlex.status,
            res.devto.status,
          ]),
          res.projects.status,
          res.books.status,
          this.summarizeCategoryStatus(
            'certifications',
            'ESCO Qualifications & Official Catalog',
            certifications.length,
            [res.escoQuals.status, res.officialCerts.status],
          ),
        ];

        const bundle: SkillResourcesBundle = {
          escoDetail: res.esco.detail,
          lessons,
          courses,
          certifications,
          projects: res.projects.items,
          books: res.books.items,
          statuses,
        };

        const hasHardError = statuses.some((s) => s.status === 'error');
        if (!hasHardError) {
          this.storage.set(cacheKey, { time: Date.now(), bundle });
        }

        return bundle;
      }),
    );
  }

  private buildCacheKey(skillName: string, context: string): string {
    const slug = `${skillName}_${context}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 64);
    return `${CACHE_PREFIX}${slug}`;
  }

  private fetchEscoSkill(
    skillName: string,
  ): Observable<{ detail: EscoSkillDetail | null; status: ResourceSourceStatus }> {
    return this.careerService.searchSkills(skillName).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      switchMap((hits) => {
        if (!hits.length) {
          return of({
            detail: null,
            status: {
              category: 'lessons' as ResourceCategory,
              source: 'ESCO API',
              status: 'empty' as const,
              message: `No ESCO skill concept found for "${skillName}".`,
            },
          });
        }
        const bestHit =
          hits.find((h) => h.title.toLowerCase() === skillName.toLowerCase()) ?? hits[0];
        return this.careerService.getSkillDetails(bestHit.uri).pipe(
          timeout(REQUEST_TIMEOUT_MS),
          map((detail) => ({
            detail,
            status: {
              category: 'lessons' as ResourceCategory,
              source: 'ESCO API',
              status: detail ? ('ok' as const) : ('empty' as const),
              message: detail ? undefined : `ESCO returned no details for "${skillName}".`,
            },
          })),
        );
      }),
      catchError(() =>
        of({
          detail: null,
          status: {
            category: 'lessons' as ResourceCategory,
            source: 'ESCO API',
            status: 'error' as const,
            message: 'ESCO API is temporarily unavailable.',
          },
        }),
      ),
    );
  }

  private fetchGitHubProjects(
    skillName: string,
    context: string,
  ): Observable<SourceFetchResult<LearningResourceItem>> {
    const primaryQuery = `${skillName} ${context} project`;
    return this.queryGitHub(primaryQuery).pipe(
      switchMap((items) => {
        if (items.length > 0) return of(items);
        return this.queryGitHub(`${skillName} tutorial`);
      }),
      map((items) => ({
        items,
        status: {
          category: 'projects' as ResourceCategory,
          source: 'GitHub API',
          status: items.length ? ('ok' as const) : ('empty' as const),
          message: items.length
            ? undefined
            : `No public GitHub repositories found for "${skillName}".`,
        },
      })),
      catchError(() =>
        of({
          items: [] as LearningResourceItem[],
          status: {
            category: 'projects' as ResourceCategory,
            source: 'GitHub API',
            status: 'error' as const,
            message:
              'GitHub API could not be reached or rate limit was reached. Try refreshing shortly.',
          },
        }),
      ),
    );
  }

  private queryGitHub(query: string): Observable<LearningResourceItem[]> {
    return this.http
      .get<{ items?: GitHubRepoRaw[] }>('https://api.github.com/search/repositories', {
        params: {
          q: query,
          sort: 'stars',
          order: 'desc',
          per_page: '4',
        },
      })
      .pipe(
        timeout(REQUEST_TIMEOUT_MS),
        map((res) =>
          (res.items ?? [])
            .filter((repo) => !!safeUrl(repo.html_url))
            .slice(0, 4)
            .map(
              (repo): LearningResourceItem => ({
                id: `gh-${repo.id}`,
                title: repo.full_name || repo.name,
                url: safeUrl(repo.html_url),
                source: 'GitHub',
                description: repo.description ? truncate(repo.description, 140) : undefined,
                authorOrOwner: repo.owner?.login,
                meta: `★ ${repo.stargazers_count.toLocaleString()}${repo.language ? ` · ${repo.language}` : ''}`,
              }),
            ),
        ),
      );
  }

  private fetchOpenLibraryBooks(
    skillName: string,
    domain: string,
  ): Observable<SourceFetchResult<LearningResourceItem>> {
    const refined = this.refineBookQuery(skillName, domain);
    return this.queryOpenLibrary(refined).pipe(
      switchMap((items) => {
        if (items.length > 0 || refined === skillName) return of(items);
        return this.queryOpenLibrary(skillName);
      }),
      map((items) => ({
        items,
        status: {
          category: 'books' as ResourceCategory,
          source: 'Open Library API',
          status: items.length ? ('ok' as const) : ('empty' as const),
          message: items.length
            ? undefined
            : `No books found on Open Library for "${skillName}".`,
        },
      })),
      catchError(() =>
        of({
          items: [] as LearningResourceItem[],
          status: {
            category: 'books' as ResourceCategory,
            source: 'Open Library API',
            status: 'error' as const,
            message: 'Open Library API could not be reached.',
          },
        }),
      ),
    );
  }

  private refineBookQuery(skillName: string, domain: string): string {
    const lower = skillName.trim().toLowerCase();
    const ambiguousSingleWords = new Set(['python', 'c', 'go', 'rust', 'java', 'git', 'bash', 'sql']);
    if (ambiguousSingleWords.has(lower)) {
      return `${skillName} programming`;
    }
    if (domain && skillName.split(/\s+/).length === 1) {
      return `${skillName} ${domain}`;
    }
    return skillName;
  }

  private queryOpenLibrary(query: string): Observable<LearningResourceItem[]> {
    return this.http
      .get<{ docs?: OpenLibraryDocRaw[] }>('https://openlibrary.org/search.json', {
        params: {
          q: query,
          fields: 'key,title,author_name,first_publish_year,cover_i,edition_count',
          limit: '4',
        },
      })
      .pipe(
        timeout(REQUEST_TIMEOUT_MS),
        map((res) =>
          (res.docs ?? [])
            .filter((doc) => !!doc.key && !!doc.title)
            .slice(0, 4)
            .map(
              (doc): LearningResourceItem => ({
                id: `ol-${doc.key}`,
                title: doc.title,
                url: `https://openlibrary.org${doc.key}`,
                source: 'Open Library',
                authorOrOwner: doc.author_name?.[0] ?? 'Unknown author',
                meta: [
                  doc.first_publish_year ? `${doc.first_publish_year}` : null,
                  doc.edition_count ? `${doc.edition_count} editions` : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
                coverUrl: doc.cover_i
                  ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-S.jpg`
                  : undefined,
              }),
            ),
        ),
      );
  }

  private fetchDevToTutorials(
    skillName: string,
  ): Observable<SourceFetchResult<LearningResourceItem>> {
    const tag = this.toDevToTag(skillName);
    return this.http
      .get<DevToArticleRaw[]>('https://dev.to/api/articles', {
        params: {
          tag,
          top: '365',
          per_page: '5',
        },
      })
      .pipe(
        timeout(REQUEST_TIMEOUT_MS),
        map((articles) => {
          const items = (articles ?? [])
            .filter((a) => !!safeUrl(a.url))
            .slice(0, 5)
            .map(
              (a): LearningResourceItem => ({
                id: `devto-${a.id}`,
                title: a.title,
                url: safeUrl(a.url),
                source: 'DEV.to',
                description: a.description ? truncate(a.description, 130) : undefined,
                authorOrOwner: a.user?.name,
                meta: a.reading_time_minutes ? `${a.reading_time_minutes} min read` : undefined,
              }),
            );
          return {
            items,
            status: {
              category: 'courses' as ResourceCategory,
              source: 'DEV.to API',
              status: items.length ? ('ok' as const) : ('empty' as const),
              message: items.length ? undefined : `No DEV.to guides found for "${skillName}".`,
            },
          };
        }),
        catchError(() =>
          of({
            items: [] as LearningResourceItem[],
            status: {
              category: 'courses' as ResourceCategory,
              source: 'DEV.to API',
              status: 'error' as const,
              message: 'DEV.to API is temporarily unavailable.',
            },
          }),
        ),
      );
  }

  private toDevToTag(skillName: string): string {
    const lower = skillName.trim().toLowerCase();
    if (DEVTO_TAG_ALIASES[lower]) return DEVTO_TAG_ALIASES[lower];
    return lower.replace(/[^a-z0-9]/g, '');
  }

  private fetchMediaWikiResources(
    endpoint: string,
    articleBaseUrl: string,
    sourceName: string,
    category: ResourceCategory,
    skillName: string,
  ): Observable<SourceFetchResult<LearningResourceItem>> {
    return this.http
      .get<MediaWikiSearchRaw>(endpoint, {
        params: {
          action: 'query',
          list: 'search',
          srsearch: skillName,
          srlimit: '4',
          format: 'json',
          origin: '*',
        },
      })
      .pipe(
        timeout(REQUEST_TIMEOUT_MS),
        map((res) => {
          const hits = res.query?.search ?? [];
          const items = hits.slice(0, 4).map(
            (hit): LearningResourceItem => ({
              id: `${sourceName.toLowerCase()}-${hit.pageid}`,
              title: hit.title,
              url: `${articleBaseUrl}${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
              source: sourceName,
              description: hit.snippet ? truncate(stripHtml(hit.snippet), 130) : undefined,
            }),
          );
          return {
            items,
            status: {
              category,
              source: `${sourceName} API`,
              status: items.length ? ('ok' as const) : ('empty' as const),
              message: items.length
                ? undefined
                : `No ${sourceName} modules found for "${skillName}".`,
            },
          };
        }),
        catchError(() =>
          of({
            items: [] as LearningResourceItem[],
            status: {
              category,
              source: `${sourceName} API`,
              status: 'error' as const,
              message: `${sourceName} API could not be reached.`,
            },
          }),
        ),
      );
  }

  private fetchOpenAlexCourses(
    skillName: string,
    domain: string,
  ): Observable<SourceFetchResult<LearningResourceItem>> {
    const search = domain ? `${skillName} ${domain} introduction` : `${skillName} tutorial`;
    return this.http
      .get<{ results?: OpenAlexWorkRaw[] }>('https://api.openalex.org/works', {
        params: {
          search,
          filter: 'is_oa:true',
          'per-page': '3',
        },
      })
      .pipe(
        timeout(REQUEST_TIMEOUT_MS),
        map((res) => {
          const items = (res.results ?? [])
            .map((w): LearningResourceItem | null => {
              const url = safeUrl(
                w.open_access?.oa_url ?? w.primary_location?.landing_page_url ?? '',
              );
              if (!url || !w.title) return null;
              return {
                id: `openalex-${w.id}`,
                title: w.title,
                url,
                source: 'OpenAlex',
                authorOrOwner: w.authorships?.[0]?.author?.display_name,
                meta: [
                  w.primary_location?.source?.display_name,
                  w.publication_year ? `${w.publication_year}` : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
              };
            })
            .filter((item): item is LearningResourceItem => item !== null);
          return {
            items,
            status: {
              category: 'courses' as ResourceCategory,
              source: 'OpenAlex API',
              status: items.length ? ('ok' as const) : ('empty' as const),
              message: items.length
                ? undefined
                : `No open-access course works found on OpenAlex for "${skillName}".`,
            },
          };
        }),
        catchError(() =>
          of({
            items: [] as LearningResourceItem[],
            status: {
              category: 'courses' as ResourceCategory,
              source: 'OpenAlex API',
              status: 'error' as const,
              message: 'OpenAlex API could not be reached.',
            },
          }),
        ),
      );
  }

  private fetchEscoQualifications(
    skillName: string,
  ): Observable<SourceFetchResult<LearningResourceItem>> {
    return this.careerService.searchQualifications(skillName).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      map((hits) => {
        const items = hits.slice(0, 3).map(
          (hit): LearningResourceItem => ({
            id: `esco-qual-${hit.uri}`,
            title: hit.title,
            url: `https://esco.ec.europa.eu/en/classification/qualification?uri=${encodeURIComponent(hit.uri)}`,
            source: 'ESCO Qualifications',
            provider: 'European Commission (ESCO)',
            meta: 'Official EU Qualification',
          }),
        );
        return {
          items,
          status: {
            category: 'certifications' as ResourceCategory,
            source: 'ESCO Qualifications API',
            status: items.length ? ('ok' as const) : ('empty' as const),
            message: items.length
              ? undefined
              : `No ESCO qualification matched "${skillName}".`,
          },
        };
      }),
      catchError(() =>
        of({
          items: [] as LearningResourceItem[],
          status: {
            category: 'certifications' as ResourceCategory,
            source: 'ESCO Qualifications API',
            status: 'error' as const,
            message: 'ESCO Qualifications API could not be reached.',
          },
        }),
      ),
    );
  }

  private fetchOfficialCatalogCertifications(
    skillName: string,
    careerName: string,
    careerDomain: string,
  ): Observable<SourceFetchResult<LearningResourceItem>> {
    return this.loadOfficialCertifications().pipe(
      map((certs) => {
        const skillLower = skillName.trim().toLowerCase();
        const domainLower = careerDomain.trim().toLowerCase();
        const careerLower = careerName.trim().toLowerCase();

        const scored = certs
          .map((cert) => {
            let score = 0;
            if (cert.tags.some((t) => t === skillLower || containsWord(skillLower, t))) {
              score += 5;
            }
            if (cert.title.toLowerCase().includes(skillLower)) {
              score += 3;
            }
            if (domainLower && cert.tags.some((t) => t === domainLower || containsWord(domainLower, t))) {
              score += 2;
            }
            if (careerLower && cert.tags.some((t) => containsWord(careerLower, t))) {
              score += 1;
            }
            return { cert, score };
          })
          .filter((entry) => entry.score >= 5)
          .sort((a, b) => b.score - a.score)
          .slice(0, 4)
          .map(
            ({ cert }): LearningResourceItem => ({
              id: cert.id,
              title: cert.title,
              url: safeUrl(cert.url),
              source: 'Official Catalog',
              provider: cert.provider,
              meta: `${cert.provider} · ${cert.level}`,
            }),
          );

        return {
          items: scored,
          status: {
            category: 'certifications' as ResourceCategory,
            source: 'Official Certification Catalog',
            status: scored.length ? ('ok' as const) : ('empty' as const),
            message: scored.length
              ? undefined
              : `No official certification mapped directly to "${skillName}".`,
          },
        };
      }),
      catchError(() =>
        of({
          items: [] as LearningResourceItem[],
          status: {
            category: 'certifications' as ResourceCategory,
            source: 'Official Certification Catalog',
            status: 'error' as const,
            message: 'Could not load official certifications catalog.',
          },
        }),
      ),
    );
  }

  private loadOfficialCertifications(): Observable<OfficialCertificationRaw[]> {
    if (!this.officialCerts$) {
      this.officialCerts$ = this.http
        .get<OfficialCertificationRaw[]>('/data/official-certifications.json')
        .pipe(
          catchError(() => of([] as OfficialCertificationRaw[])),
          shareReplay(1),
        );
    }
    return this.officialCerts$;
  }

  private buildProgressiveLessons(
    skillName: string,
    wikibooks: LearningResourceItem[],
    devto: LearningResourceItem[],
    wikiversity: LearningResourceItem[],
    escoDetail: EscoSkillDetail | null,
  ): RoadmapLesson[] {
    const lessons: RoadmapLesson[] = [];
    const seenUrls = new Set<string>();

    // Step 1: Foundational concept from Wikibooks or ESCO
    if (wikibooks.length > 0) {
      for (const wb of wikibooks.slice(0, 2)) {
        if (seenUrls.has(wb.url)) continue;
        seenUrls.add(wb.url);
        lessons.push({
          id: wb.id,
          title: wb.title,
          type: 'documentation',
          description: wb.description ?? `Foundational study guide for ${skillName}`,
          source: wb.source,
          url: wb.url,
          stepOrder: lessons.length + 1,
          completed: false,
        });
      }
    } else if (escoDetail?.description) {
      const escoUrl = `https://esco.ec.europa.eu/en/classification/skill?uri=${encodeURIComponent(escoDetail.uri)}`;
      seenUrls.add(escoUrl);
      lessons.push({
        id: `esco-lesson-${escoDetail.uri}`,
        title: `Understand ${escoDetail.title || skillName} (ESCO Standard)`,
        type: 'documentation',
        description: truncate(escoDetail.description, 160),
        source: 'ESCO',
        url: escoUrl,
        stepOrder: 1,
        completed: false,
      });
    }

    // Subsequent progressive lessons from DEV.to guides
    for (const article of devto.slice(0, 3)) {
      if (seenUrls.has(article.url)) continue;
      seenUrls.add(article.url);
      lessons.push({
        id: article.id,
        title: article.title,
        type: 'lesson',
        description: article.description ?? article.meta,
        source: article.source,
        url: article.url,
        stepOrder: lessons.length + 1,
        completed: false,
      });
    }

    // If neither Wikibooks nor DEV.to yielded lessons, use Wikiversity modules
    if (lessons.length === 0) {
      for (const wv of wikiversity.slice(0, 3)) {
        if (seenUrls.has(wv.url)) continue;
        seenUrls.add(wv.url);
        lessons.push({
          id: wv.id,
          title: wv.title,
          type: 'course',
          description: wv.description ?? `Learning module for ${skillName}`,
          source: wv.source,
          url: wv.url,
          stepOrder: lessons.length + 1,
          completed: false,
        });
      }
    }

    return lessons.slice(0, 5);
  }

  private dedupeResources(items: LearningResourceItem[]): LearningResourceItem[] {
    const seen = new Set<string>();
    const result: LearningResourceItem[] = [];
    for (const item of items) {
      const key = item.url || item.id;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(item);
    }
    return result;
  }

  private summarizeCategoryStatus(
    category: ResourceCategory,
    source: string,
    count: number,
    upstream: ResourceSourceStatus[],
  ): ResourceSourceStatus {
    if (count > 0) {
      return { category, source, status: 'ok' };
    }
    const errored = upstream.filter((s) => s.status === 'error');
    if (errored.length === upstream.length && errored.length > 0) {
      return {
        category,
        source,
        status: 'error',
        message: `${source} could not be reached right now.`,
      };
    }
    return {
      category,
      source,
      status: 'empty',
      message: `No ${category} returned by ${source}.`,
    };
  }
}
