// Small gaps in the phone's JavaScript engine, filled before anything else loads.
import 'react-native-url-polyfill/auto';

declare global {
  interface Array<T> {
    findLast(predicate: (value: T, index: number, array: T[]) => unknown): T | undefined;
  }
}

if (!Array.prototype.findLast) {
  Object.defineProperty(Array.prototype, 'findLast', {
    configurable: true,
    writable: true,
    value: function findLast<T>(this: T[], predicate: (value: T, index: number, array: T[]) => unknown) {
      for (let index = this.length - 1; index >= 0; index--) if (predicate(this[index], index, this)) return this[index];
      return undefined;
    },
  });
}
