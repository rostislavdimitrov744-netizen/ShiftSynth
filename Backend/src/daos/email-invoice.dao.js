const BaseDAO = require('./base.dao');

/**
 * DAO for the `email_invoices` table (Prisma model: `EmailInvoice`).
 * Powers the Automated Client Email Invoicing / Receipt System.
 * FKs:
 *  - `transactionId` (UQ, 1:1) -> `Transaction.id` (`onDelete: Cascade`)
 *  - `clientContactId` -> `ClientContact.id` (`onDelete: Restrict`)
 * Unique keys: `transactionId`, `invoiceNumber`
 */
class EmailInvoiceDAO extends BaseDAO {
  constructor() {
    super('emailInvoice');
  }

  /**
   * Creates an email invoice connected 1:1 to a Transaction (`transactionId`)
   * and to the recipient ClientContact (`clientContactId`).
   */
  createForTransaction(
    transactionId,
    clientContactId,
    { invoiceNumber, recipientEmail, receiptSnapshot, deliveryStatus, sentAt },
    { include, tx } = {}
  ) {
    return this.create(
      {
        transaction: BaseDAO.connectById(transactionId),
        clientContact: BaseDAO.connectById(clientContactId),
        invoiceNumber,
        recipientEmail,
        receiptSnapshot,
        ...(deliveryStatus !== undefined ? { deliveryStatus } : {}),
        ...(sentAt !== undefined ? { sentAt } : {}),
      },
      { include, tx }
    );
  }

  /**
   * Finds an invoice by its unique 1:1 FK `transactionId`.
   */
  findByTransactionId(transactionId, { include, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { transactionId },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Finds an invoice by its unique human-readable `invoiceNumber` (e.g. "INV-2026-00042").
   */
  findByInvoiceNumber(invoiceNumber, { include, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { invoiceNumber },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Finds all invoices associated with a client contact (FK `clientContactId`).
   */
  findByClientContactId(
    clientContactId,
    { deliveryStatus, include, orderBy = { sentAt: 'desc' }, skip, take, tx } = {}
  ) {
    return this.findMany({
      where: {
        clientContactId,
        ...(deliveryStatus ? { deliveryStatus } : {}),
      },
      include,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Finds all invoices with a specific delivery status (`PENDING` | `SENT` | `FAILED`).
   */
  findByDeliveryStatus(deliveryStatus, { include, skip, take, tx } = {}) {
    return this.findMany({
      where: { deliveryStatus },
      include,
      skip,
      take,
      tx,
    });
  }

  /**
   * Loads an invoice by PK along with its parent `transaction` and `clientContact`.
   */
  findByIdWithRelations(
    id,
    relations = { transaction: true, clientContact: true },
    { tx } = {}
  ) {
    return this.findById(id, { include: relations, tx });
  }

  /**
   * Updates the invoice email delivery status and optional `sentAt` timestamp.
   */
  updateDeliveryStatus(id, deliveryStatus, { sentAt } = {}, { include, tx } = {}) {
    return this.updateById(
      id,
      {
        deliveryStatus,
        ...(sentAt !== undefined ? { sentAt } : {}),
      },
      { include, tx }
    );
  }
}

module.exports = EmailInvoiceDAO;
