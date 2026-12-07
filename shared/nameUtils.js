export const normalizePersonName = (value) => {
  if (typeof value !== 'string') return '';

  return value
    .trim()
    .split(/\s+/u)
    .filter(Boolean)
    .map((word) => `${word[0].toUpperCase()}${word.slice(1).toLowerCase()}`)
    .join(' ');
};
