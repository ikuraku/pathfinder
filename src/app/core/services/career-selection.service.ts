// core/services/career-selection.service.ts  → ce que la Personne 3 consomme
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CareerSelection } from '../models/career-selection.model';
import { StorageService } from './storage.service';

const KEY = 'pf_career_selection';

@Injectable({ providedIn: 'root' })
export class CareerSelectionService {
  private storage = inject(StorageService);

  private subject = new BehaviorSubject<CareerSelection | null>(
    this.storage.get<CareerSelection>(KEY),
  );
  selection$ = this.subject.asObservable();

  get snapshot(): CareerSelection | null {
    return this.subject.value;
  }

  selectCareer(selection: CareerSelection): void {
    this.storage.set(KEY, selection);
    this.subject.next(selection);
  }

  clear(): void {
    this.storage.remove(KEY);
    this.subject.next(null);
  }
}
