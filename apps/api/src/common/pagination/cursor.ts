import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';

export function cursorBinding(schoolId: string, filter: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify({ schoolId, filter }))
    .digest('hex');
}

export function encodeCursor(date: Date, id: string, binding: string): string {
  return Buffer.from(
    JSON.stringify({ date: date.toISOString(), id, binding }),
  ).toString('base64url');
}

export function decodeCursor(
  value: string,
  binding: string,
): { date: Date; id: string } {
  try {
    if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value))
      throw new Error();
    const parsed = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    ) as {
      date: string;
      id: string;
      binding: string;
    };
    const date = new Date(parsed.date);
    if (
      parsed.binding !== binding ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString() !== parsed.date ||
      !/^[a-f0-9]{24}$/.test(parsed.id)
    )
      throw new Error();
    return { date, id: parsed.id };
  } catch {
    throw new BadRequestException('Invalid cursor');
  }
}
