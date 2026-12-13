# Этап 5 — read-only smoke test развёрнутого API

> Исторический snapshot. Позднее из той же среды API отвечал HTTP 200, но показывал старое расписание 2025/2026, пустые новости и `liveMode: "simulation"`. Текущие live-ответы требуют повторного smoke test после авторизованного деплоя.

**Результат:** из среды Arena проверить ответы Worker не удалось; тест не подтверждает ни исправность, ни неисправность маршрутов.

## Что сделано

Выполнены только GET-запросы к `https://tiny-hall-6a5a.nik666gt.workers.dev`:

| Маршрут | Ответ из Arena |
|---|---|
| `/health` | HTTP 403, Cloudflare Error 1010 `browser_signature_banned` |
| `/live` | HTTP 403, Cloudflare Error 1010 `browser_signature_banned` |
| `/news` | HTTP 403, Cloudflare Error 1010 `browser_signature_banned` |
| `/reliability?train=7100` | HTTP 403, Cloudflare Error 1010 `browser_signature_banned` |
| `/timetable-version` | HTTP 403, Cloudflare Error 1010 `browser_signature_banned` |
| `/timetable` | HTTP 403, Cloudflare Error 1010 `browser_signature_banned` |

Пользователь сообщил, что с его стороны `/health` отвечает `ok: true`, `liveMode: "simulation"`; здесь этот ответ независимо подтвердить не удалось. **POST-маршруты не вызывались**, push-токены не отправлялись, записи в KV не менялись. Обход Cloudflare-блокировки не предпринимался.

## Как повторить из сети владельца

```sh
BASE='https://tiny-hall-6a5a.nik666gt.workers.dev'
for path in health live news 'reliability?train=7100' timetable-version timetable; do
  printf '\n--- /%s ---\n' "$path"
  curl -sS -w '\nHTTP %{http_code}\n' "$BASE/$path"
done
```

Для `/live` ожидается `source: "simulation"`, `isSample: true`, `feedConfigured: false`; такие данные не являются официальными live-статусами. Если GET-запросы из сети владельца работают, но Arena получает 1010, следует проверить Cloudflare security/WAF-настройки или предоставить результаты локального smoke test.
