import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable, catchError, filter, from, map, mergeMap, of, shareReplay, switchMap, toArray,
} from 'rxjs';
import { Career } from '../models/career.model';
import { DataCatalogService } from './data-catalog.service';

import { stripHtml } from '../utils/opportunity.util';

const ESCO = 'https://ec.europa.eu/esco/api';

export interface EscoHit {
  uri: string;
  title: string;
}

export interface EscoOccupation {
  uri: string;
  title: string;
  description: string | null;
  essentialSkills: string[];
  optionalSkills: string[];
}

export interface EscoSkillDetail {
  uri: string;
  title: string;
  description: string | null;
  broaderSkills: string[];
  relatedOccupations: string[];
}

// Forme supposée des réponses : à vérifier dans le navigateur
interface EscoSearch {
  _embedded?: { results?: { uri: string; title: string }[] };
}
interface EscoLink {
  uri: string;
  title: string;
}
interface EscoOccupationRaw {
  title?: string;
  description?: { en?: { literal?: string } };
  _links?: { hasEssentialSkill?: EscoLink[]; hasOptionalSkill?: EscoLink[] };
}
interface EscoSkillRaw {
  title?: string;
  prefLabel?: { en?: string };
  description?: { en?: { literal?: string } };
  _links?: {
    broaderSkill?: EscoLink[];
    isEssentialForOccupation?: EscoLink[];
    isOptionalForOccupation?: EscoLink[];
  };
}

@Injectable({ providedIn: 'root' })
export class CareerService {
  private http = inject(HttpClient);
  private dataCatalog = inject(DataCatalogService);
  private occupations = new Map<string, Observable<EscoOccupation | null>>();
  private skillsCache = new Map<string, Observable<EscoSkillDetail | null>>();

  getCareers(): Observable<Career[]> {
    return this.dataCatalog.getCareers();
  }

  // Recherche de métiers dans ESCO
  searchOccupations(text: string): Observable<EscoHit[]> {
    return this.http
      .get<EscoSearch>(`${ESCO}/search`, {
        params: { text, type: 'occupation', language: 'en', limit: '12' },
      })
      .pipe(
        map((res) => (res._embedded?.results ?? []).map((r) => ({ uri: r.uri, title: r.title }))),
        catchError(() => of([] as EscoHit[])),
      );
  }

  // Fiche complète d'un métier : description + compétences (mise en cache)
  getOccupation(uri: string): Observable<EscoOccupation | null> {
    if (!this.occupations.has(uri)) {
      this.occupations.set(
        uri,
        this.http
          .get<EscoOccupationRaw>(`${ESCO}/resource/occupation`, {
            params: { uri, language: 'en' },
          })
          .pipe(
            map((o): EscoOccupation => ({
              uri,
              title: o.title ?? '',
              description: o.description?.en?.literal?.trim() || null,
              essentialSkills: (o._links?.hasEssentialSkill ?? []).map((s) => s.title),
              optionalSkills: (o._links?.hasOptionalSkill ?? []).map((s) => s.title),
            })),
            catchError(() => of(null)),
            shareReplay(1),
          ),
      );
    }
    return this.occupations.get(uri)!;
  }

  // Pour un métier du catalogue : pas d'escoQuery = pas d'appel ESCO (description locale).
  // Sinon on n'accepte qu'un résultat dont le titre contient l'intitulé exact.
  getEscoForCareer(career: Career): Observable<EscoOccupation | null> {
    if (!career.escoQuery) return of(null);

    const query = career.escoQuery.toLowerCase();
    return this.searchOccupations(query).pipe(
      map((hits) => hits.find((h) => h.title.toLowerCase().includes(query)) ?? null),
      switchMap((hit) => (hit ? this.getOccupation(hit.uri) : of(null))),
    );
  }

  // Recherche de compétences dans ESCO
  searchSkills(text: string): Observable<EscoHit[]> {
    return this.http
      .get<EscoSearch>(`${ESCO}/search`, {
        params: { text, type: 'skill', language: 'en', limit: '5' },
      })
      .pipe(
        map((res) => (res._embedded?.results ?? []).map((r) => ({ uri: r.uri, title: r.title }))),
        catchError(() => of([] as EscoHit[])),
      );
  }

  // Fiche détaillée d'une compétence ESCO et relations avec les professions
  getSkillDetails(uri: string): Observable<EscoSkillDetail | null> {
    if (!this.skillsCache.has(uri)) {
      this.skillsCache.set(
        uri,
        this.http
          .get<EscoSkillRaw>(`${ESCO}/resource/skill`, {
            params: { uri, language: 'en' },
          })
          .pipe(
            map((s): EscoSkillDetail => {
              const rawDesc = s.description?.en?.literal?.trim();
              const related = [
                ...(s._links?.isEssentialForOccupation ?? []),
                ...(s._links?.isOptionalForOccupation ?? []),
              ]
                .map((o) => o.title)
                .filter(Boolean);
              return {
                uri,
                title: s.title ?? s.prefLabel?.en ?? '',
                description: rawDesc ? stripHtml(rawDesc) : null,
                broaderSkills: (s._links?.broaderSkill ?? []).map((b) => b.title).slice(0, 4),
                relatedOccupations: [...new Set(related)].slice(0, 5),
              };
            }),
            catchError(() => of(null)),
            shareReplay(1),
          ),
      );
    }
    return this.skillsCache.get(uri)!;
  }

  // Recherche de certifications / qualifications officielles dans ESCO
  searchQualifications(text: string): Observable<EscoHit[]> {
    return this.http
      .get<EscoSearch>(`${ESCO}/search`, {
        params: { text, type: 'qualification', language: 'en', limit: '4' },
      })
      .pipe(
        map((res) => (res._embedded?.results ?? []).map((r) => ({ uri: r.uri, title: r.title }))),
        catchError(() => of([] as EscoHit[])),
      );
  }

  // Découverte dynamique à partir de plusieurs requêtes
  discoverOccupations(queries: string[]): Observable<EscoOccupation[]> {
    if (!queries.length) return of([]);
    return from(queries).pipe(
      mergeMap((q) => this.searchOccupations(q), 3), // 3 requêtes en parallèle max
      toArray(),
      map((lists) => {
        const unique = new Map<string, EscoHit>();
        lists.flat().forEach((h) => unique.set(h.uri, h));
        return [...unique.values()].slice(0, 15);
      }),
      switchMap((hits) =>
        from(hits).pipe(
          mergeMap((h) => this.getOccupation(h.uri), 4),
          filter((o): o is EscoOccupation => o !== null),
          toArray(),
        ),
      ),
    );
  }
}
