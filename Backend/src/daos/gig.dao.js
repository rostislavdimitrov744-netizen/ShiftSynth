const BaseDAO = require('./base.dao');

/**
 * DAO for the `gigs` table (Prisma model: `Gig`).
 * FKs:
 *  - `freelancerId` -> `User.id` (`onDelete: Cascade`)
 *  - `clientContactId` -> `ClientContact.id` (`onDelete: Restrict`)
 * Index: `[freelancerId, status]`
 */
class GigDAO extends BaseDAO {
  constructor() {
    super('gig');
  }

  /**
   * Creates a gig connected to both its freelancer (`freelancerId`)
   * and client contact (`clientContactId`).
   */
  createForFreelancerAndClient(
    freelancerId,
    clientContactId,
    { title, description, compensation, startTime, deadlineEndTime, status },
    { include, tx } = {}
  ) {
    return this.create(
      {
        freelancer: BaseDAO.connectById(freelancerId),
        clientContact: BaseDAO.connectById(clientContactId),
        title,
        ...(description !== undefined ? { description } : {}),
        compensation,
        startTime,
        deadlineEndTime,
        ...(status !== undefined ? { status } : {}),
      },
      { include, tx }
    );
  }

  /**
   * Explicit FK connector: reassigns a gig to a different client contact (`clientContactId`).
   */
  reassignClientContact(gigId, clientContactId, { include, tx } = {}) {
    return this.updateById(
      gigId,
      { clientContact: BaseDAO.connectById(clientContactId) },
      { include, tx }
    );
  }

  /**
   * Finds all gigs belonging to a freelancer (FK `freelancerId`),
   * optionally filtered by `status`.
   */
  findByFreelancerId(
    freelancerId,
    { status, include, orderBy = { startTime: 'asc' }, skip, take, tx } = {}
  ) {
    return this.findMany({
      where: {
        freelancerId,
        ...(status ? { status } : {}),
      },
      include,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Finds all gigs associated with a specific client contact (FK `clientContactId`).
   */
  findByClientContactId(
    clientContactId,
    { status, include, orderBy = { startTime: 'asc' }, skip, take, tx } = {}
  ) {
    return this.findMany({
      where: {
        clientContactId,
        ...(status ? { status } : {}),
      },
      include,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Ownership-scoped PK lookup ensuring the gig belongs to the specified freelancer.
   */
  findByIdAndFreelancerId(id, freelancerId, { include, tx } = {}) {
    return this.findFirst({
      where: { id, freelancerId },
      include,
      tx,
    });
  }

  /**
   * Loads a gig by PK along with any requested FK relations:
   * `freelancer`, `clientContact`, `calendarEvents`, `kanbanBoard`, `contactMessages`, `transactions`.
   */
  findByIdWithRelations(
    id,
    relations = {
      freelancer: true,
      clientContact: true,
      calendarEvents: false,
      kanbanBoard: false,
      contactMessages: false,
      transactions: false,
    },
    { tx } = {}
  ) {
    return this.findById(id, { include: relations, tx });
  }

  /**
   * Loads the full gig workspace: client contact, 1:1 Kanban board with ordered tasks,
   * calendar events, and payment transactions.
   */
  findByIdWithWorkspace(id, { tx } = {}) {
    return this.findById(id, {
      include: {
        clientContact: true,
        kanbanBoard: {
          include: {
            tasks: {
              orderBy: [{ columnStatus: 'asc' }, { positionOrder: 'asc' }],
            },
          },
        },
        calendarEvents: {
          orderBy: { startTime: 'asc' },
        },
        transactions: {
          include: { emailInvoice: true },
        },
      },
      tx,
    });
  }

  /**
   * Updates a gig's lifecycle status (`PENDING` | `ACCEPTED` | `IN_PROGRESS` | `COMPLETED` | `CANCELLED`).
   */
  updateStatus(id, status, { include, tx } = {}) {
    return this.updateById(id, { status }, { include, tx });
  }
}

module.exports = GigDAO;
