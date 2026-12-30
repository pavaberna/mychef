// Olyan hiba, amelynek az üzenete a felhasználónak is megmutatható.
export class HttpError extends Error {
  readonly status: number;
  // További adat a felületnek, pl. hogy kérhető-e hozzáférés.
  readonly details: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
