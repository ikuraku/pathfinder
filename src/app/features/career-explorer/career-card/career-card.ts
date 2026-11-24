// features/career-explorer/career-card/career-card.ts
import { Component, input, output } from '@angular/core';
import { MatchResult } from '../../../core/models/match-result.model';
import { MatchLevelColor } from '../../../shared/directives/match-level-color';
import { MatchPercentagePipe } from '../../../shared/pipes/match-percentage.pipe';

@Component({
  selector: 'app-career-card',
  imports: [MatchLevelColor, MatchPercentagePipe],
  templateUrl: './career-card.html',
  host: { class: 'block' },
})
export class CareerCard {
  match = input.required<MatchResult>();
  favorite = input(false);
  toggleFavorite = output<void>();
  open = output<void>();

  count(status: 'mastered' | 'improve' | 'missing'): number {
    return this.match().gaps.filter((g) => g.status === status).length;
  }
}
