import { DateTime, String, pipe } from "effect";

const integer = new Intl.NumberFormat("en-US");

export const count = (value: number): string => integer.format(value);

export const plural = (value: number, one: string, many: string): string =>
  `${count(value)} ${value === 1 ? one : many}`;

// To the minute, in UTC, so a stored time reads the same wherever it is read.
export const instant = (time: DateTime.Utc): string =>
  `${pipe(DateTime.formatIso(time), String.slice(0, 16), String.replace("T", " "))} UTC`;

// To the second, in UTC, for what happens many times a minute.
export const second = (time: DateTime.Utc): string =>
  pipe(DateTime.formatIso(time), String.slice(11, 19));
