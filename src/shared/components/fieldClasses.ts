// One look for everything the user types in or chooses from (Input, Select, SearchField),
// so a field is recognizable in both themes and they cannot drift apart.
export const FIELD_CLASSES = [
  'rounded-md border border-field-border bg-field py-2 text-text placeholder:text-text-3',
  'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30',
  'aria-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-60',
].join(' ');
