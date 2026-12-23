import { useEffect, useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { AI_CONFIG } from '@core/constants/config';
import type { WeatherEntity } from '@domain/entities/weather';
import type { RainAnswer } from '@presentation/sky/rainAnswer';
import { useAIChat, useAIInsights } from '@presentation/hooks/useAIInsights';

const UMBRELLA = 'Preciso de guarda-chuva?';
const ASKED = ['Que roupa usar?', 'Dá para sair agora?'];

/** The day in one paragraph, and short answers that open one at a time. */
export function DayGuide({ weather, answer }: { weather: WeatherEntity; answer: RainAnswer | null }) {
  const id = useId();
  const { insights, isLoading, generateInsights } = useAIInsights();
  const { messages, sendMessage } = useAIChat();
  // `from` marks where in the chat history the reply to this click starts.
  const [open, setOpen] = useState<{ title: string; from: number } | null>(null);

  useEffect(() => {
    setOpen(null);
    void generateInsights(weather);
  }, [weather, generateInsights]);

  const toggle = (title: string) => {
    if (open?.title === title) {
      setOpen(null);
      return;
    }
    setOpen({ title, from: messages.length });
    if (ASKED.includes(title)) void sendMessage(weather, title);
  };

  const replyTo = (title: string): string => {
    if (title === UMBRELLA) {
      return answer ? `${answer.tone === 'dry' ? 'Não deve precisar.' : 'Sim, leve.'} ${answer.title} ${answer.detail}` : 'A previsão de chuva não carregou.';
    }
    const start = open?.title === title ? open.from : 0;
    for (let i = messages.length - 1; i > start; i--) {
      if (messages[i].role === 'assistant' && messages[i - 1].content === title) return messages[i].content;
    }
    return 'Pensando…';
  };

  const summary = insights.find((item) => item.type === 'summary');
  // The outfit insight is the same answer as "Que roupa usar?", so it is not repeated.
  const extra = insights.filter((item) => item.type !== 'summary' && item.type !== 'outfit');
  const rows = [
    ...[UMBRELLA, ...ASKED].map((title) => ({ title, text: replyTo(title) })),
    ...extra.map((item) => ({ title: item.title, text: item.content })),
  ];

  return (
    <div className="guide">
      <p className="guide__summary">{summary?.content ?? (isLoading ? 'Lendo o dia…' : '')}</p>
      <ul className="guide__list">
        {rows.map((row, i) => {
          const isOpen = open?.title === row.title;
          return (
            <li key={row.title} className={isOpen ? 'is-open' : ''}>
              <h3>
                <button type="button" aria-expanded={isOpen} aria-controls={`${id}-${i}`} onClick={() => toggle(row.title)}>
                  {row.title}
                  <Plus size={20} aria-hidden="true" />
                </button>
              </h3>
              <div className="guide__answer" id={`${id}-${i}`} aria-live="polite">
                <div>{(isOpen || row.text !== 'Pensando…') && <p>{row.text}</p>}</div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="note">
        {AI_CONFIG.MODE === 'gateway'
          ? 'Textos gerados pelo serviço de IA configurado, a partir dos dados acima.'
          : 'Textos gerados por regras a partir dos dados acima, sem serviço de IA.'}
      </p>
    </div>
  );
}
