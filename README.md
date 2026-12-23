# AtmosIQ

> Vai chover? O AtmosIQ responde em uma frase para qualquer cidade e mostra as próximas 24 horas como uma paisagem que muda com o céu do lugar.

![CI](https://img.shields.io/github/actions/workflow/status/Vinicius-Calegari/AtmosIQ/ci.yml?label=build)
[![Demo](https://img.shields.io/badge/demo-GitHub_Pages-238636?logo=github)](https://vinicius-calegari.github.io/AtmosIQ/)

**Demo:** https://vinicius-calegari.github.io/AtmosIQ/

## O problema

Aplicativos de clima normalmente entregam números e ícones. O AtmosIQ começa pela pergunta que a pessoa tem ("vai chover?"), responde em português claro e só depois mostra os números.

## Arquitetura

```text
UI / Pages
    │
    ├── Hooks / Stores ──────► Zustand (estado local persistente)
    │
    └── TanStack Query ──────► Data APIs
                                ├── Open-Meteo Forecast
                                ├── Open-Meteo Geocoding
                                └── AI Gateway opcional
```

```text
src/
├── app/             # providers e composição
├── core/            # config, constantes, erros e tipos
├── data/            # clientes HTTP e repositories
├── domain/          # entidades, serviços e casos de uso
├── infrastructure/  # utilidades concretas
└── presentation/    # componentes, hooks, páginas e stores
```

## Decisões técnicas

- **TypeScript:** contratos explícitos para dados meteorológicos e estados da interface.
- **TanStack Query:** cache e ciclo de vida do estado remoto.
- **Zustand:** estado local pequeno e persistente sem transformar tudo em estado global.
- **Open-Meteo:** clima demonstrável sem colocar segredo no navegador.
- **Leitura do dia por regras:** sem gateway de IA configurado, os textos saem de regras sobre os dados (`localInsightEngine`), e a interface diz isso.
- **Céu desenhado a partir dos dados:** um shader WebGL usa altura do sol, nuvens, chuva, vento, neblina e fase da lua da hora escolhida. Sem WebGL, a página continua funcionando.
- **O gráfico é a paisagem:** o morro da frente é a curva de temperatura das próximas 24 horas, e as barras abaixo dele são a chance de chuva.
- **Texto sempre legível:** o shader escurece o céu atrás das palavras quando ele fica claro demais.
- **Separação em camadas:** reduz acoplamento entre componentes visuais e acesso a dados.

## Stack

React 18 · TypeScript · Vite · TanStack Query · Zustand · GSAP · WebGL · CSS com variáveis por tema

## Executar

```bash
git clone https://github.com/Vinicius-Calegari/AtmosIQ.git
cd AtmosIQ
npm ci
cp .env.example .env
npm run dev
```

Para gateway de IA opcional:

```env
VITE_AI_GATEWAY_URL=http://localhost:8787/api/ai
```

Nenhuma chave privada de IA deve ser colocada em variável `VITE_*`, porque essas variáveis fazem parte do bundle entregue ao navegador.

## Qualidade

```bash
npm run typecheck
npm run build
```

O GitHub Actions executa validações em push/PR e o projeto possui pipeline de publicação no GitHub Pages.

## Funcionalidades

- resposta direta: "Vai chover por volta das 20h em Lavras" ou "Sem chuva prevista nas próximas 24 horas";
- 24 horas de temperatura, chance e volume (mm) de chuva; arraste, use as setas ou toque em "Ver o dia passar";
- condições agora e próximos dias com faixa de temperatura;
- busca de cidades com teclado (setas, Enter, Esc), cidades recentes e localização do aparelho;
- avisos claros quando falta internet ou a cidade não existe;
- leitura do dia e perguntas rápidas (guarda-chuva, roupa, sair agora);
- tema que segue o céu do local, com opção clara ou escura;
- animações reduzidas para quem pede isso no sistema;
- suporte opcional a um gateway de IA, sem expor chaves no navegador.

## Limitações conhecidas

- previsões dependem da disponibilidade e precisão do provedor meteorológico;
- IA remota exige backend/gateway próprio para proteger credenciais;
- cobertura automatizada de testes ainda precisa crescer.

## Roadmap

- [ ] testes unitários para domínio e transformação de dados
- [ ] testes de componentes críticos
- [ ] validação de payloads externos
- [ ] alertas meteorológicos
- [ ] favoritos e comparação de localidades
- [ ] BFF de IA com rate limiting e observabilidade

---

Desenvolvido por [Vinícius Calegari](https://github.com/Vinicius-Calegari).
