import { TestBed } from '@angular/core/testing';
import { FavoriteCareerService } from './favorite-career.service';

describe('FavoriteCareerService', () => {
  let service: FavoriteCareerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(FavoriteCareerService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
