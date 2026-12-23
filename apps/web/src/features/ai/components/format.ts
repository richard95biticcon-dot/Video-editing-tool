/** The noun for a count, without the count: unit(1, 'credit') -> "credit", unit(3, 'credit') -> "credits". */
export const unit = (count: number, singular: string, plural = `${singular}s`): string => (count === 1 ? singular : plural);
