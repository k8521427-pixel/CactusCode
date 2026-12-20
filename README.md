<p align="center">
  <img src="apps/desktop/build/cactuscode.png" width="80" alt="CactusCode">
</p>

<h1 align="center">CactusCode</h1>

<p align="center">
  Открытый агент для кода. Форк Mixdog с русским интерфейсом по умолчанию.
</p>

> **CactusCode — форк [Mixdog](https://github.com/tribgames/mixdog)** (Apache-2.0).
> Продукт переименован полностью: название, appId `io.cactuscode.desktop`,
> протокол `cactuscode://`, папка настроек `~/.cactuscode`, переменные
> `CACTUSCODE_*` и демон ядра `cactusd`. Поэтому CactusCode ставится рядом
> с оригинальным Mixdog и не конфликтует с ним: у каждого свои настройки,
> сессии и ярлыки. Автообновление отключено, пока у форка нет своих релизов, —
> чужие обновления не подтягиваются.

## Что умеет

- Сильная модель планирует, дешёвые модели ищут, правят и проверяют
  параллельно (режимы Solo и Swarm), авто-выбор усилия рассуждения.
- Подключение моделей: подписки Claude, ChatGPT/Codex, Grok, Muse Code
  по OAuth, API-ключи Anthropic/OpenAI/Gemini/xAI, OpenRouter, DeepSeek,
  OpenCode Go и локальные модели.
- Полное рабочее место: редактор, терминалы, Git и GitHub, граф кода,
  языковые серверы, боты и комнаты, цели и расписания.
- Встроенные навыки форка: реверс-инжиниринг, разработка Unity-игр,
  Minecraft-моды и лаунчеры, релизы GitHub, оптимизация, дизайн интерфейса
  по референсам, портирование Windows/Linux/Android и подключение
  аккаунтов GitHub, почты и Google.
- Русский интерфейс при первом запуске; язык меняется в настройках.

## Установка

Сборка для Windows готовится локально; публичных релизов пока нет.

## Разработка

См. `docs/development.md`. Ядро агента — Rust (`native/core`, демон
`cactusd`), десктоп — Electron + React (`apps/desktop`).

## Лицензия

Apache-2.0, см. [LICENSE](LICENSE). CactusCode основан на Mixdog
(Copyright (c) 2026 tribgames); оригинальные уведомления и лицензии
сторонних компонентов сохранены в [NOTICE.md](NOTICE.md) и `LICENSES/`.
