const Anthropic = require('@anthropic-ai/sdk');

const { AiProviderError, normalizeError } = require('../errors');

const OUTPUT_TOOL_NAME = 'submit_result';

const createClient = ({ apiKey, timeoutMs }) =>
  new Anthropic({
    apiKey,
    timeout: timeoutMs,
    maxRetries: 0, // retries are handled by the job queue
  });

/**
 * Forces the model to call a single tool whose input schema is the requested output schema,
 * which guarantees schema-shaped output.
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
    response = await client.messages.create({
      model,
      max_tokens: maxTokens,
      system,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      tools: [
        {
          name: OUTPUT_TOOL_NAME,
          description: 'Submit the final result.',
          input_schema: schema,
        },
      ],
      tool_choice: {
        type: 'tool',
        name: OUTPUT_TOOL_NAME,
      },
    });
  } catch (error) {
    throw normalizeError(error);
  }

  const toolUse = (response.content || []).find(
    (block) => block.type === 'tool_use' && block.name === OUTPUT_TOOL_NAME,
  );

  if (!toolUse) {
    throw new AiProviderError('The model did not return a structured result', {
      isRetryable: true,
    });
  }

  return {
    data: toolUse.input,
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
    await client.messages.create({
      model,
      max_tokens: 1,
      messages: [
        {
          role: 'user',
          content: 'ping',
        },
      ],
    });
  } catch (error) {
    throw normalizeError(error);
  }
};

module.exports = {
  generateStructured,
  testConnection,
};
