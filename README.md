# Words

Learn German words by typing them. A Telegram bot and a web app that share one account, so a card you add in the chat
is in the app a second later.

I built it to learn German from Ukrainian, and I use it every day.

<p align="center"><img src="docs/demo.gif" width="360" alt="Adding four words as a list, training on them, then the stats screen"></p>

<p align="center"><sub>The app is in Ukrainian; this recording shows it with the interface text swapped to English.</sub></p>

- Add cards by sending `der Hund --- собака` to the bot, one line or a whole list.
- Train by typing the translation. Small typos, case and `ae/oe/ue/ss` are forgiven. A wrong article or word order is not.
- A Leitner schedule decides which card comes next. When nothing is due, you keep practising.
- Grammar drills: haben and sein, modal and separable verbs, cases, prepositions, comparison, the imperative, telling the time.
- Stats with a 7-day chart and a streak.

## Deploy

One server, one domain, two values in `.env`: `BOT_TOKEN` and `DOMAIN`.

```sh
docker compose up -d --build
```

Caddy gets the HTTPS certificate, and the bot registers its own webhook and menu. Backups, the full config list and
troubleshooting are in [docs/OPERATIONS.md](docs/OPERATIONS.md).
