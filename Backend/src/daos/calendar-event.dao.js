const BaseDAO = require('./base.dao');

/**
 * DAO for the `calendar_events` table (Prisma model: `CalendarEvent`).
 * Powers the Unified Deadline Calendar and schedule conflict detection.
 * FKs:
 *  - `userId` -> `User.id` (`onDelete: Cascade`)
 *  - `gigId?` -> `Gig.id` (`onDelete: Cascade`)
 * Index: `[userId, startTime, endTime]`
 */
class CalendarEventDAO extends BaseDAO {
  constructor() {
    super('calendarEvent');
  }

  /**
   * Creates a calendar event connected to its owning user (`userId`)
   * and optionally connected to a gig (`gigId`).
   */
  createForUser(
    userId,
    { gigId, title, startTime, endTime, eventType },
    { include, tx } = {}
  ) {
    const gigConnector = BaseDAO.connectOnCreateIfPresent(gigId);
    return this.create(
      {
        user: BaseDAO.connectById(userId),
        ...(gigConnector ? { gig: gigConnector } : {}),
        title,
        startTime,
        endTime,
        eventType,
      },
      { include, tx }
    );
  }

  /**
   * Explicit FK connector: links a calendar event to a Gig (`gigId`).
   */
  connectToGig(eventId, gigId, { include, tx } = {}) {
    return this.updateById(
      eventId,
      { gig: BaseDAO.connectById(gigId) },
      { include, tx }
    );
  }

  /**
   * Explicit FK connector: disconnects a calendar event from its Gig (`gigId = null`).
   */
  disconnectFromGig(eventId, { include, tx } = {}) {
    return this.updateById(
      eventId,
      { gig: BaseDAO.disconnectRelation() },
      { include, tx }
    );
  }

  /**
   * Finds all calendar events for a user (FK `userId`).
   */
  findByUserId(
    userId,
    { eventType, includeGig = false, orderBy = { startTime: 'asc' }, tx } = {}
  ) {
    return this.findMany({
      where: {
        userId,
        ...(eventType ? { eventType } : {}),
      },
      ...(includeGig ? { include: { gig: true } } : {}),
      orderBy,
      tx,
    });
  }

  /**
   * Unified Deadline Calendar range query: returns all events overlapping `[rangeStart, rangeEnd]`.
   */
  findByUserIdInRange(
    userId,
    rangeStart,
    rangeEnd,
    { eventType, includeGig = true, tx } = {}
  ) {
    return this.findMany({
      where: {
        userId,
        ...(eventType ? { eventType } : {}),
        startTime: { lt: rangeEnd },
        endTime: { gt: rangeStart },
      },
      ...(includeGig ? { include: { gig: true } } : {}),
      orderBy: { startTime: 'asc' },
      tx,
    });
  }

  /**
   * Conflict detection query for Gig Acceptance:
   * finds any existing event for `userId` where `existing.startTime < endTime AND existing.endTime > startTime`.
   */
  findOverlappingEvents(
    userId,
    startTime,
    endTime,
    { excludeEventId, includeGig = false, tx } = {}
  ) {
    return this.findMany({
      where: {
        userId,
        ...(excludeEventId ? { id: { not: excludeEventId } } : {}),
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
      ...(includeGig ? { include: { gig: true } } : {}),
      orderBy: { startTime: 'asc' },
      tx,
    });
  }

  /**
   * Finds all calendar events linked to a specific gig (FK `gigId`).
   */
  findByGigId(gigId, { include, orderBy = { startTime: 'asc' }, tx } = {}) {
    return this.findMany({
      where: { gigId },
      include,
      orderBy,
      tx,
    });
  }

  /**
   * Ownership-scoped PK lookup ensuring the calendar event belongs to the specified user.
   */
  findByIdAndUserId(id, userId, { include, tx } = {}) {
    return this.findFirst({
      where: { id, userId },
      include,
      tx,
    });
  }

  /**
   * Deletes all calendar events linked to a specific gig (e.g. when a gig is cancelled).
   */
  deleteByGigId(gigId, { tx } = {}) {
    return this.delegate(tx).deleteMany({
      where: { gigId },
    });
  }
}

module.exports = CalendarEventDAO;
