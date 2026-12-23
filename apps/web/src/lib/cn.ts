import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge has to know the project's own utilities (src/styles/index.css), otherwise it would read
 * `text-title` as a text colour and drop it next to `text-fg`.
 */
const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['display', 'title', 'heading', 'subheading', 'body', 'caption', 'eyebrow'] }],
    },
  },
});

/**
 * Joins class names, dropping falsy values, and resolves Tailwind conflicts so the last class wins:
 * `cn('px-4 text-muted', className)` lets a caller's `px-0` or `text-fg` override the default.
 */
export function cn(...values: ClassValue[]): string {
  return merge(clsx(values));
}
