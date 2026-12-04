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
