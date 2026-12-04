const prisma = require('../config/db.config');
const BaseDAO = require('./base.dao');

/**
 * Unified DAO for the Per-Gig Kanban tables:
 *  - `kanban_boards` (Prisma model: `KanbanBoard`, 1:1 FK `gigId` UQ -> `Gig.id`, `onDelete: Cascade`)
 *  - `kanban_tasks` (Prisma model: `KanbanTask`, N:1 FK `boardId` -> `KanbanBoard.id`, `onDelete: Cascade`)
 *
 * Extends `BaseDAO` with `kanbanBoard` as its primary delegate and exposes
 * dedicated board & task methods with full PK/FK connectors and `tx` support.
 */
class KanbanDAO extends BaseDAO {
  constructor() {
    super('kanbanBoard');
  }

  /**
   * Resolves the `kanbanBoard` Prisma delegate (transaction-aware).
   */
  boardDelegate(tx = prisma) {
    return tx.kanbanBoard;
  }

  /**
   * Resolves the `kanbanTask` Prisma delegate (transaction-aware).
   */
  taskDelegate(tx = prisma) {
    return tx.kanbanTask;
  }

  // =========================================================================
  // KANBAN BOARD OPERATIONS (`kanban_boards`, 1:1 FK `gigId` -> `Gig.id`)
  // =========================================================================

  /**
   * Creates a dedicated 1:1 Kanban board connected to a Gig (`gigId`).
   */
  createBoardForGig(gigId, { boardTitle }, { include, tx } = {}) {
    return this.boardDelegate(tx).create({
      data: {
        gig: BaseDAO.connectById(gigId),
        boardTitle,
      },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Finds a Kanban board by PK, optionally including ordered tasks and parent gig.
   */
  findBoardById(id, { includeTasks = false, includeGig = false, tx } = {}) {
    const include = {};
    if (includeTasks) {
      include.tasks = {
        orderBy: [{ columnStatus: 'asc' }, { positionOrder: 'asc' }],
      };
    }
    if (includeGig) {
      include.gig = true;
    }

    return this.boardDelegate(tx).findUnique({
      where: { id },
      ...(Object.keys(include).length > 0 ? { include } : {}),
    });
  }

  /**
   * Finds a Kanban board by its unique 1:1 FK `gigId`.
   */
  findBoardByGigId(gigId, { includeTasks = true, includeGig = false, tx } = {}) {
    const include = {};
    if (includeTasks) {
      include.tasks = {
        orderBy: [{ columnStatus: 'asc' }, { positionOrder: 'asc' }],
      };
    }
    if (includeGig) {
      include.gig = true;
    }

    return this.boardDelegate(tx).findUnique({
      where: { gigId },
      ...(Object.keys(include).length > 0 ? { include } : {}),
    });
  }

  /**
   * Checks whether a Kanban board already exists for the given `gigId`.
   */
  async boardExistsForGig(gigId, { tx } = {}) {
    const board = await this.boardDelegate(tx).findUnique({
      where: { gigId },
      select: { id: true },
    });
    return Boolean(board);
  }

  /**
   * Updates a Kanban board by PK.
   */
  updateBoardById(id, data, { include, tx } = {}) {
    return this.boardDelegate(tx).update({
      where: { id },
      data,
      ...(include ? { include } : {}),
    });
  }

  /**
   * Deletes a Kanban board by PK (cascades to its tasks).
   */
  deleteBoardById(id, { tx } = {}) {
    return this.boardDelegate(tx).delete({
      where: { id },
    });
  }

  /**
   * Deletes a Kanban board by its unique 1:1 FK `gigId`.
   */
  deleteBoardByGigId(gigId, { tx } = {}) {
    return this.boardDelegate(tx).delete({
      where: { gigId },
    });
  }

  // =========================================================================
  // KANBAN TASK OPERATIONS (`kanban_tasks`, N:1 FK `boardId` -> `KanbanBoard.id`)
  // =========================================================================

  /**
   * Creates a task connected to a Kanban board (`boardId`).
   */
  createTaskForBoard(
    boardId,
    { title, description, columnStatus, priority, positionOrder, dueDate },
    { include, tx } = {}
  ) {
    return this.taskDelegate(tx).create({
      data: {
        board: BaseDAO.connectById(boardId),
        title,
        ...(description !== undefined ? { description } : {}),
        ...(columnStatus !== undefined ? { columnStatus } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(positionOrder !== undefined ? { positionOrder } : {}),
        ...(dueDate !== undefined ? { dueDate } : {}),
      },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Finds a Kanban task by PK, optionally including its parent `board`.
   */
  findTaskById(id, { includeBoard = false, tx } = {}) {
    return this.taskDelegate(tx).findUnique({
      where: { id },
      ...(includeBoard ? { include: { board: true } } : {}),
    });
  }

  /**
   * Finds all tasks belonging to a Kanban board (FK `boardId`),
   * ordered by column and position.
   */
  findTasksByBoardId(
    boardId,
    { orderBy = [{ columnStatus: 'asc' }, { positionOrder: 'asc' }], tx } = {}
  ) {
    return this.taskDelegate(tx).findMany({
      where: { boardId },
      orderBy,
    });
  }

  /**
   * Finds all tasks in a specific column of a Kanban board (uses `[boardId, columnStatus, positionOrder]` index).
   */
  findTasksByBoardAndColumn(boardId, columnStatus, { tx } = {}) {
    return this.taskDelegate(tx).findMany({
      where: { boardId, columnStatus },
      orderBy: { positionOrder: 'asc' },
    });
  }

  /**
   * Computes the next `positionOrder` integer at the bottom of a board column.
   */
  async getNextPositionOrder(boardId, columnStatus, { tx } = {}) {
    const agg = await this.taskDelegate(tx).aggregate({
      where: { boardId, columnStatus },
      _max: { positionOrder: true },
    });
    return agg._max.positionOrder === null ? 0 : agg._max.positionOrder + 1;
  }

  /**
   * Updates a Kanban task by PK.
   */
  updateTaskById(id, data, { include, tx } = {}) {
    return this.taskDelegate(tx).update({
      where: { id },
      data,
      ...(include ? { include } : {}),
    });
  }

  /**
   * Moves a task to a target column and position order within its board.
   */
  moveTask(id, { columnStatus, positionOrder }, { include, tx } = {}) {
    return this.taskDelegate(tx).update({
      where: { id },
      data: {
        ...(columnStatus !== undefined ? { columnStatus } : {}),
        ...(positionOrder !== undefined ? { positionOrder } : {}),
      },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Explicit FK connector: moves a task to a different Kanban board (`boardId`).
   */
  moveTaskToBoard(taskId, targetBoardId, { columnStatus, positionOrder, include, tx } = {}) {
    return this.taskDelegate(tx).update({
      where: { id: taskId },
      data: {
        board: BaseDAO.connectById(targetBoardId),
        ...(columnStatus !== undefined ? { columnStatus } : {}),
        ...(positionOrder !== undefined ? { positionOrder } : {}),
      },
      ...(include ? { include } : {}),
    });
  }

  /**
   * Reorders all tasks in a column according to `orderedTaskIds` (0-indexed).
   * Runs inside the provided `tx`, or opens an interactive transaction automatically.
   */
  reorderColumnTasks(boardId, columnStatus, orderedTaskIds, { tx } = {}) {
    const execute = async (client) => {
      const updates = orderedTaskIds.map((taskId, index) =>
        client.kanbanTask.updateMany({
          where: { id: taskId, boardId },
          data: { columnStatus, positionOrder: index },
        })
      );
      return Promise.all(updates);
    };

    if (tx) {
      return execute(tx);
    }
    return prisma.$transaction(execute);
  }

  /**
   * Deletes a Kanban task by PK.
   */
  deleteTaskById(id, { tx } = {}) {
    return this.taskDelegate(tx).delete({
      where: { id },
    });
  }

  /**
   * Deletes all tasks belonging to a specific Kanban board.
   */
  deleteTasksByBoardId(boardId, { tx } = {}) {
    return this.taskDelegate(tx).deleteMany({
      where: { boardId },
    });
  }
}

module.exports = KanbanDAO;
