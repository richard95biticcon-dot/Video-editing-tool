/** Finds the letters on pictures of a film. Each of them takes a few hundredths of a second, which would make the page stutter. */
import { letteringIn, type Lettering } from '@cutroom/core';
import { serve, type Tell } from './calls';

const jobs = {
  find: (_tell: Tell, pictures: readonly ImageData[]): Lettering[][] => pictures.map(letteringIn),
};

export type LetteringJobs = typeof jobs;

serve(jobs);
