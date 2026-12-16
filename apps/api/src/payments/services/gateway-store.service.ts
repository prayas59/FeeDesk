import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { ClientSession, Model, mongo } from 'mongoose';
import { GatewayEventDto } from '../dto/gateway.dto';
import {
  GatewayEvent,
  GatewayInbox,
  GatewayOutbox,
} from '../schemas/gateway-job.schema';

@Injectable()
export class GatewayStore {
  constructor(
    @InjectModel(GatewayEvent.name)
    private readonly events: Model<GatewayEvent>,
    @InjectModel(GatewayInbox.name) private readonly inbox: Model<GatewayInbox>,
    @InjectModel(GatewayOutbox.name)
    private readonly outbox: Model<GatewayOutbox>,
  ) {}

  async enqueue(
    payload: GatewayEventDto,
    delayMs: number,
    copies: number,
    session: ClientSession,
  ) {
    const event = await this.events
      .findOneAndUpdate(
        { eventId: payload.eventId },
        {
          $setOnInsert: {
            eventId: payload.eventId,
            rawBody: JSON.stringify(payload),
          },
        },
        { upsert: true, returnDocument: 'after', session },
      )
      .lean()
      .exec();
    if (!event) throw new Error('Gateway event was not created');
    await this.outbox.create(
      [
        {
          eventId: event.eventId,
          rawBody: event.rawBody,
          copies,
          state: 'pending',
          nextAttemptAt: new Date(Date.now() + delayMs),
        },
      ],
      { session },
    );
  }

  async accept(payload: GatewayEventDto, rawBody: string, bodyHash: string) {
    try {
      await this.inbox.create(
        [{ eventId: payload.eventId, rawBody, bodyHash }],
        { w: 'majority' },
      );
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000)
        throw error;
      const previous = await this.inbox
        .findOne({ eventId: payload.eventId })
        .select('bodyHash')
        .lean()
        .exec();
      if (!previous || previous.bodyHash !== bodyHash)
        throw new ConflictException(
          'Event ID was reused with different content',
        );
    }
  }

  async claimInbox() {
    const now = new Date();
    const leaseId = randomUUID();
    return this.inbox
      .findOneAndUpdate(
        {
          state: { $in: ['pending', 'waiting', 'processing'] },
          nextAttemptAt: { $lte: now },
          $or: [
            { leaseUntil: { $exists: false } },
            { leaseUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            state: 'processing',
            leaseId,
            leaseUntil: new Date(now.getTime() + 30000),
          },
          $inc: { attempts: 1 },
        },
        { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  inboxForLease(id: string, leaseId: string, session: ClientSession) {
    return this.inbox
      .findOne({ _id: id, leaseId, state: 'processing' }, null, { session })
      .lean()
      .exec();
  }

  async completeInbox(
    id: string,
    leaseId: string,
    schoolId: string,
    session: ClientSession,
  ) {
    const result = await this.inbox.updateOne(
      { _id: id, leaseId, state: 'processing' },
      {
        $set: { state: 'done', schoolId, completedAt: new Date() },
        $unset: { leaseId: 1, leaseUntil: 1 },
      },
      { session },
    );
    if (result.matchedCount !== 1) throw new Error('Inbox lease lost');
  }

  async failInbox(
    id: string,
    leaseId: string,
    state: 'waiting' | 'pending' | 'quarantined',
    attempts: number,
    code: string,
    schoolId?: string,
  ) {
    await this.inbox.updateOne(
      { _id: id, leaseId, state: 'processing' },
      {
        $set: {
          state,
          errorCode: code,
          nextAttemptAt: new Date(
            Date.now() + Math.min(30000, 500 * 2 ** Math.min(attempts, 6)),
          ),
          ...(schoolId ? { schoolId } : {}),
        },
        $unset: { leaseId: 1, leaseUntil: 1 },
      },
    );
  }

  async claimOutbox() {
    const now = new Date();
    return this.outbox
      .findOneAndUpdate(
        {
          state: { $in: ['pending', 'processing'] },
          nextAttemptAt: { $lte: now },
          $or: [
            { leaseUntil: { $exists: false } },
            { leaseUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            state: 'processing',
            leaseId: randomUUID(),
            leaseUntil: new Date(now.getTime() + 30000),
          },
          $inc: { attempts: 1 },
        },
        { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  async finishOutbox(
    id: string,
    leaseId: string,
    attempts: number,
    success: boolean,
  ) {
    await this.outbox.updateOne(
      { _id: id, leaseId, state: 'processing' },
      {
        $set: success
          ? { state: 'done', completedAt: new Date() }
          : {
              state: 'pending',
              nextAttemptAt: new Date(
                Date.now() + Math.min(30000, 500 * 2 ** Math.min(attempts, 6)),
              ),
              errorCode: 'DELIVERY_FAILED',
            },
        $unset: { leaseId: 1, leaseUntil: 1 },
      },
    );
  }

  issues(schoolId: string) {
    return this.inbox
      .find({ schoolId, state: { $in: ['waiting', 'quarantined'] } })
      .limit(100)
      .lean()
      .exec();
  }
}
