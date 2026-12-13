/** Erro de negócio com status HTTP e código estável (SNAKE_CASE), no formato de api-conventions.md. */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
