import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { ProfileService } from './profile.service';

export const profileGuard: CanMatchFn = async () => {
  const profile = inject(ProfileService);
  const router = inject(Router);
  const current = profile.profile() ?? (await profile.load());
  return current ? true : router.createUrlTree(['/onboarding']);
};

export const onboardingGuard: CanMatchFn = async () => {
  const profile = inject(ProfileService);
  const router = inject(Router);
  const current = profile.profile() ?? (await profile.load());
  return current ? router.createUrlTree(['/home']) : true;
};
