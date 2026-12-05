# Matias Sports

Calendário pessoal de desporto (PWA para iPhone): jogos do Tomás e do Vasco, SL Benfica e Fórmula 1, com calendário e mapa que partilham o mesmo período e os mesmos filtros. É da mesma família do Matias Foot.

## Fontes de dados

| Fonte | Origem | Como |
|---|---|---|
| Tomás / Vasco | API estática do Matias Foot (`matiasbrotherfoot.vercel.app/api/...`) | Lida no browser. O scraping do zerozero continua a correr só no Matias Foot (tarefa local). |
| SL Benfica | Feed iCalendar público fixtur.es | Proxy `api/benfica.js` (função Vercel, cache CDN 6 h), porque o feed não envia CORS. |
| Fórmula 1 | Jolpica-F1 (sucessor do Ergast) | Lida no browser, sem chave. Inclui todas as sessões e coordenadas dos circuitos. |
| Manuais | `localStorage` | Criados na app; exportar/importar JSON nas Definições. |

A sincronização é feita no cliente, ao abrir a app, com estes intervalos mínimos: 30 min para os miúdos, 3 h para o Benfica e 6 h para a F1. Se uma fonte falhar, a app mostra os últimos dados guardados e a data da última actualização.

As localizações dos jogos de formação são aproximadas, porque correspondem ao estádio do clube da casa e aparecem com contorno tracejado no mapa. Os eventos sem coordenadas ficam em "Sem localização", e a app nunca inventa coordenadas.

O mapa abre sempre em Portugal continental, com etiquetas em português (`name:pt`, depois `name:latin`). Há um marcador por fonte em cada local, com a foto ou o emblema. A Madeira e os Açores são Portugal: quando há eventos nas ilhas, os chips "Madeira · N" e "Açores · N" levam o mapa até lá. Os eventos no estrangeiro, como a F1, ficam atrás do chip "Fora de Portugal".

A F1 é para ver na TV, por isso as sessões não contam para conflitos; só há conflito entre eventos presenciais.

No detalhe de um jogo do Tomás ou do Vasco, o bloco "Contexto do jogo" mostra a posição, a forma nos últimos 5 jogos e o confronto anterior do adversário. Usa o calendário e a classificação que a API do Matias Foot já expõe (porta de `insights.ts`). Fotos e emblemas são cópias dos assets do Matias Foot em `public/brand/`.

## Desenvolvimento

```bash
npm install
npm run web        # servidor de desenvolvimento
npm run typecheck
npm test           # vitest
npm run build      # expo export --platform web + scripts/postbuild.js -> dist/
```

Stack: Expo 55 (react-native-web) + TypeScript, React Navigation e MapLibre GL com mosaicos OpenFreeMap (gratuitos, sem chave). Os tokens de tema estão em `src/theme.ts` e as paletas claro/escuro em `src/themeCss.ts` (`var(--ms-*)`).

## Deploy

A Vercel faz o deploy a cada push para `main`. A configuração de build está toda em `vercel.json` (`npm run build` → `dist`, rewrite SPA, `noindex`). Produção: https://matias-sportstracker.vercel.app

Privacidade: os dados ficam no browser. A app só publica o shell e o proxy do Benfica, e os jogos dos miúdos vêm da API do Matias Foot, que já é pública. A app está marcada como `noindex`. Para proteger o acesso, activar a Vercel Deployment Protection.
