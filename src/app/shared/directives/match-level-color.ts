// shared/directives/match-level-color.ts
import { Directive, computed, input } from '@angular/core';

@Directive({
  selector: '[appMatchLevelColor]',
  host: { '[class]': 'classes()' },
})
export class MatchLevelColor {
  score = input.required<number>({ alias: 'appMatchLevelColor' });

  classes = computed(() => {
    const s = this.score();
    return s >= 70
      ? 'bg-pf-green-light text-pf-green'
      : s >= 40
        ? 'bg-pf-yellow-light text-amber-700'
        : 'bg-pf-orange-light text-pf-orange';
  });
}
