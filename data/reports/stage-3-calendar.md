# Этап 3 — календарь без чтения существующих событий

**Статус:** выполнен; разрешение не запрашивается при запуске приложения.

## Что изменено

- В `app.json` для `expo-calendar` включён `writeOnlyAccess`; текст запроса на iOS говорит только о добавлении отправления.
- Android: добавлено исключение `READ_CALENDAR`; в сгенерированном Android-манифесте остаётся `WRITE_CALENDAR`. При нажатии «Dodaj u kalendar» открывается системная форма `ACTION_INSERT`, без чтения календарей приложением. Android не сообщает надёжно, сохранил ли пользователь событие, поэтому ложное подтверждение «добавлено» не показывается.
- iOS 17+: только после нажатия запрашивается write-only доступ, затем событие записывается в виртуальный календарь EventKit.
- iOS ниже 17: действие сообщает, что запись без чтения недоступна; полный доступ не запрашивается.

## Проверки

- `npm run typecheck` — успешно.
- `npm run lint` — успешно.
- `npm test -- --runInBand` — 4 набора, 29 тестов успешно.
- `expo prebuild` для Android: `READ_CALENDAR` помечен `tools:node="remove"` (удаляется при слиянии манифестов), `WRITE_CALENDAR` остаётся.
- `expo prebuild` для iOS: есть `NSCalendarsWriteOnlyAccessUsageDescription`, нет `NSCalendarsFullAccessUsageDescription`.

Expo SDK 58 сообщает, что среда сборки использует Node 20.20.2, тогда как SDK требует Node >=22.13.0. Проверки и prebuild прошли, но Node нужно обновить перед этапом EAS/APK.

Основание по API: [официальная документация Expo Calendar SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/calendar/) — write-only доступ доступен на iOS 17+, а Android-системная форма добавления запускает `ACTION_INSERT`.
