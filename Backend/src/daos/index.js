const prisma = require('../config/db.config');

const BaseDAO = require('./base.dao');
const UserDAO = require('./user.dao');
const AuthTokenDAO = require('./auth-token.dao');
const ClientContactDAO = require('./client-contact.dao');
const ContactMessageDAO = require('./contact-message.dao');
const GigDAO = require('./gig.dao');
const CalendarEventDAO = require('./calendar-event.dao');
const KanbanDAO = require('./kanban.dao');
const TransactionDAO = require('./transaction.dao');
const EmailInvoiceDAO = require('./email-invoice.dao');

// Instantiated DAO singletons (9 domain DAOs covering all 10 relational tables)
const userDAO = new UserDAO();
const authTokenDAO = new AuthTokenDAO();
const clientContactDAO = new ClientContactDAO();
const contactMessageDAO = new ContactMessageDAO();
const gigDAO = new GigDAO();
const calendarEventDAO = new CalendarEventDAO();
const kanbanDAO = new KanbanDAO();
const transactionDAO = new TransactionDAO();
const emailInvoiceDAO = new EmailInvoiceDAO();

/**
 * Executes a callback inside an atomic Prisma interactive transaction.
 * Pass the provided `tx` client into DAO methods to compose multi-table
 * operations safely without importing Prisma directly in service layers.
 *
 * @template T
 * @param {(tx: import('@prisma/client').Prisma.TransactionClient) => Promise<T>} callback
 * @param {object} [options]
 * @returns {Promise<T>}
 */
function runInTransaction(callback, options) {
  return prisma.$transaction(callback, options);
}

module.exports = {
  // Singleton DAO instances
  userDAO,
  authTokenDAO,
  clientContactDAO,
  contactMessageDAO,
  gigDAO,
  calendarEventDAO,
  kanbanDAO,
  transactionDAO,
  emailInvoiceDAO,

  // Transaction orchestrator
  runInTransaction,

  // DAO classes (for testing / DI / extension)
  BaseDAO,
  UserDAO,
  AuthTokenDAO,
  ClientContactDAO,
  ContactMessageDAO,
  GigDAO,
  CalendarEventDAO,
  KanbanDAO,
  TransactionDAO,
  EmailInvoiceDAO,
};
