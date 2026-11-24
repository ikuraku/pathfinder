import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatchResult } from '../../../core/models/match-result.model';
import { CareerSelectionService } from '../../../core/services/career-selection.service';
import { MatchingService } from '../../../core/services/matching.service';
import { MatchLevelColor } from '../../../shared/directives/match-level-color';
import { MatchPercentagePipe } from '../../../shared/pipes/match-percentage.pipe';

@Component({
  selector: 'app-skill-gap-page',
  imports: [RouterLink, MatchLevelColor, MatchPercentagePipe],
  templateUrl: './skill-gap-page.html',
})
export class SkillGapPage {
  private selectionService = inject(CareerSelectionService);

  private selection = toSignal(this.selectionService.selection$, {
    initialValue: this.selectionService.snapshot,
  });
  private matches = toSignal(inject(MatchingService).matches$, {
    initialValue: [] as MatchResult[],
  });

  // Métier choisi, avec les écarts recalculés à partir des compétences actuelles
  current = computed(
    () => this.matches().find((m) => m.career.id === this.selection()?.careerId) ?? null,
  );

  missing = computed(() => this.current()?.gaps.filter((g) => g.status === 'missing') ?? []);
  improve = computed(() => this.current()?.gaps.filter((g) => g.status === 'improve') ?? []);
  mastered = computed(() => this.current()?.gaps.filter((g) => g.status === 'mastered') ?? []);

  levelLabels = ['None', 'Beginner', 'Intermediate', 'Advanced', 'Expert'];
}
