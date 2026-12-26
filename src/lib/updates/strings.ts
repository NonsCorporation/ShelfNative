// Words only the app has (the web client's locale files, which `t()` is made from, have no updates).
import { i18n } from '$lib/i18n.svelte';

const en = {
  title: 'Updates',
  current: 'Current version',
  available: 'SomeShelf {version} is available',
  check: 'Check for updates',
  checking: 'Checking…',
  latest: 'You have the latest version.',
  update: 'Update',
  download: 'Download',
  updating: 'Updating…',
  opening: 'Opening…',
  later: 'Later',
  whatsNew: 'What’s new',
  fromStore: 'Updates come through Google Play.',
};

const ru: typeof en = {
  title: 'Обновления',
  current: 'Текущая версия',
  available: 'Доступна SomeShelf {version}',
  check: 'Проверить обновления',
  checking: 'Проверяем…',
  latest: 'У вас последняя версия.',
  update: 'Обновить',
  download: 'Скачать',
  updating: 'Обновляем…',
  opening: 'Открываем…',
  later: 'Позже',
  whatsNew: 'Что нового',
  fromStore: 'Обновления приходят через Google Play.',
};

const ro: typeof en = {
  title: 'Actualizări',
  current: 'Versiunea curentă',
  available: 'SomeShelf {version} este disponibilă',
  check: 'Caută actualizări',
  checking: 'Se caută…',
  latest: 'Ai cea mai nouă versiune.',
  update: 'Actualizează',
  download: 'Descarcă',
  updating: 'Se actualizează…',
  opening: 'Se deschide…',
  later: 'Mai târziu',
  whatsNew: 'Noutăți',
  fromStore: 'Actualizările vin prin Google Play.',
};

export function u(key: keyof typeof en, version = ''): string {
  return { en, ru, ro }[i18n.lang][key].replace('{version}', version);
}
