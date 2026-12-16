import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

@Injectable()
export class PasswordService {
  private active = 0;
  private readonly waiting: Array<() => void> = [];

  private async acquire(): Promise<void> {
    if (this.active < 2) {
      this.active++;
      return;
    }
    if (this.waiting.length >= 16) {
      throw new HttpException(
        'Password service is busy',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  private release(): void {
    const next = this.waiting.shift();
    if (next) next();
    else this.active--;
  }

  private async derive(password: string, salt: Buffer): Promise<Buffer> {
    // Bound concurrent memory-hard work to protect the API process.
    await this.acquire();
    try {
      return await new Promise<Buffer>((resolve, reject) => {
        scrypt(
          password,
          salt,
          64,
          { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
          (error, key) => (error ? reject(error) : resolve(key)),
        );
      });
    } finally {
      this.release();
    }
  }

  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await this.derive(password, salt);
    return `scrypt:v1:${salt.toString('hex')}:${key.toString('hex')}`;
  }

  async verify(password: string, encoded: string): Promise<boolean> {
    const parts = encoded.split(':');
    if (
      parts.length !== 4 ||
      parts[0] !== 'scrypt' ||
      parts[1] !== 'v1' ||
      !/^[a-f0-9]{32}$/.test(parts[2] ?? '') ||
      !/^[a-f0-9]{128}$/.test(parts[3] ?? '')
    )
      return false;
    const expected = Buffer.from(parts[3]!, 'hex');
    const actual = await this.derive(password, Buffer.from(parts[2]!, 'hex'));
    return timingSafeEqual(expected, actual);
  }
}
