import { Locator, Page, test } from '@playwright/test';

// Ee actions ayyaka screenshot automatic ga vastundi
const LOCATOR_ACTIONS = new Set([
  'click', 'dblclick', 'fill', 'clear', 'press', 'pressSequentially', 'type',
  'check', 'uncheck', 'setChecked', 'selectOption', 'hover', 'tap', 'focus',
  'dragTo', 'setInputFiles',
]);
const PAGE_ACTIONS = new Set([
  'goto', 'reload', 'goBack', 'goForward',
  'click', 'dblclick', 'fill', 'check', 'uncheck', 'selectOption', 'hover', 'press', 'type',
]);

type Shot = (label: string) => Promise<void>;

// Locator ni duck-typing tho gurthisthunnam (Page ki nth/first undavu)
function isLocator(v: any): v is Locator {
  return !!v && typeof v === 'object' && typeof v.click === 'function'
    && typeof v.nth === 'function' && typeof v.first === 'function';
}

function describe(value: unknown): string {
  const text = String(value);
  return text.startsWith('[object') ? 'element' : text;
}

function wrapLocator(locator: Locator, shot: Shot): Locator {
  return new Proxy(locator, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== 'function') return value;

      // Action aithe: action chey -> pass aina fail aina screenshot teeyyi
      if (typeof prop === 'string' && LOCATOR_ACTIONS.has(prop)) {
        return async (...args: unknown[]) => {
          try {
            return await value.apply(target, args);
          } finally {
            await shot(`${prop}: ${describe(target)}`);
          }
        };
      }
      // Locator return chese methods (first, nth, filter...) ni kuda wrap chey
      return (...args: unknown[]) => {
        const result = value.apply(target, args);
        return isLocator(result) ? wrapLocator(result, shot) : result;
      };
    },
  });
}

export function withActionScreenshots(rawPage: Page): Page {
  let step = 0;
  const shot: Shot = async (label) => {
    try {
      const image = await rawPage.screenshot();
      await test.info().attach(`${++step}. ${label}`, { body: image, contentType: 'image/png' });
    } catch {
      // screenshot fail ayina original error ni hide cheyyakudadu
    }
  };

  return new Proxy(rawPage, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== 'function') return value;

      if (typeof prop === 'string' && PAGE_ACTIONS.has(prop)) {
        return async (...args: unknown[]) => {
          try {
            return await value.apply(target, args);
          } finally {
            await shot(`${prop}: ${describe(args[0] ?? '')}`);
          }
        };
      }
      return (...args: unknown[]) => {
        const result = value.apply(target, args);
        return isLocator(result) ? wrapLocator(result, shot) : result;
      };
    },
  });
}