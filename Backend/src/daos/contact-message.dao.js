const BaseDAO = require('./base.dao');

/**
 * DAO for the `contact_messages` table (Prisma model: `ContactMessage`).
 * FKs:
 *  - `contactId` -> `ClientContact.id` (`onDelete: Cascade`, indexed)
 *  - `gigId?` -> `Gig.id` (`onDelete: SetNull`)
 */
class ContactMessageDAO extends BaseDAO {
  constructor() {
    super('contactMessage');
  }

  /**
   * Creates a message connected to a client contact (`contactId`)
   * and optionally connected to a gig (`gigId`).
   */
  createForContact(
    contactId,
    { gigId, subject, messageBody, sentViaEmail = false },
    { include, tx } = {}
  ) {
    const gigConnector = BaseDAO.connectOnCreateIfPresent(gigId);
    return this.create(
      {
        contact: BaseDAO.connectById(contactId),
        ...(gigConnector ? { gig: gigConnector } : {}),
        subject,
        messageBody,
        sentViaEmail,
      },
      { include, tx }
    );
  }

  /**
   * Explicit FK connector: associates a contact message with a Gig (`gigId`).
   */
  connectToGig(messageId, gigId, { include, tx } = {}) {
    return this.updateById(
      messageId,
      { gig: BaseDAO.connectById(gigId) },
      { include, tx }
    );
  }

  /**
   * Explicit FK connector: detaches a contact message from its Gig (`gigId = null`).
   */
  disconnectFromGig(messageId, { include, tx } = {}) {
    return this.updateById(
      messageId,
      { gig: BaseDAO.disconnectRelation() },
      { include, tx }
    );
  }

  /**
   * Finds all messages belonging to a client contact (FK `contactId`).
   */
  findByContactId(
    contactId,
    { include, orderBy = { createdAt: 'desc' }, skip, take, tx } = {}
  ) {
    return this.findMany({
      where: { contactId },
      include,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Finds all messages associated with a specific gig (FK `gigId`).
   */
  findByGigId(gigId, { include, orderBy = { createdAt: 'desc' }, skip, take, tx } = {}) {
    return this.findMany({
      where: { gigId },
      include,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Finds all messages exchanged with a client contact for a specific gig.
   */
  findByContactAndGig(contactId, gigId, { include, orderBy = { createdAt: 'desc' }, tx } = {}) {
    return this.findMany({
      where: { contactId, gigId },
      include,
      orderBy,
      tx,
    });
  }

  /**
   * Loads a message by PK with its parent `contact` and optional `gig`.
   */
  findByIdWithRelations(id, relations = { contact: true, gig: true }, { tx } = {}) {
    return this.findById(id, { include: relations, tx });
  }

  /**
   * Marks a logged contact message as dispatched via email (`sentViaEmail = true`).
   */
  markSentViaEmail(id, { tx } = {}) {
    return this.updateById(id, { sentViaEmail: true }, { tx });
  }
}

module.exports = ContactMessageDAO;
