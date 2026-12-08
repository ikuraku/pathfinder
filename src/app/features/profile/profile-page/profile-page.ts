import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import {
  DataCatalogService,
  StudyLevelOption,
  StudyYearOption,
} from '../../../core/services/data-catalog.service';
import { StudyLevel, StudyYear, UserProfile } from '../../../core/models/user-profile.model';
import { ProfileOverview } from '../profile-overview/profile-overview';
import { Router } from '@angular/router';

@Component({
  selector: 'app-profile-page',
  imports: [ReactiveFormsModule, ProfileOverview],
  templateUrl: './profile-page.html',
})
export class ProfilePage {
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private profileService = inject(ProfileService);
  private dataCatalog = inject(DataCatalogService);

  profile = toSignal(this.profileService.profile$, {
    initialValue: this.profileService.snapshot,
  });

  editing = signal(false);
  saved = signal(false);

  // The form is shown when there is no profile yet, or when the user clicks "Edit"
  showForm = computed(() => !this.profile() || this.editing());

  private studyLevelsSignal = toSignal(this.dataCatalog.getStudyLevels(), {
    initialValue: [] as StudyLevelOption[],
  });
  private studyYearsSignal = toSignal(this.dataCatalog.getStudyYears(), {
    initialValue: [] as StudyYearOption[],
  });
  private universitiesSignal = toSignal(this.dataCatalog.getUniversities(), {
    initialValue: [] as string[],
  });

  get studyLevels(): StudyLevelOption[] {
    return this.studyLevelsSignal();
  }

  get studyYears(): StudyYearOption[] {
    return this.studyYearsSignal();
  }

  get universities(): string[] {
    return this.universitiesSignal();
  }

  // Custom dropdown state for the university field
  universityOpen = signal(false);
  universityQuery = signal('');

  filteredUniversities = computed(() => {
    const query = this.universityQuery().trim().toLowerCase();
    const list = this.universitiesSignal();
    return query
      ? list.filter((u) => u.toLowerCase().includes(query))
      : list;
  });

  form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    university: ['', [Validators.required, Validators.minLength(2)]],
    phone: ['', Validators.pattern(/^\+?[0-9 ]{8,15}$/)],
    linkedin: ['', Validators.pattern(/^(https?:\/\/)?([\w-]+\.)?linkedin\.com\/.+$/i)],
    github: ['', Validators.pattern(/^(https?:\/\/)?(www\.)?github\.com\/[\w-]+\/?$/i)],
    studyField: ['', Validators.required],
    studyLevel: ['licence' as StudyLevel, Validators.required],
    studyYear: [1 as StudyYear, Validators.required],
    experienceYears: [0, [Validators.required, Validators.min(0), Validators.max(40)]],
    goal: ['', [Validators.required, Validators.maxLength(120)]],
  });

  hasError(field: string, error?: string): boolean {
    const control = this.form.get(field);
    if (!control || !(control.touched || control.dirty)) return false;
    return error ? control.hasError(error) : control.invalid;
  }

  // --- University dropdown ---
  openUniversity(): void {
    this.universityQuery.set(''); // show the full list when the field gets focus
    this.universityOpen.set(true);
  }

  closeUniversity(): void {
    this.universityOpen.set(false);
  }

  onUniversityInput(event: Event): void {
    this.universityQuery.set((event.target as HTMLInputElement).value);
    this.universityOpen.set(true);
  }

  selectUniversity(name: string): void {
    this.form.controls.university.setValue(name);
    this.form.controls.university.markAsDirty();
    this.universityOpen.set(false);
  }

  // --- Profile actions ---
  startEdit(): void {
    const current = this.profile();
    if (current) this.form.patchValue(current);
    this.saved.set(false);
    this.editing.set(true);
  }

  cancelEdit(): void {
    this.editing.set(false);
  }

  save(): void {
  if (this.form.invalid) {
    this.form.markAllAsTouched();
    return;
  }

  this.profileService.updateProfile({
    ...this.profile(),
    ...this.form.getRawValue(),
  } as UserProfile);

  this.router.navigate(['/dashboard']);
}
  updatePhoto(photo: string | null): void {
    const current = this.profile();
    if (!current) return;
    this.profileService.updateProfile({ ...current, photo: photo ?? undefined });
  }
}
