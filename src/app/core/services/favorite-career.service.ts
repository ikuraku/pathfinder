import { Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { StorageService } from './storage.service';

const KEY = 'pf_favorite_careers';

@Injectable({ providedIn: 'root' })
export class FavoriteCareerService {
  private storage = inject(StorageService);

  private subject = new BehaviorSubject<string[]>(this.storage.get<string[]>(KEY) ?? []);
  favorites$ = this.subject.asObservable();

  get snapshot(): string[] {
    return this.subject.value;
  }

  toggle(careerId: string): void {
    const next = this.snapshot.includes(careerId)
      ? this.snapshot.filter((id) => id !== careerId)
      : [careerId, ...this.snapshot];
    this.storage.set(KEY, next);
    this.subject.next(next);
  }
}
