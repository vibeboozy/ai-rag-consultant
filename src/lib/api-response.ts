/**
 * ANCHOR: lib_api_response
 * PURPOSE: Standardized API response format
 * Dependencies: types
 * CRITICAL:
 *   - All API routes must use this format
 *   - Never return non-standard responses
 */

export interface ApiResponse<T> {
  data: T | null;
  error: {
    code: string;
    message: string;
  } | null;
}

export function successResponse<T>(data: T): ApiResponse<T> {
  return { data, error: null };
}

export function errorResponse(code: string, message: string): ApiResponse<null> {
  return {
    data: null,
    error: { code, message },
  };
}