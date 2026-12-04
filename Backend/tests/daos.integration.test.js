const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const prisma = require('../src/config/db.config');
const {
  userDAO,
  authTokenDAO,
  clientContactDAO,
  contactMessageDAO,
  gigDAO,
  calendarEventDAO,
  kanbanDAO,
  transactionDAO,
  emailInvoiceDAO,
  runInTransaction,
} = require('../src/daos');

const suffix = crypto.randomUUID().slice(0, 8);

// Track created IDs for guaranteed cleanup in reverse FK order
const created = {
  emailInvoiceIds: [],
  transactionIds: [],
  kanbanTaskIds: [],
  kanbanBoardIds: [],
  calendarEventIds: [],
  contactMessageIds: [],
  gigIds: [],
  clientContactIds: [],
  authTokenIds: [],
  userIds: [],
};

describe('ShiftSynth DAO Layer — PostgreSQL Integration Suite (All 10 Tables)', () => {
  let freelancer;
  let buyer;
  let contact;
  let gig;
  let board;
  let calendarEvent;
  let transaction;
  let invoice;

  after(async () => {
    // Teardown in reverse FK dependency order (respecting Restrict constraints)
    for (const id of created.emailInvoiceIds) {
      await emailInvoiceDAO.deleteById(id).catch(() => {});
    }
    for (const id of created.transactionIds) {
      await transactionDAO.deleteById(id).catch(() => {});
    }
    for (const id of created.kanbanTaskIds) {
      await kanbanDAO.deleteTaskById(id).catch(() => {});
    }
    for (const id of created.kanbanBoardIds) {
      await kanbanDAO.deleteBoardById(id).catch(() => {});
    }
    for (const id of created.calendarEventIds) {
      await calendarEventDAO.deleteById(id).catch(() => {});
    }
    for (const id of created.contactMessageIds) {
      await contactMessageDAO.deleteById(id).catch(() => {});
    }
    for (const id of created.gigIds) {
      await gigDAO.deleteById(id).catch(() => {});
    }
    for (const id of created.clientContactIds) {
      await clientContactDAO.deleteById(id).catch(() => {});
    }
    for (const id of created.authTokenIds) {
      await authTokenDAO.deleteById(id).catch(() => {});
    }
    for (const id of created.userIds) {
      await userDAO.deleteById(id).catch(() => {});
    }

    await prisma.$disconnect();
  });

  it('1. UserDAO & AuthTokenDAO: creates users, runs unique lookups, and manages FK tokens', async () => {
    freelancer = await userDAO.create({
      email: `freelancer-${suffix}@shiftsynth.test`,
      phoneNumber: `+1555${suffix.slice(0, 6)}`,
      username: `freelancer_${suffix}`,
      fullName: 'Test Freelancer',
      passwordHash: 'hashed_password_placeholder',
      userPreference: 'SELL_SERVICES',
      siteRole: 'USER',
    });
    created.userIds.push(freelancer.id);

    buyer = await userDAO.create({
      email: `buyer-${suffix}@shiftsynth.test`,
      username: `buyer_${suffix}`,
      fullName: 'Test Buyer',
      passwordHash: 'hashed_password_placeholder',
      userPreference: 'BUY_SERVICES',
      siteRole: 'USER',
    });
    created.userIds.push(buyer.id);

    const byEmail = await userDAO.findByEmail(freelancer.email);
    assert.equal(byEmail.id, freelancer.id);

    const byUsername = await userDAO.findByEmailOrUsername(freelancer.username);
    assert.equal(byUsername.id, freelancer.id);

    const byPhone = await userDAO.findByPhoneNumber(freelancer.phoneNumber);
    assert.equal(byPhone.id, freelancer.id);

    const verified = await userDAO.markEmailVerified(freelancer.id);
    assert.equal(verified.isEmailVerified, true);

    // AuthToken FK -> User.id
    const token = await authTokenDAO.createForUser(
      freelancer.id,
      {
        tokenHash: `hash_${suffix}`,
        tokenType: 'VERIFY_EMAIL',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
      { include: { user: true } }
    );
    created.authTokenIds.push(token.id);

    assert.equal(token.userId, freelancer.id);
    assert.equal(token.user.email, freelancer.email);

    const validToken = await authTokenDAO.findValidByTokenHash(token.tokenHash, 'VERIFY_EMAIL');
    assert.equal(validToken.id, token.id);

    const usedToken = await authTokenDAO.markAsUsed(token.id);
    assert.ok(usedToken.usedAt instanceof Date);

    const afterUse = await authTokenDAO.findValidByTokenHash(token.tokenHash, 'VERIFY_EMAIL');
    assert.equal(afterUse, null);
  });

  it('2. ClientContactDAO: creates contact for freelancer and connects/disconnects linkedUserId FK', async () => {
    contact = await clientContactDAO.createForFreelancer(
      freelancer.id,
      {
        clientName: 'Acme Corp Buyer',
        clientEmail: buyer.email,
        companyName: 'Acme Corp',
        notes: 'VIP client',
      },
      { include: { freelancer: true } }
    );
    created.clientContactIds.push(contact.id);

    assert.equal(contact.freelancerId, freelancer.id);
    assert.equal(contact.linkedUserId, null);

    // Connect optional FK linkedUserId -> buyer.id
    const linked = await clientContactDAO.linkToUser(contact.id, buyer.id, {
      include: { linkedUser: true },
    });
    assert.equal(linked.linkedUserId, buyer.id);
    assert.equal(linked.linkedUser.id, buyer.id);

    const buyerProfiles = await clientContactDAO.findByLinkedUserId(buyer.id);
    assert.equal(buyerProfiles.length, 1);
    assert.equal(buyerProfiles[0].id, contact.id);

    // Search by freelancer
    const searched = await clientContactDAO.findByFreelancerId(freelancer.id, {
      search: 'acme',
    });
    assert.equal(searched.length, 1);

    // Disconnect & reconnect to test unlinkUser
    const unlinked = await clientContactDAO.unlinkUser(contact.id);
    assert.equal(unlinked.linkedUserId, null);

    await clientContactDAO.linkToUser(contact.id, buyer.id);
  });

  it('3. GigDAO + CalendarEventDAO + KanbanDAO: atomic Gig Acceptance workflow via runInTransaction', async () => {
    const startTime = new Date('2026-12-10T09:00:00.000Z');
    const deadlineEndTime = new Date('2026-12-10T17:00:00.000Z');

    gig = await gigDAO.createForFreelancerAndClient(
      freelancer.id,
      contact.id,
      {
        title: `Build Landing Page ${suffix}`,
        description: 'Responsive Angular landing page',
        compensation: '1500.00',
        startTime,
        deadlineEndTime,
      },
      { include: { freelancer: true, clientContact: true } }
    );
    created.gigIds.push(gig.id);

    assert.equal(gig.freelancerId, freelancer.id);
    assert.equal(gig.clientContactId, contact.id);
    assert.equal(gig.status, 'PENDING');

    // Atomic Gig Acceptance: check conflict -> accept gig -> create calendar event -> provision 1:1 kanban board
    const acceptanceResult = await runInTransaction(async (tx) => {
      const conflicts = await calendarEventDAO.findOverlappingEvents(
        freelancer.id,
        startTime,
        deadlineEndTime,
        { tx }
      );
      assert.equal(conflicts.length, 0);

      const acceptedGig = await gigDAO.updateStatus(gig.id, 'ACCEPTED', { tx });
      const createdEvent = await calendarEventDAO.createForUser(
        freelancer.id,
        {
          gigId: gig.id,
          title: gig.title,
          startTime,
          endTime: deadlineEndTime,
          eventType: 'GIG_BOOKING',
        },
        { tx }
      );
      const createdBoard = await kanbanDAO.createBoardForGig(
        gig.id,
        { boardTitle: `${gig.title} — Board` },
        { tx }
      );

      return { acceptedGig, createdEvent, createdBoard };
    });

    calendarEvent = acceptanceResult.createdEvent;
    board = acceptanceResult.createdBoard;
    created.calendarEventIds.push(calendarEvent.id);
    created.kanbanBoardIds.push(board.id);

    assert.equal(acceptanceResult.acceptedGig.status, 'ACCEPTED');
    assert.equal(calendarEvent.gigId, gig.id);
    assert.equal(board.gigId, gig.id);

    // Conflict detection should now catch an overlapping time slot
    const overlapping = await calendarEventDAO.findOverlappingEvents(
      freelancer.id,
      new Date('2026-12-10T12:00:00.000Z'),
      new Date('2026-12-10T18:00:00.000Z')
    );
    assert.equal(overlapping.length, 1);
    assert.equal(overlapping[0].id, calendarEvent.id);

    // Kanban tasks on the per-gig board
    const nextPos0 = await kanbanDAO.getNextPositionOrder(board.id, 'TODO');
    assert.equal(nextPos0, 0);

    const taskA = await kanbanDAO.createTaskForBoard(board.id, {
      title: 'Design wireframe',
      columnStatus: 'TODO',
      priority: 'HIGH',
      positionOrder: nextPos0,
    });
    created.kanbanTaskIds.push(taskA.id);

    const nextPos1 = await kanbanDAO.getNextPositionOrder(board.id, 'TODO');
    assert.equal(nextPos1, 1);

    const taskB = await kanbanDAO.createTaskForBoard(board.id, {
      title: 'Implement components',
      columnStatus: 'TODO',
      priority: 'MEDIUM',
      positionOrder: nextPos1,
    });
    created.kanbanTaskIds.push(taskB.id);

    // Reorder column tasks so taskB is before taskA
    await kanbanDAO.reorderColumnTasks(board.id, 'TODO', [taskB.id, taskA.id]);
    const todoTasks = await kanbanDAO.findTasksByBoardAndColumn(board.id, 'TODO');
    assert.deepEqual(
      todoTasks.map((t) => t.id),
      [taskB.id, taskA.id]
    );

    // Move taskB to IN_PROGRESS
    const moved = await kanbanDAO.moveTask(taskB.id, {
      columnStatus: 'IN_PROGRESS',
      positionOrder: 0,
    });
    assert.equal(moved.columnStatus, 'IN_PROGRESS');

    // Load full gig workspace via GigDAO
    const workspace = await gigDAO.findByIdWithWorkspace(gig.id);
    assert.equal(workspace.kanbanBoard.id, board.id);
    assert.equal(workspace.kanbanBoard.tasks.length, 2);
    assert.equal(workspace.calendarEvents.length, 1);
  });

  it('4. ContactMessageDAO: logs message and connects/disconnects optional gigId FK', async () => {
    const msg = await contactMessageDAO.createForContact(
      contact.id,
      {
        subject: 'Project Kickoff',
        messageBody: 'Excited to get started on your landing page!',
      },
      { include: { contact: true } }
    );
    created.contactMessageIds.push(msg.id);

    assert.equal(msg.contactId, contact.id);
    assert.equal(msg.gigId, null);

    const connected = await contactMessageDAO.connectToGig(msg.id, gig.id);
    assert.equal(connected.gigId, gig.id);

    const sent = await contactMessageDAO.markSentViaEmail(msg.id);
    assert.equal(sent.sentViaEmail, true);

    const byContactAndGig = await contactMessageDAO.findByContactAndGig(contact.id, gig.id);
    assert.equal(byContactAndGig.length, 1);

    const disconnected = await contactMessageDAO.disconnectFromGig(msg.id);
    assert.equal(disconnected.gigId, null);
  });

  it('5. TransactionDAO & EmailInvoiceDAO: atomic Stripe payment + 1:1 email invoice creation', async () => {
    const result = await runInTransaction(async (tx) => {
      const createdTx = await transactionDAO.createForGigPayment(
        {
          gigId: gig.id,
          freelancerId: freelancer.id,
          clientContactId: contact.id,
          stripePaymentId: `pi_test_${suffix}`,
          transactionType: 'PAYMENT',
          amount: '1500.00',
          currency: 'USD',
          bankRefCode: `BNK-${suffix}`,
          cardOrAcctLast4: '4242',
          status: 'COMPLETED',
          processedAt: new Date(),
        },
        { tx }
      );

      const createdInvoice = await emailInvoiceDAO.createForTransaction(
        createdTx.id,
        contact.id,
        {
          invoiceNumber: `INV-2026-${suffix}`,
          recipientEmail: contact.clientEmail,
          receiptSnapshot: {
            stripePaymentId: createdTx.stripePaymentId,
            amount: '1500.00',
            currency: 'USD',
            gigTitle: gig.title,
          },
          deliveryStatus: 'PENDING',
        },
        { tx }
      );

      return { createdTx, createdInvoice };
    });

    transaction = result.createdTx;
    invoice = result.createdInvoice;
    created.transactionIds.push(transaction.id);
    created.emailInvoiceIds.push(invoice.id);

    const byStripe = await transactionDAO.findByStripePaymentId(transaction.stripePaymentId, {
      include: { emailInvoice: true },
    });
    assert.equal(byStripe.id, transaction.id);
    assert.equal(byStripe.emailInvoice.id, invoice.id);

    const byBankRef = await transactionDAO.findByBankRefCode(transaction.bankRefCode);
    assert.equal(byBankRef.id, transaction.id);

    const byInvoiceNum = await emailInvoiceDAO.findByInvoiceNumber(invoice.invoiceNumber);
    assert.equal(byInvoiceNum.transactionId, transaction.id);

    const sentInvoice = await emailInvoiceDAO.updateDeliveryStatus(invoice.id, 'SENT', {
      sentAt: new Date(),
    });
    assert.equal(sentInvoice.deliveryStatus, 'SENT');
    assert.ok(sentInvoice.sentAt instanceof Date);

    // Verify UserDAO parent-to-child relation loading across all linked tables
    const fullFreelancer = await userDAO.findByIdWithRelations(freelancer.id, {
      authTokens: true,
      clientContacts: true,
      gigs: true,
      calendarEvents: true,
      transactions: true,
    });
    assert.equal(fullFreelancer.authTokens.length, 1);
    assert.equal(fullFreelancer.clientContacts.length, 1);
    assert.equal(fullFreelancer.gigs.length, 1);
    assert.equal(fullFreelancer.calendarEvents.length, 1);
    assert.equal(fullFreelancer.transactions.length, 1);
  });
});
