export class AppError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function required<T>(value: T | null | undefined, message = "Item not found."): T {
  if (value === undefined || value === null) throw new AppError(404, message);
  return value;
}

// Maps a failed call to the internal runtime onto an error for the browser. A runtime
// authentication failure reflects server configuration, so it is reported as unavailability.
export function runtimeFailure(status: number, message: string | undefined, fallback: string) {
  if (status === 401 || status === 403) return new AppError(503, "The runtime connection is not configured correctly.");
  return new AppError(status, message || fallback);
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) return Response.json({ error: error.message }, { status: error.status });
  console.error("Verbind request failed", error instanceof Error ? error.name : "UnknownError");
  return Response.json({ error: "The service could not complete the request." }, { status: 500 });
}
