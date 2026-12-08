const OpenAI = require('openai');

const { AiProviderError, normalizeError } = require('../errors');

const createClient = ({ apiKey, timeoutMs }) =>
  new OpenAI({
    apiKey,
    timeout: timeoutMs,
    maxRetries: 0, // retries are handled by the job queue
  });

/**
 * Uses the Responses API with a strict JSON schema response format.
 */
const generateStructured = async ({
  apiKey,
  model,
  system,
  prompt,
  schema,
  maxTokens = 1024,
  timeoutMs = 60000,
}) => {
  const client = createClient({ apiKey, timeoutMs });

  let response;
  try {
    response = await client.responses.create({
      model,
      instructions: system,
      input: prompt,
      max_output_tokens: maxTokens,
      text: {
        format: {
          type: 'json_schema',
          name: 'result',
          schema,
          strict: true,
        },
      },
    });
  } catch (error) {
    throw normalizeError(error);
  }

  let data;
  try {
    data = JSON.parse(response.output_text);
  } catch (error) {
    throw new AiProviderError('The model did not return valid JSON', {
      isRetryable: true,
      cause: error,
    });
  }

  return {
    data,
    model: response.model,
    usage: {
      inputTokens: response.usage && response.usage.input_tokens,
      outputTokens: response.usage && response.usage.output_tokens,
    },
  };
};

const testConnection = async ({ apiKey, model }) => {
  const client = createClient({ apiKey, timeoutMs: 20000 });

  try {
    await client.responses.create({
      model,
      input: 'ping',
      max_output_tokens: 16,
    });
  } catch (error) {
    throw normalizeError(error);
  }
};

module.exports = {
  generateStructured,
  testConnection,
};
