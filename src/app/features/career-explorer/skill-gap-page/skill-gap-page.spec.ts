import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SkillGapPage } from './skill-gap-page';

describe('SkillGapPage', () => {
  let component: SkillGapPage;
  let fixture: ComponentFixture<SkillGapPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SkillGapPage],
    }).compileComponents();

    fixture = TestBed.createComponent(SkillGapPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
