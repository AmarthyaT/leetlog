export interface CardGenerationResult {
  pattern_tags: string[];
  core_intuition: string;
  approach_summary: string;
  optimal_approach: string;
  time_complexity: string;
  space_complexity: string;
  gotchas: string[];
  struggle_assessment: string;
}

export async function generateEssenceCard(
  apiKey: string,
  problemTitle: string,
  problemId: number | string,
  difficulty: string,
  topicTags: string[],
  language: string,
  submittedCode: string | null
): Promise<CardGenerationResult> {
  const codeContent = submittedCode || '// Code not available (profile may be private)';

  const prompt =
    'You are a DSA expert creating a revision card for a student.\n\n' +
    'Problem: ' + problemTitle + ' (LeetCode #' + problemId + ', ' + difficulty + ')\n' +
    'LeetCode tags: ' + topicTags.join(', ') + '\n' +
    'Language used: ' + language + '\n' +
    "Student's submitted code:\n" +
    '```' + language + '\n' +
    codeContent + '\n' +
    '```\n\n' +
    "Analyze the student's actual code and generate a revision card.\n" +
    'Respond ONLY with a valid JSON object. No markdown, no explanation.\n\n' +
    '{\n' +
    '  "pattern_tags": [],\n' +
    '  "core_intuition": "",\n' +
    '  "approach_summary": "",\n' +
    '  "optimal_approach": "",\n' +
    '  "time_complexity": "",\n' +
    '  "space_complexity": "",\n' +
    '  "gotchas": [],\n' +
    '  "struggle_assessment": ""\n' +
    '}\n\n' +
    'Allowed pattern tags (use ONLY these):\n' +
    'Two Pointers, Sliding Window, Binary Search, Hash Map, Stack, Queue,\n' +
    'Monotonic Stack, Heap / Priority Queue, Trie, Graph BFS, Graph DFS,\n' +
    'Topological Sort, Union Find, Dynamic Programming, Backtracking,\n' +
    'Greedy, Divide and Conquer, Bit Manipulation, Math, Linked List,\n' +
    'Tree BFS, Tree DFS, Segment Tree, Prefix Sum, Matrix';

  const keyToUse = apiKey || process.env.GROQ_API_KEY;
  if (!keyToUse) {
    throw new Error('No Groq API key provided.');
  }

  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

  const body = JSON.stringify({
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1,
    response_format: { type: 'json_object' },
  });

  // Groq's free tier rate-limits on tokens per minute. A short backoff lets a
  // bulk import (e.g. 20 submissions at once) finish instead of failing cards.
  const maxAttempts = 3;
  let lastError = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + keyToUse,
        'Content-Type': 'application/json',
      },
      body,
    });

    if (response.ok) {
      const data = await response.json();
      const content = data.choices[0].message.content;

      try {
        return JSON.parse(content) as CardGenerationResult;
      } catch {
        throw new Error('Failed to parse Groq response as JSON: ' + content);
      }
    }

    lastError = 'Groq API Error: ' + response.status + ' ' + (await response.text());

    if (response.status !== 429 || attempt === maxAttempts) {
      throw new Error(lastError);
    }

    const retryIn = Number.parseFloat(/try again in ([\d.]+)s/i.exec(lastError)?.[1] ?? '');
    const waitMs = Number.isFinite(retryIn) ? Math.min(retryIn * 1000 + 250, 15000) : 3000 * attempt;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }

  throw new Error(lastError);
}
