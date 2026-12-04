const prisma = require('../config/db.config');

/**
 * Shared base Data Access Object providing standard PK CRUD operations,
 * Prisma interactive transaction (`tx`) propagation, and FK relation connectors.
 */
class BaseDAO {
  /**
   * @param {string} modelName - Prisma client model delegate name (e.g. 'user', 'gig').
   */
  constructor(modelName) {
    if (!modelName) {
      throw new Error('BaseDAO requires a Prisma modelName.');
    }
    this.modelName = modelName;
  }

  /**
   * Resolves the Prisma delegate using either an active transaction client (`tx`)
   * or the default singleton Prisma client.
   *
   * @param {import('@prisma/client').PrismaClient | import('@prisma/client').Prisma.TransactionClient} [tx]
   */
  delegate(tx = prisma) {
    return tx[this.modelName];
  }

  /**
   * Builds a required Prisma FK relation connector clause.
   * @param {string} id
   */
  static connectById(id) {
    if (!id) {
      throw new Error('A valid foreign key id is required to connect a relation.');
    }
    return { connect: { id } };
  }

  /**
   * Builds an optional Prisma FK relation connector clause:
   * - `undefined` => omit field (no change)
   * - `null` => `{ disconnect: true }` (unlink optional FK)
   * - `string` => `{ connect: { id } }` (link FK)
   *
   * @param {string | null | undefined} id
   */
  static connectOptionalById(id) {
    if (id === undefined) return undefined;
    if (id === null) return { disconnect: true };
    return { connect: { id } };
  }

  /**
   * Builds a Prisma FK disconnect clause for nullable relations.
   */
  static disconnectRelation() {
    return { disconnect: true };
  }

  /**
   * Builds a safe create-time optional FK connector (omits when null/undefined).
   * @param {string | null | undefined} id
   */
  static connectOnCreateIfPresent(id) {
    return id ? { connect: { id } } : undefined;
  }

  /**
   * Finds a single record by its UUID primary key.
   */
  findById(id, { include, select, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { id },
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
    });
  }

  /**
   * Finds multiple records matching optional filter, pagination, and sort options.
   */
  findMany({ where, include, select, orderBy, skip, take, tx } = {}) {
    return this.delegate(tx).findMany({
      ...(where ? { where } : {}),
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
      ...(orderBy ? { orderBy } : {}),
      ...(skip !== undefined ? { skip } : {}),
      ...(take !== undefined ? { take } : {}),
    });
  }

  /**
   * Finds the first record matching the given criteria.
   */
  findFirst({ where, include, select, orderBy, tx } = {}) {
    return this.delegate(tx).findFirst({
      ...(where ? { where } : {}),
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
      ...(orderBy ? { orderBy } : {}),
    });
  }

  /**
   * Creates a new record.
   */
  create(data, { include, select, tx } = {}) {
    return this.delegate(tx).create({
      data,
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
    });
  }

  /**
   * Updates an existing record by its UUID primary key.
   */
  updateById(id, data, { include, select, tx } = {}) {
    return this.delegate(tx).update({
      where: { id },
      data,
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
    });
  }

  /**
   * Deletes an existing record by its UUID primary key.
   */
  deleteById(id, { tx } = {}) {
    return this.delegate(tx).delete({
      where: { id },
    });
  }

  /**
   * Counts records matching the given where clause.
   */
  count(where = {}, { tx } = {}) {
    return this.delegate(tx).count({ where });
  }

  /**
   * Checks whether a record with the given UUID primary key exists.
   */
  async existsById(id, { tx } = {}) {
    const record = await this.delegate(tx).findUnique({
      where: { id },
      select: { id: true },
    });
    return Boolean(record);
  }
}

module.exports = BaseDAO;
