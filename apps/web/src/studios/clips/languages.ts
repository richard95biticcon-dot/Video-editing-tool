import { languageName } from '@cutroom/core';

/** Languages offered by name. Transcribers and Claude know more; these are the ones videos are most often made in. */
const CODES = 'en es fr de pt it nl pl sv da no fi cs ro hu el tr uk ru ar he fa hi ur bn ta te id ms vi th tl ja ko zh';

export const LANGUAGES: { value: string; label: string }[] = CODES.split(' ').map((value) => ({ value, label: languageName(value) })).sort((a, b) => a.label.localeCompare(b.label));
