// Olyan hiba, amelynek az üzenete a felhasználónak is megmutatható.
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
