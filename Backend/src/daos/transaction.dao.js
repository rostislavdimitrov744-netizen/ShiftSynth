const BaseDAO = require('./base.dao');

/**
 * DAO for the `transactions` table (Prisma model: `Transaction`).
 * Powers the Stripe Payment & Banking Transaction System.
 * FKs (all `onDelete: Restrict`):
 *  - `gigId` -> `Gig.id`
 *  - `freelancerId` -> `User.id`
 *  - `clientContactId` -> `ClientContact.id`
 * Unique keys: `stripePaymentId`, `bankRefCode?`
 * Index: `[freelancerId, status]`
 */
class TransactionDAO extends BaseDAO {
  constructor() {
    super('transaction');
  }

  /**
   * Creates a transaction connected to its Gig, Freelancer (User), and ClientContact FKs.
   */
  createForGigPayment(
    {
      gigId,
      freelancerId,
      clientContactId,
      stripePaymentId,
      transactionType,
      amount,
      currency,
      bankRefCode,
      cardOrAcctLast4,
      status,
      processedAt,
    },
    { include, tx } = {}
  ) {
    return this.create(
      {
        gig: BaseDAO.connectById(gigId),
        freelancer: BaseDAO.connectById(freelancerId),
        clientContact: BaseDAO.connectById(clientContactId),
        stripePaymentId,
        ...(transactionType !== undefined ? { transactionType } : {}),
        amount,
        ...(currency !== undefined ? { currency } : {}),
        ...(bankRefCode !== undefined ? { bankRefCode } : {}),
        ...(cardOrAcctLast4 !== undefined ? { cardOrAcctLast4 } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(processedAt !== undefined ? { processedAt } : {}),
      },
      { include, tx }
    );
  }

  /**
   * Finds a transaction by its unique Stripe PaymentIntent / Charge ID.
   */
  findByStripePaymentId(stripePaymentId, { include, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { stripePaymentId },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Finds a transaction by its unique bank reference code.
   */
  findByBankRefCode(bankRefCode, { include, tx } = {}) {
    return this.delegate(tx).findUnique({
      where: { bankRefCode },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Finds all transactions linked to a specific gig (FK `gigId`).
   */
  findByGigId(gigId, { status, includeInvoice = false, orderBy = { processedAt: 'desc' }, tx } = {}) {
    return this.findMany({
      where: {
        gigId,
        ...(status ? { status } : {}),
      },
      ...(includeInvoice ? { include: { emailInvoice: true } } : {}),
      orderBy,
      tx,
    });
  }

  /**
   * Finds all transactions belonging to a freelancer (FK `freelancerId`),
   * optionally filtered by `status` and `transactionType`.
   */
  findByFreelancerId(
    freelancerId,
    { status, transactionType, include, orderBy = { processedAt: 'desc' }, skip, take, tx } = {}
  ) {
    return this.findMany({
      where: {
        freelancerId,
        ...(status ? { status } : {}),
        ...(transactionType ? { transactionType } : {}),
      },
      include,
      orderBy,
      skip,
      take,
      tx,
    });
  }

  /**
   * Finds all transactions linked to a specific client contact (FK `clientContactId`).
   */
  findByClientContactId(
    clientContactId,
    { status, include, orderBy = { processedAt: 'desc' }, skip, take, tx } = {}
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
   * Ownership-scoped PK lookup ensuring the transaction belongs to the specified freelancer.
   */
  findByIdAndFreelancerId(id, freelancerId, { include, tx } = {}) {
    return this.findFirst({
      where: { id, freelancerId },
      include,
      tx,
    });
  }

  /**
   * Loads a transaction by PK along with its parent & 1:1 child relations:
   * `gig`, `freelancer`, `clientContact`, `emailInvoice`.
   */
  findByIdWithRelations(
    id,
    relations = {
      gig: true,
      freelancer: true,
      clientContact: true,
      emailInvoice: true,
    },
    { tx } = {}
  ) {
    return this.findById(id, { include: relations, tx });
  }

  /**
   * Updates transaction status and optional banking/settlement metadata.
   */
  updateStatus(
    id,
    status,
    { processedAt, bankRefCode, cardOrAcctLast4 } = {},
    { include, tx } = {}
  ) {
    return this.updateById(
      id,
      {
        status,
        ...(processedAt !== undefined ? { processedAt } : {}),
        ...(bankRefCode !== undefined ? { bankRefCode } : {}),
        ...(cardOrAcctLast4 !== undefined ? { cardOrAcctLast4 } : {}),
      },
      { include, tx }
    );
  }
}

module.exports = TransactionDAO;
