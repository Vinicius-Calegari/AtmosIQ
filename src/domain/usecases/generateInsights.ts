import type { WeatherEntity } from '@domain/entities/weather';
import type { AIInsight, AIRequest } from '@core/types/ai';
import { aiApi } from '@data/api/aiApi';

// Both use cases go through aiApi: it calls the AI gateway when one is
// configured and otherwise answers with the local rules (localInsightEngine).
function toWeatherData(weather: WeatherEntity): AIRequest['weatherData'] {
  return {
    city: weather.cityName,
    temperature: weather.temperature,
    feelsLike: weather.feelsLike,
    humidity: weather.humidity,
    windSpeed: weather.windSpeed,
    condition: weather.condition,
    description: weather.description,
  };
}

export const generateInsightsUseCase = {
  execute(weather: WeatherEntity): Promise<AIInsight[]> {
    return aiApi.generateInsights(toWeatherData(weather));
  },
};

export const chatWithAIUseCase = {
  execute(weather: WeatherEntity, message: string): Promise<string> {
    return aiApi.chat(toWeatherData(weather), message);
  },
};
