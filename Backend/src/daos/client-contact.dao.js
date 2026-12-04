const BaseDAO = require('./base.dao');

/**
 * DAO for the `client_contacts` table (Prisma model: `ClientContact`).
 * FKs:
 *  - `freelancerId` -> `User.id` (relation "FreelancerContacts", `onDelete: Cascade`)
 *  - `linkedUserId?` -> `User.id` (relation "ClientAccount", `onDelete: SetNull`)
 */
class ClientContactDAO extends BaseDAO {
  constructor() {
    super('clientContact');
  }

  /**
   * Creates a client contact connected to its owning freelancer (`freelancerId`)
   * and optionally linked to a registered buyer account (`linkedUserId`).
   */
  createForFreelancer(
    freelancerId,
    { clientName, clientEmail, clientPhone, companyName, notes, linkedUserId },
    { include, tx } = {}
  ) {
    const linkedUserConnector = BaseDAO.connectOnCreateIfPresent(linkedUserId);
    return this.create(
      {
        freelancer: BaseDAO.connectById(freelancerId),
        ...(linkedUserConnector ? { linkedUser: linkedUserConnector } : {}),
        clientName,
        clientEmail,
        ...(clientPhone !== undefined ? { clientPhone } : {}),
        ...(companyName !== undefined ? { companyName } : {}),
        ...(notes !== undefined ? { notes } : {}),
      },
      { include, tx }
    );
  }

  /**
   * Explicit FK connector: links a client contact to a registered User account (`linkedUserId`).
   */
  linkToUser(contactId, linkedUserId, { include, tx } = {}) {
    return this.updateById(
      contactId,
      { linkedUser: BaseDAO.connectById(linkedUserId) },
      { include, tx }
    );
  }

  /**
   * Explicit FK connector: disconnects a client contact from its linked User account.
   */
  unlinkUser(contactId, { include, tx } = {}) {
    return this.updateById(
      contactId,
      { linkedUser: BaseDAO.disconnectRelation() },
      { include, tx }
    );
  }

  /**
   * Finds all client contacts owned by a freelancer (FK `freelancerId`),
   * with optional case-insensitive search across name, email, and company.
   */
  findByFreelancerId(
    freelancerId,
    { search, include, orderBy = { clientName: 'asc' }, skip, take, tx } = {}
  ) {
    const where = {
      freelancerId,
      ...(search
        ? {
            OR: [
              { clientName: { contains: search, mode: 'insensitive' } },
              { clientEmail: { contains: search, mode: 'insensitive' } },
              { companyName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.findMany({ where, include, orderBy, skip, take, tx });
  }

  /**
   * Finds all client contact profiles linked to a registered buyer account (FK `linkedUserId`).
   */
  findByLinkedUserId(linkedUserId, { include, orderBy = { clientName: 'asc' }, tx } = {}) {
    return this.findMany({
      where: { linkedUserId },
      include,
      orderBy,
      tx,
    });
  }

  /**
   * Ownership-scoped PK lookup ensuring the contact belongs to the specified freelancer.
   */
  findByIdAndFreelancerId(id, freelancerId, { include, tx } = {}) {
    return this.findFirst({
      where: { id, freelancerId },
      include,
      tx,
    });
  }

  /**
   * Finds a client contact for a freelancer by client email.
   */
  findByFreelancerAndEmail(freelancerId, clientEmail, { include, tx } = {}) {
    return this.findFirst({
      where: { freelancerId, clientEmail },
      include,
      tx,
    });
  }

  /**
   * Loads a client contact by PK with any requested parent/child relations:
   * `freelancer`, `linkedUser`, `gigs`, `contactMessages`, `transactions`, `emailInvoices`.
   */
  findByIdWithRelations(
    id,
    relations = {
      freelancer: true,
      linkedUser: true,
      gigs: false,
      contactMessages: false,
      transactions: false,
      emailInvoices: false,
    },
    { tx } = {}
  ) {
    return this.findById(id, { include: relations, tx });
  }
}

module.exports = ClientContactDAO;
