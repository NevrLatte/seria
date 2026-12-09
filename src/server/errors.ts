export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "Nie znaleziono zasobu") => new ApiError(404, "nie_znaleziono", what);
export const forbidden = (msg = "Brak uprawnień do tej operacji") => new ApiError(403, "brak_uprawnien", msg);
export const unauthorized = (msg = "Sesja wygasła – zaloguj się ponownie") =>
  new ApiError(401, "brak_sesji", msg);
export const badRequest = (msg: string, fields?: Record<string, string>) =>
  new ApiError(400, "niepoprawne_dane", msg, fields);
export const conflict = (code: string, msg: string, details?: unknown) =>
  new ApiError(409, code, msg, undefined, details);
