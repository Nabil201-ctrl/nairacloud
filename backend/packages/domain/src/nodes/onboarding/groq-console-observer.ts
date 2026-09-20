import axios from 'axios';
import { Logger } from '@nestjs/common';

const logger = new Logger('GroqConsoleObserver');

export type ConsolePromptDecision = {
  shouldInput: boolean;
  inputText?: string;
  reason?: string;
};

// Standard pattern fallbacks for common interactive CLI prompts in Linux/SSH
const COMMON_PROMPTS = [
  /\[y\/n\]/i,
  /\[y\/n\/.*\]/i,
  /\(yes\/no\)/i,
  /\(y\/n\)/i,
  /do you want to continue\?/i,
  /are you sure you want to continue connecting/i,
  /press \[?enter\]? to continue/i,
  /overwrite \?/i,
  /configuration file .* \?/i,
  /accept terms\?/i,
  /proceed with installation\?/i,
  /password for /i,
];

/**
 * Analyzes terminal console output in real-time to detect interactive prompts waiting on user input.
 * Evaluates the console window buffer using Groq LLM API (if GROQ_API_KEY set) or pattern rules.
 */
export async function analyzeConsoleOutput(
  consoleBuffer: string,
): Promise<ConsolePromptDecision> {
  const trimmed = consoleBuffer.trim();
  if (!trimmed) return { shouldInput: false };

  const lastLines = trimmed.split('\n').slice(-6).join('\n');
  const isPatternMatch = COMMON_PROMPTS.some((re) => re.test(lastLines));

  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

  if (apiKey) {
    try {
      const response = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          model,
          messages: [
            {
              role: 'system',
              content:
                'You are an AI console stream observer monitoring terminal stdout/stderr output for an automated SSH host manager. Determine if the console is paused waiting for user input (such as confirmation [y/N], accepting terms, pressing Enter, typing yes/no). Respond ONLY in JSON: {"isWaiting": boolean, "input": string, "reason": string}. If waiting for input, set isWaiting to true and provide the appropriate response string (e.g. "yes\\n" or "y\\n" or "\\n"). If not waiting, set isWaiting to false.',
            },
            {
              role: 'user',
              content: `Here is the current console stream window from the active SSH command:\n\`\`\`\n${lastLines}\n\`\`\``,
            },
          ],
          temperature: 0.1,
          response_format: { type: 'json_object' },
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 3500,
        },
      );

      const resText = response.data?.choices?.[0]?.message?.content;
      if (resText) {
        const parsed = JSON.parse(resText);
        if (parsed.isWaiting && typeof parsed.input === 'string') {
          const inputVal = parsed.input.endsWith('\n') ? parsed.input : `${parsed.input}\n`;
          return {
            shouldInput: true,
            inputText: inputVal,
            reason: parsed.reason || 'Groq AI console observer response',
          };
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`Groq API evaluation failed (${msg}), falling back to pattern matcher`);
    }
  }

  // Fallback pattern matching
  if (isPatternMatch) {
    let input = 'yes\n';
    if (/press \[?enter\]?/i.test(lastLines)) {
      input = '\n';
    } else if (/\[y\/n\]/i.test(lastLines) || /\(y\/n\)/i.test(lastLines)) {
      input = 'y\n';
    }
    return {
      shouldInput: true,
      inputText: input,
      reason: 'Pattern match prompt fallback',
    };
  }

  return { shouldInput: false };
}
