/**
 * Normalized provider error, so callers can decide whether to retry without knowing which SDK
 * produced the error.
 */
class AiProviderError extends Error {
  constructor(message, { status, isAuthError = false, isRetryable = false, cause } = {}) {
    super(message);

    this.name = 'AiProviderError';
    this.status = status;
    this.isAuthError = isAuthError;
    this.isRetryable = isRetryable;
    this.cause = cause;
  }
}

const normalizeError = (error) => {
  if (error instanceof AiProviderError) {
    return error;
  }

  const status = error && (error.status || error.statusCode);
  const isAuthError = status === 401 || status === 403;
  const isRetryable =
    !status || status === 408 || status === 409 || status === 429 || status >= 500;

  let message = (error && error.message) || 'Unknown AI provider error';

  if (isAuthError) {
    message = 'The API key was rejected by the provider';
  } else if (status === 404) {
    message = `Model not found or not available for this API key (${message})`;
  }

  return new AiProviderError(message, {
    status,
    isAuthError,
    isRetryable: !isAuthError && isRetryable,
    cause: error,
  });
};

module.exports = {
  AiProviderError,
  normalizeError,
};
