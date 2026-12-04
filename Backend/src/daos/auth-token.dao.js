const BaseDAO = require('./base.dao');

/**
 * DAO for the `auth_tokens` table (Prisma model: `AuthToken`).
 * FK: `userId` -> `User.id` (`onDelete: Cascade`), indexed on `[userId, tokenType]`.
 */
class AuthTokenDAO extends BaseDAO {
  constructor() {
    super('authToken');
  }

  /**
   * Creates an auth token connected to its parent User via FK `userId`.
   */
  createForUser(userId, { tokenHash, tokenType, expiresAt }, { include, tx } = {}) {
    return this.create(
      {
        user: BaseDAO.connectById(userId),
        tokenHash,
        tokenType,
        expiresAt,
      },
      { include, tx }
    );
  }

  /**
   * Finds a token by its unique hash.
   */
  findByTokenHash(tokenHash, { includeUser = false, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { tokenHash },
      ...(includeUser ? { include: { user: true } } : {}),
    });
  }

  /**
   * Finds an unused, unexpired token by hash (and optional tokenType).
   */
  findValidByTokenHash(tokenHash, tokenType, { includeUser = false, tx } = {}) {
    return this.delegate(tx).findFirst({
      where: {
        tokenHash,
        ...(tokenType ? { tokenType } : {}),
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      ...(includeUser ? { include: { user: true } } : {}),
    });
  }

  /**
   * Finds all tokens belonging to a user (FK `userId`), optionally filtered by `tokenType`.
   */
  findByUserId(userId, { tokenType, includeUser = false, orderBy = { expiresAt: 'desc' }, tx } = {}) {
    return this.findMany({
      where: {
        userId,
        ...(tokenType ? { tokenType } : {}),
      },
      ...(includeUser ? { include: { user: true } } : {}),
      orderBy,
      tx,
    });
  }

  /**
   * Finds active (unused & non-expired) tokens for a user and token type.
   */
  findActiveByUserAndType(userId, tokenType, { tx } = {}) {
    return this.findMany({
      where: {
        userId,
        tokenType,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { expiresAt: 'desc' },
      tx,
    });
  }

  /**
   * Marks a token as consumed (`usedAt = now`).
   */
  markAsUsed(id, { tx } = {}) {
    return this.updateById(id, { usedAt: new Date() }, { tx });
  }

  /**
   * Marks all unused tokens of a specific type for a user as used (revoked).
   */
  revokeAllByUserAndType(userId, tokenType, { tx } = {}) {
    return this.delegate(tx).updateMany({
      where: {
        userId,
        tokenType,
        usedAt: null,
      },
      data: { usedAt: new Date() },
    });
  }

  /**
   * Deletes all expired tokens across the table (maintenance cleanup).
   */
  deleteExpired({ tx } = {}) {
    return this.delegate(tx).deleteMany({
      where: {
        expiresAt: { lte: new Date() },
      },
    });
  }

  /**
   * Deletes all tokens belonging to a specific user.
   */
  deleteByUserId(userId, { tx } = {}) {
    return this.delegate(tx).deleteMany({
      where: { userId },
    });
  }
}

module.exports = AuthTokenDAO;
