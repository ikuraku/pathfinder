// features/career-explorer/career-page/career-page.ts
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { debounceTime, distinctUntilChanged, map, startWith } from 'rxjs';
import { MatchResult } from '../../../core/models/match-result.model';
import { CareerSelectionService } from '../../../core/services/career-selection.service';
import { FavoriteCareerService } from '../../../core/services/favorite-career.service';
import { MatchingService } from '../../../core/services/matching.service';

import { CareerCard } from '../career-card/career-card';
import { CareerDetails } from '../career-details/career-details';
import { EscoMatch } from '../../../core/models/esco-match';
import { escoToSelection, toSelection } from '../../../core/utils/matching.util';
import { MatchLevelColor } from '../../../shared/directives/match-level-color';
import { MatchPercentagePipe } from '../../../shared/pipes/match-percentage.pipe';

@Component({
  selector: 'app-career-page',
  imports: [ReactiveFormsModule, CareerCard, CareerDetails, MatchLevelColor, MatchPercentagePipe],
  templateUrl: './career-page.html',
})

export class CareerPage {
  private router = inject(Router);
  private selectionService = inject(CareerSelectionService);
  private favoriteService = inject(FavoriteCareerService);

  matches = toSignal(inject(MatchingService).matches$, { initialValue: [] as MatchResult[] });
  favorites = toSignal(this.favoriteService.favorites$, { initialValue: this.favoriteService.snapshot });

  // Recherche réactive : RxJS (debounce) puis conversion en signal
  searchControl = new FormControl('', { nonNullable: true });
  query = toSignal(
    this.searchControl.valueChanges.pipe(
      startWith(''),
      debounceTime(250),
      map((v) => v.trim().toLowerCase()),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );

  domain = signal('all');
  onlyFavorites = signal(false);
  selected = signal<MatchResult | null>(null);

  domains = computed(() => [...new Set(this.matches().map((m) => m.career.domain))]);

  results = computed(() => {
    const q = this.query();
    const favs = this.favorites();
    return this.matches().filter(
      (m) =>
        (this.domain() === 'all' || m.career.domain === this.domain()) &&
        (!this.onlyFavorites() || favs.includes(m.career.id)) &&
        (!q ||
          m.career.title.toLowerCase().includes(q) ||
          m.career.requiredSkills.some((s) => s.name.toLowerCase().includes(q))),
    );
  });

  isFavorite(id: string): boolean {
    return this.favorites().includes(id);
  }

  toggleFavorite(id: string): void {
    this.favoriteService.toggle(id);
  }
  hasNoData = computed(() => {
    const list = this.matches();
    return list.length > 0 && list.every((m) => m.score === 0);
  });
  // Personne 3 écoute CareerSelectionService.selection$
  choose(match: MatchResult): void {
  const selection = toSelection(match);

  this.selectionService.selectCareer(selection);

  this.selected.set(null);

  this.router.navigateByUrl('/roadmaps', { state: { fromCareerExplorer: true } });
}
  // career-page.ts
escoMatches = toSignal(inject(MatchingService).escoMatches$, { initialValue: null });

chooseEsco(m: EscoMatch): void {
  const selection = escoToSelection(m);

  this.selectionService.selectCareer(selection);

  this.router.navigateByUrl('/roadmaps', { state: { fromCareerExplorer: true } });
}
}
