import { TestBed } from '@angular/core/testing';
import { CareerSelectionService } from './career-selection.service';

describe('CareerSelectionService', () => {
  let service: CareerSelectionService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CareerSelectionService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
