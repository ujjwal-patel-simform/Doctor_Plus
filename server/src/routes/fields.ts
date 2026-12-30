import { z } from 'zod';

/** Trimmed, with runs of spaces made one, and at most 100 characters. */
const tidied = (error: string) =>
  z
    .string({ error })
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(z.string().max(100, 'Use 100 characters or fewer.'));

export const requiredText = (missing: string) => tidied(missing).pipe(z.string().min(1, missing));

/** May be left out, which is the same as blank. */
export const optionalText = () => tidied('Enter text.').default('');

const FORMS = [
  'Tablet',
  'Syrup',
  'Capsule',
  'Sachet',
  'Inhaler',
  'Injection',
  'Drops',
  'Cream',
];

/** One of the fixed Forms, in any capitals, or blank. */
export const medicineForm = () =>
  optionalText()
    .transform(
      (value) => FORMS.find((form) => form.toLowerCase() === value.toLowerCase()) ?? value,
    )
    .pipe(z.enum(['', ...FORMS], { error: 'Choose a Form from the list.' }));

export const status = z.enum(['active', 'inactive'], { error: 'Choose active or inactive.' });
