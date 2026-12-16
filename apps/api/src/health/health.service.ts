import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

@Injectable()
export class HealthService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async checkDatabase(): Promise<void> {
    if (this.connection.readyState !== 1 || !this.connection.db) {
      throw new ServiceUnavailableException();
    }
    try {
      await this.connection.db.admin().ping();
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
