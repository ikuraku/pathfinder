import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, tap } from 'rxjs';
import { Career } from '../models/career.model';
import { Opportunity } from '../models/opportunity.model';
import { QuizQuestion } from '../models/quiz.model';
import { CatalogSkill } from '../models/skill.model';
import { StudyLevel, StudyYear } from '../models/user-profile.model';

export const JSON_SERVER_URL = 'http://localhost:3000';

export interface StudyLevelOption {
  value: StudyLevel;
  label: string;
}

export interface StudyYearOption {
  value: StudyYear;
  label: string;
}

interface UniversityRecord {
  id: string;
  name: string;
}

export interface OfficialCertification {
  id: string;
  title: string;
  provider: string;
  level: string;
  url: string;
  tags: string[];
}

interface SkillQuizRecord {
  id: string;
  questions: QuizQuestion[];
}

@Injectable({
  providedIn: 'root',
})
export class DataCatalogService {
  private http = inject(HttpClient);

  private careers$: Observable<Career[]> | null = null;
  private skillCatalog$: Observable<CatalogSkill[]> | null = null;
  private skillQuizzes$: Observable<Record<string, QuizQuestion[]>> | null = null;
  private demoOpportunities$: Observable<Opportunity[]> | null = null;
  private officialCertifications$: Observable<OfficialCertification[]> | null = null;
  private studyLevels$: Observable<StudyLevelOption[]> | null = null;
  private studyYears$: Observable<StudyYearOption[]> | null = null;
  private universities$: Observable<string[]> | null = null;

  private careersCache: Career[] = [];
  private skillCatalogCache: CatalogSkill[] = [];

  getCareers(): Observable<Career[]> {
    if (!this.careers$) {
      this.careers$ = this.http.get<Career[]>(`${JSON_SERVER_URL}/careers`).pipe(
        tap((list) => {
          this.careersCache = list;
        }),
        catchError(() => of([] as Career[])),
        shareReplay(1),
      );
    }
    return this.careers$;
  }

  getSkillCatalog(): Observable<CatalogSkill[]> {
    if (!this.skillCatalog$) {
      this.skillCatalog$ = this.http
        .get<CatalogSkill[]>(`${JSON_SERVER_URL}/skillCatalog`)
        .pipe(
          tap((list) => {
            this.skillCatalogCache = list;
          }),
          catchError(() => of([] as CatalogSkill[])),
          shareReplay(1),
        );
    }
    return this.skillCatalog$;
  }

  getSkillQuizzes(): Observable<Record<string, QuizQuestion[]>> {
    if (!this.skillQuizzes$) {
      this.skillQuizzes$ = this.http
        .get<SkillQuizRecord[]>(`${JSON_SERVER_URL}/skillQuizzes`)
        .pipe(
          map((rows) => {
            const record: Record<string, QuizQuestion[]> = {};
            for (const row of rows ?? []) {
              if (row?.id && Array.isArray(row.questions)) {
                record[row.id] = row.questions;
              }
            }
            return record;
          }),
          catchError(() => of({} as Record<string, QuizQuestion[]>)),
          shareReplay(1),
        );
    }
    return this.skillQuizzes$;
  }

  getDemoOpportunities(): Observable<Opportunity[]> {
    if (!this.demoOpportunities$) {
      this.demoOpportunities$ = this.http
        .get<Opportunity[]>(`${JSON_SERVER_URL}/demoOpportunities`)
        .pipe(
          catchError(() => of([] as Opportunity[])),
          shareReplay(1),
        );
    }
    return this.demoOpportunities$;
  }

  getOfficialCertifications(): Observable<OfficialCertification[]> {
    if (!this.officialCertifications$) {
      this.officialCertifications$ = this.http
        .get<OfficialCertification[]>(`${JSON_SERVER_URL}/officialCertifications`)
        .pipe(
          catchError(() => of([] as OfficialCertification[])),
          shareReplay(1),
        );
    }
    return this.officialCertifications$;
  }

  getStudyLevels(): Observable<StudyLevelOption[]> {
    if (!this.studyLevels$) {
      this.studyLevels$ = this.http
        .get<StudyLevelOption[]>(`${JSON_SERVER_URL}/studyLevels`)
        .pipe(
          map((rows) => (rows ?? []).map((r) => ({ value: r.value, label: r.label }))),
          catchError(() => of([] as StudyLevelOption[])),
          shareReplay(1),
        );
    }
    return this.studyLevels$;
  }

  getStudyYears(): Observable<StudyYearOption[]> {
    if (!this.studyYears$) {
      this.studyYears$ = this.http
        .get<StudyYearOption[]>(`${JSON_SERVER_URL}/studyYears`)
        .pipe(
          map((rows) => (rows ?? []).map((r) => ({ value: r.value, label: r.label }))),
          catchError(() => of([] as StudyYearOption[])),
          shareReplay(1),
        );
    }
    return this.studyYears$;
  }

  getUniversities(): Observable<string[]> {
    if (!this.universities$) {
      this.universities$ = this.http
        .get<UniversityRecord[]>(`${JSON_SERVER_URL}/universities`)
        .pipe(
          map((rows) => (rows ?? []).map((r) => r.name).filter(Boolean)),
          catchError(() => of([] as string[])),
          shareReplay(1),
        );
    }
    return this.universities$;
  }

  get careersSnapshot(): Career[] {
    return this.careersCache;
  }

  get skillCatalogSnapshot(): CatalogSkill[] {
    return this.skillCatalogCache;
  }
}
