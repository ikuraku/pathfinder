// features/career-explorer/career-details/career-details.ts
import { SlicePipe } from '@angular/common';
import { Component, HostListener, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { MatchResult } from '../../../core/models/match-result.model';
import { SkillGap } from '../../../core/models/skill-gap.model';
import { SkillLevel } from '../../../core/models/skill.model';
import { CareerService } from '../../../core/services/career.service';
import { MatchLevelColor } from '../../../shared/directives/match-level-color';
import { MatchPercentagePipe } from '../../../shared/pipes/match-percentage.pipe';

@Component({
  selector: 'app-career-details',
  imports: [SlicePipe, MatchLevelColor, MatchPercentagePipe],
  templateUrl: './career-details.html',
})
export class CareerDetails {
  private careerService = inject(CareerService);

  match = input.required<MatchResult>();
  closed = output<void>();
  chosen = output<void>(); // "Build my roadmap"

  escoOccupation = toSignal(
    toObservable(this.match).pipe(switchMap((m) => this.careerService.getEscoForCareer(m.career))),
    { initialValue: null },
  );

  levelLabels: Record<number, string> = {
    0: 'None', 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced', 4: 'Expert',
  };

  statusStyle(gap: SkillGap): string {
    return gap.status === 'mastered' ? 'bg-pf-green'
      : gap.status === 'improve' ? 'bg-pf-yellow' : 'bg-pf-orange';
  }

  percent(level: number): number {
    return (level / 4) * 100;
  }

  label(level: SkillLevel | number): string {
    return this.levelLabels[level];
  }

  @HostListener('document:keydown.escape')
  close(): void {
    this.closed.emit();
  }
}
