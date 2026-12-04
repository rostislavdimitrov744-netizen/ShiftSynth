const BaseDAO = require('./base.dao');

/**
 * DAO for the `users` table (Prisma model: `User`).
 * Handles unique identity lookups, verification/security updates,
 * and parent-to-child relation loading across all 6 outgoing FK relations.
 */
class UserDAO extends BaseDAO {
  constructor() {
    super('user');
  }

  /**
   * Finds a user by unique email address.
   */
  findByEmail(email, { include, select, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { email },
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
    });
  }

  /**
   * Finds a user by unique username.
   */
  findByUsername(username, { include, select, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { username },
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
    });
  }

  /**
   * Finds a user by unique phone number.
   */
  findByPhoneNumber(phoneNumber, { include, select, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { phoneNumber },
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
    });
  }

  /**
   * Finds a user by either email or username (used during login).
   */
  findByEmailOrUsername(identifier, { include, select, tx } = {}) {
    return this.delegate(tx).findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
      ...(include ? { include } : {}),
      ...(select ? { select } : {}),
    });
  }

  /**
   * Loads a user by PK along with any requested FK-linked child relations:
   * `authTokens`, `clientContacts` (FreelancerContacts), `clientProfiles` (ClientAccount),
   * `gigs`, `calendarEvents`, `transactions`.
   */
  findByIdWithRelations(
    id,
    relations = {
      authTokens: false,
      clientContacts: false,
      clientProfiles: false,
      gigs: false,
      calendarEvents: false,
      transactions: false,
    },
    { tx } = {}
  ) {
    return this.findById(id, { include: relations, tx });
  }

  /**
   * Lists users filtered by site role (`USER` | `ADMIN`).
   */
  findByRole(siteRole, { select, orderBy = { createdAt: 'desc' }, skip, take, tx } = {}) {
    return this.findMany({
      where: { siteRole },
      select,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Lists users filtered by service preference (`SELL_SERVICES` | `BUY_SERVICES` | `BOTH`).
   */
  findByPreference(userPreference, { select, orderBy = { createdAt: 'desc' }, skip, take, tx } = {}) {
    return this.findMany({
      where: { userPreference },
      select,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Marks a user's email address as verified.
   */
  markEmailVerified(id, { select, tx } = {}) {
    return this.updateById(id, { isEmailVerified: true }, { select, tx });
  }

  /**
   * Marks a user's phone number as verified.
   */
  markPhoneVerified(id, { select, tx } = {}) {
    return this.updateById(id, { isPhoneVerified: true }, { select, tx });
  }

  /**
   * Updates a user's password hash.
   */
  updatePasswordHash(id, passwordHash, { select, tx } = {}) {
    return this.updateById(id, { passwordHash }, { select, tx });
  }

  /**
   * Updates a user's site-level role (`USER` | `ADMIN`).
   */
  updateSiteRole(id, siteRole, { select, tx } = {}) {
    return this.updateById(id, { siteRole }, { select, tx });
  }
}

module.exports = UserDAO;
