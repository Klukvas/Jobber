import { expect, it } from "vitest";
import en from "../en.json";
import ru from "../ru.json";
import uk from "../uk.json";

it.each([
  {
    locale: "en",
    copy: en.auth.passwordResetDoneDescription,
    devices: "all devices within 15 minutes",
    tokens: "Create new API tokens",
    clients: "reconnect your AI assistants",
  },
  {
    locale: "ru",
    copy: ru.auth.passwordResetDoneDescription,
    devices: "на всех устройствах",
    tokens: "Создайте новые API-токены",
    clients: "заново подключите ИИ-ассистентов",
  },
  {
    locale: "uk",
    copy: uk.auth.passwordResetDoneDescription,
    devices: "на всіх пристроях",
    tokens: "Створіть нові API-токени",
    clients: "повторно підключіть ШІ-асистентів",
  },
])("explains reset consequences in $locale", ({ copy, devices, tokens, clients }) => {
  for (const phrase of [devices, tokens, clients, "MCP", "15"]) {
    expect(copy).toContain(phrase);
  }
});
