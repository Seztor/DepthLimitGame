# DepthLimitGame

Локальная браузерная пошаговая игра о боях, сборках предметов и оптимизации.

## Запуск

Требуется установленный Node.js. Из корня проекта выполните:

```powershell
node server.mjs
```

Затем откройте <http://localhost:4173>. Чтобы остановить сервер, нажмите `Ctrl+C`.

## Тесты

Запустить тесты боя:

```powershell
node --test tests/combat.test.mjs
```

Симуляцию баланса можно запустить командой:

```powershell
node tests/balance.mjs
```

## Публикация на GitHub Pages

Workflow автоматически публикует содержимое `dist` при каждом push в `main`.
В настройках репозитория в разделе **Settings → Pages** выберите **GitHub Actions**
как источник публикации.

Адрес сайта: <https://seztor.github.io/DepthLimitGame/>.
