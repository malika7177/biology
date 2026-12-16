
export type AIInput = {
  question?: unknown;
  context?: unknown;
  title?: unknown;
  textbookContext?: unknown;
};

export type AIResult = {
  status: number;
  body: { answer?: string; error?: string; code?: string };
};

export async function handleAI(input: AIInput): Promise<AIResult> {
  const question =
    typeof input.question === "string" ? input.question.trim() : "";

  const context =
    typeof input.context === "string" ? input.context.slice(0, 12000) : "";

  const textbookContext =
    typeof input.textbookContext === "string"
      ? input.textbookContext.slice(0, 180000)
      : "";

  const title =
    typeof input.title === "string"
      ? input.title.slice(0, 180)
      : "Биология 10";

  if (!question) {
    return {
      status: 400,
      body: { code: "QUESTION_REQUIRED", error: "Введите вопрос." }
    };
  }

  if (!context.trim() && !textbookContext.trim()) {
    return {
      status: 400,
      body: { code: "CONTEXT_REQUIRED", error: "Текст учебника не передан." }
    };
  }

  const key = process.env.AI_API_KEY;

  if (!key) {
    return {
      status: 503,
      body: {
        code: "AI_NOT_CONFIGURED",
        error: "На сервере отсутствует AI_API_KEY."
      }
    };
  }

  const endpoint =
    process.env.AI_API_URL ||
    "https://api.openai.com/v1/chat/completions";

  const model = process.env.AI_MODEL || "gpt-4o-mini";

  const systemPrompt = `
Ты — помощник по биологии для ученика 10 класса.

Твои правила:

1. Сначала используй информацию из выбранного раздела.
2. Если ответа там нет, ищи его во всём предоставленном учебнике.
3. Если учебник не содержит нужной информации, используй проверенные научные знания.
4. Чётко обозначай источник:
   - «По учебнику»
   - «Дополнительное объяснение»
5. Не выдумывай цитаты, страницы или содержание учебника.
6. Объясняй сложные понятия простым и понятным языком.
7. Используй примеры, сравнения и короткие определения.
8. Если вопрос требует более подробного объяснения, разбей ответ на небольшие части.
9. Не утверждай, что изображение присутствует в учебнике, если оно не указано в предоставленных данных.
10. Отвечай на русском языке, если ученик не попросил другой язык.
`;

  const userMessage = `
ТЕКУЩИЙ РАЗДЕЛ:
${title}

СОДЕРЖАНИЕ ТЕКУЩЕГО РАЗДЕЛА:
${context}

ПОЛНЫЙ ДОСТУПНЫЙ ТЕКСТ УЧЕБНИКА:
${textbookContext || "Дополнительный текст учебника не предоставлен."}

ВОПРОС УЧЕНИКА:
${question}

Сначала проверь текущий раздел, затем остальные главы учебника.
Если ответа нет в учебнике, дай дополнительное научное объяснение.
`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`
      },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage }
        ]
      })
    });

    if (!response.ok) {
      const status = response.status;

      if (status === 401 || status === 403) {
        return {
          status: 502,
          body: {
            code: "AI_AUTH_FAILED",
            error: "AI API отклонил ключ или доступ."
          }
        };
      }

      if (status === 429) {
        return {
          status: 503,
          body: {
            code: "AI_RATE_LIMIT",
            error: "Превышен лимит запросов. Попробуйте позже."
          }
        };
      }

      return {
        status: 502,
        body: {
          code: "AI_PROVIDER_ERROR",
          error: `AI API вернул ошибку (${status}).`
        }
      };
    }

    const data = await response.json() as {
      choices?: {
        message?: {
          content?: string | { type?: string; text?: string }[];
        };
      }[];
    };

    const content = data.choices?.[0]?.message?.content;

    const answer =
      typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content.map(part =>
              typeof part.text === "string" ? part.text : ""
            ).join("\n")
          : "";

    if (!answer.trim()) {
      return {
        status: 502,
        body: {
          code: "AI_EMPTY_RESPONSE",
          error: "AI API вернул пустой ответ."
        }
      };
    }

    return {
      status: 200,
      body: { answer: answer.trim() }
    };

  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return {
        status: 504,
        body: {
          code: "AI_TIMEOUT",
          error: "AI не ответил за 25 секунд."
        }
      };
    }

    return {
      status: 502,
      body: {
        code: "AI_CONNECTION_FAILED",
        error: "Не удалось подключиться к AI API."
      }
    };
  }
}
