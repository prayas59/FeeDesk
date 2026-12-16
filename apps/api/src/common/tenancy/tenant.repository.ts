import {
  ClientSession,
  QueryFilter,
  Model,
  UpdateQuery,
  PipelineStage,
  Types,
} from 'mongoose';
import {
  cursorBinding,
  decodeCursor,
  encodeCursor,
} from '../pagination/cursor';
import { TenantContext } from '../security/principal.interface';

type TenantDocument = { schoolId: string };
type SafeUpdate<T> = Partial<Omit<T, 'schoolId' | '_id'>>;

/**
 * The only query boundary for school-owned collections. Callers supply a
 * verified context, and the school predicate always wins over caller filters.
 */
export abstract class TenantRepository<T extends TenantDocument> {
  protected constructor(protected readonly model: Model<T>) {}

  protected scope(
    tenant: TenantContext,
    filter: QueryFilter<T> = {},
  ): QueryFilter<T> {
    if (!tenant?.schoolId) throw new Error('Tenant context is required');
    return { ...filter, schoolId: tenant.schoolId } as QueryFilter<T>;
  }

  aggregate<R>(tenant: TenantContext, pipeline: PipelineStage[]) {
    if (!tenant?.schoolId) throw new Error('Tenant context is required');
    return this.model
      .aggregate<R>([
        { $match: { schoolId: new Types.ObjectId(tenant.schoolId) } },
        ...pipeline,
      ])
      .exec();
  }

  find(
    tenant: TenantContext,
    filter: QueryFilter<T> = {},
    session?: ClientSession,
  ) {
    return this.model
      .find(this.scope(tenant, filter), null, { session })
      .lean()
      .exec();
  }

  async page(
    tenant: TenantContext,
    filter: QueryFilter<T>,
    limit: number,
    cursor?: string,
  ) {
    const binding = cursorBinding(tenant.schoolId, filter);
    let pageFilter = filter;
    if (cursor) {
      const { date, id } = decodeCursor(cursor, binding);
      pageFilter = {
        $and: [
          filter,
          {
            $or: [
              { createdAt: { $lt: date } },
              { createdAt: date, _id: { $lt: id } },
            ],
          },
        ],
      } as QueryFilter<T>;
    }
    const rows = await this.model
      .find(this.scope(tenant, pageFilter))
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean()
      .exec();
    const items = rows.slice(0, limit);
    const last = items.at(-1) as unknown as
      { createdAt: Date; _id: unknown } | undefined;
    return {
      items,
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(last.createdAt, String(last._id), binding)
          : null,
    };
  }

  findById(tenant: TenantContext, id: string, session?: ClientSession) {
    return this.model
      .findOne(this.scope(tenant, { _id: id } as QueryFilter<T>), null, {
        session,
      })
      .lean()
      .exec();
  }

  create(
    tenant: TenantContext,
    data: Omit<T, 'schoolId' | 'createdAt' | 'updatedAt'>,
    session?: ClientSession,
  ) {
    if (!tenant?.schoolId) throw new Error('Tenant context is required');
    return new this.model({ ...data, schoolId: tenant.schoolId }).save({
      session,
    });
  }

  updateById(
    tenant: TenantContext,
    id: string,
    update: SafeUpdate<T>,
    session?: ClientSession,
  ) {
    for (const key of Object.keys(update)) {
      if (
        key === 'schoolId' ||
        key === '_id' ||
        key.startsWith('$') ||
        key.includes('.')
      ) {
        throw new Error('Tenant identity cannot be changed');
      }
    }
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, { _id: id } as QueryFilter<T>),
        { $set: update } as UpdateQuery<T>,
        { returnDocument: 'after', runValidators: true, session },
      )
      .lean()
      .exec();
  }
}
