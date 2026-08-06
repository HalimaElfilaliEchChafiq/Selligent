/**
 * TenantAwareRepository — abstract base class for all multi-tenant entity repositories.
 *
 * Automatically scopes every query to the current tenant by reading
 * the tenantId from the CLS (Continuation-Local Storage) context set by
 * TenantResolverMiddleware. This eliminates the need to pass tenantId as a
 * parameter through every service method.
 *
 * Usage (in a feature module):
 * ```ts
 * @Injectable()
 * export class ProspectsRepository extends TenantAwareRepository<Prospect> {
 *   constructor(
 *     @InjectRepository(Prospect) repo: Repository<Prospect>,
 *     cls: ClsService,
 *   ) {
 *     super(repo, cls);
 *   }
 * }
 * ```
 *
 * Then inject `ProspectsRepository` instead of `Repository<Prospect>` and
 * call `findAllForTenant()` / `findOneForTenant()` / `createForTenant()`.
 */
import {
  Repository,
  FindManyOptions,
  FindOneOptions,
  DeepPartial,
} from 'typeorm';
import { ClsService } from 'nestjs-cls';
import { InternalServerErrorException } from '@nestjs/common';

export abstract class TenantAwareRepository<T extends { tenantId: string }> {
  protected constructor(
    protected readonly repository: Repository<T>,
    protected readonly cls: ClsService,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Find all entities scoped to the current tenant.
   * Merges any additional TypeORM FindManyOptions with the tenant where clause.
   */
  async findAllForTenant(options?: FindManyOptions<T>): Promise<T[]> {
    const tenantId = this.getTenantId();
    return this.repository.find({
      ...options,
      where: {
        ...(options?.where as object),
        tenantId,
      } as FindManyOptions<T>['where'],
    });
  }

  /**
   * Find a single entity scoped to the current tenant.
   * Throws NotFoundException if the record belongs to a different tenant.
   */
  async findOneForTenant(options: FindOneOptions<T>): Promise<T | null> {
    const tenantId = this.getTenantId();
    return this.repository.findOne({
      ...options,
      where: {
        ...(options.where as object),
        tenantId,
      } as FindOneOptions<T>['where'],
    });
  }

  /**
   * Create a new entity and automatically stamp it with the current tenant ID.
   */
  async createForTenant(data: DeepPartial<T>): Promise<T> {
    const tenantId = this.getTenantId();
    const entity = this.repository.create({
      ...data,
      tenantId,
    } as DeepPartial<T>);
    return this.repository.save(entity);
  }

  /**
   * Count entities for the current tenant.
   */
  async countForTenant(options?: FindManyOptions<T>): Promise<number> {
    const tenantId = this.getTenantId();
    return this.repository.count({
      ...options,
      where: {
        ...(options?.where as object),
        tenantId,
      } as FindManyOptions<T>['where'],
    });
  }

  /**
   * Expose the underlying TypeORM repository for complex queries
   * (e.g., QueryBuilder) when the base helpers are insufficient.
   */
  get repo(): Repository<T> {
    return this.repository;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Protected helpers
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Retrieve the tenantId from the CLS store.
   * Throws InternalServerErrorException if called outside a request context
   * (e.g., from a background job that hasn't set the CLS context).
   */
  protected getTenantId(): string {
    const tenantId = this.cls.get<string>('tenantId');
    if (!tenantId) {
      throw new InternalServerErrorException(
        'Tenant context is not set. Ensure TenantResolverMiddleware ran before this call.',
      );
    }
    return tenantId;
  }
}
