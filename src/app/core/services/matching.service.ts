// core/services/matching.service.ts
import { Injectable, inject } from '@angular/core';
import { Observable, combineLatest, map, shareReplay } from 'rxjs';
import { MatchResult } from '../models/match-result.model';
import { rankCareers } from '../utils/matching.util';
import { CareerService } from './career.service';
import { DataCatalogService } from './data-catalog.service';
import { PreferenceService } from './preference.service';
import { SkillService } from './skill.service';
import {debounceTime, distinctUntilChanged, startWith, switchMap} from 'rxjs/operators';
import { buildEscoQueries, computeEscoMatch } from '../utils/matching.util';

import { EscoMatch } from '../models/esco-match';

@Injectable({ providedIn: 'root' })
export class MatchingService {
  private careerService = inject(CareerService);
  private dataCatalog = inject(DataCatalogService);
  private skillService = inject(SkillService);
  private preferenceService = inject(PreferenceService);

  // Se recalcule tout seul quand les compétences ou préférences changent
  matches$: Observable<MatchResult[]> = combineLatest([
    this.careerService.getCareers(),
    this.skillService.skills$,
    this.preferenceService.preferences$,
    this.dataCatalog.getSkillCatalog(),
  ]).pipe(
    map(([careers, skills, prefs, catalog]) =>
      rankCareers(careers, skills, prefs.interests, catalog),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  // imports : debounceTime, distinctUntilChanged, startWith, switchMap
// + buildEscoQueries, computeEscoMatch

// null = chargement en cours
escoMatches$: Observable<EscoMatch[] | null> = combineLatest([
  this.skillService.skills$,
  this.preferenceService.preferences$,
]).pipe(
  debounceTime(500),
  map(([skills, prefs]) => ({ skills, interests: prefs.interests, queries: buildEscoQueries(skills, prefs.interests) })),
  distinctUntilChanged((a, b) => JSON.stringify(a.queries) === JSON.stringify(b.queries)
    && JSON.stringify(a.skills.map((s) => [s.name, s.level])) === JSON.stringify(b.skills.map((s) => [s.name, s.level]))),
  switchMap(({ skills, interests, queries }) =>
    this.careerService.discoverOccupations(queries).pipe(
      map((occs) =>
        occs.map((o) => computeEscoMatch(o, skills, interests)).sort((a, b) => b.score - a.score),
      ),
      startWith(null),
    ),
  ),
  shareReplay({ bufferSize: 1, refCount: true }),
);
}
