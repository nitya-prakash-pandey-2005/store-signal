/** An error caused by the request itself. Its message is safe to show to users. */
export class DomainError extends Error {
  constructor(message, code = 'INVALID') {
    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}

export const invalid = (message) => new DomainError(message, 'INVALID');
export const notFound = (message) => new DomainError(message, 'NOT_FOUND');
export const forbidden = (message) => new DomainError(message, 'FORBIDDEN');
export const conflict = (message) => new DomainError(message, 'CONFLICT');
