// shared/pipes/match-percentage.pipe.ts
import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'matchPercentage' })
export class MatchPercentagePipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    const v = Math.max(0, Math.min(100, Math.round(value ?? 0)));
    return `${v}%`;
  }
}
