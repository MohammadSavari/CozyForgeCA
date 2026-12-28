// What a form's action answers, and how it reads a field.

export interface Answer { problem?: string; done?: string }
export type Action = (before: Answer, form: FormData) => Promise<Answer>;

export const field = (form: FormData, name: string, max = 10_000) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.slice(0, max) : '';
};
