export type HealthStatus = { status: 'ok' };

export type ApiError = {
  statusCode: number;
  message: string | string[];
  requestId: string;
};
