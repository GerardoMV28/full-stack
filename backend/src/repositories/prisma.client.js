'use strict';

const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');

/**
 * Creates an in-memory Prisma-compatible client for isolated test runs when a
 * live PostgreSQL instance is not attached (USE_IN_MEMORY_DB=true).
 */
function createInMemoryPrisma() {
  const users = new Map();
  const tasks = new Map();
  const refreshTokens = new Map();

  const nextId = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;

  const client = {
    user: {
      async create({ data }) {
        for (const existing of users.values()) {
          if (existing.email === data.email) {
            const err = new Error('Unique constraint failed on email');
            err.code = 'P2002';
            throw err;
          }
        }
        const now = new Date();
        const record = {
          id: nextId('usr'),
          email: data.email,
          passwordHash: data.passwordHash,
          createdAt: now,
          updatedAt: now,
        };
        users.set(record.id, record);
        return { ...record };
      },

      async findUnique({ where }) {
        if (where.id) {
          const found = users.get(where.id);
          return found ? { ...found } : null;
        }
        if (where.email) {
          for (const u of users.values()) {
            if (u.email === where.email) return { ...u };
          }
        }
        return null;
      },
    },

    task: {
      async findMany({ where = {}, orderBy, skip = 0, take } = {}) {
        let items = Array.from(tasks.values()).filter((t) => {
          if (where.ownerId !== undefined && t.ownerId !== where.ownerId) {
            return false;
          }
          return true;
        });

        if (orderBy?.createdAt === 'desc') {
          items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        } else if (orderBy?.createdAt === 'asc') {
          items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        }

        items = items.slice(skip, take !== undefined ? skip + take : undefined);
        return items.map((t) => ({ ...t }));
      },

      async findFirst({ where = {} } = {}) {
        for (const t of tasks.values()) {
          if (where.id !== undefined && t.id !== where.id) continue;
          if (where.ownerId !== undefined && t.ownerId !== where.ownerId) continue;
          return { ...t };
        }
        return null;
      },

      async create({ data }) {
        const now = new Date();
        const record = {
          id: nextId('tsk'),
          ownerId: data.ownerId,
          title: data.title,
          description: data.description ?? null,
          completed: data.completed ?? false,
          createdAt: now,
          updatedAt: now,
        };
        tasks.set(record.id, record);
        return { ...record };
      },

      async updateMany({ where = {}, data }) {
        let count = 0;
        for (const t of tasks.values()) {
          if (where.id !== undefined && t.id !== where.id) continue;
          if (where.ownerId !== undefined && t.ownerId !== where.ownerId) continue;
          if (data.title !== undefined) t.title = data.title;
          if (data.description !== undefined) t.description = data.description;
          if (data.completed !== undefined) t.completed = data.completed;
          t.updatedAt = new Date();
          count += 1;
        }
        return { count };
      },

      async deleteMany({ where = {} } = {}) {
        let count = 0;
        for (const [id, t] of tasks.entries()) {
          if (where.id !== undefined && t.id !== where.id) continue;
          if (where.ownerId !== undefined && t.ownerId !== where.ownerId) continue;
          tasks.delete(id);
          count += 1;
        }
        return { count };
      },
    },

    refreshToken: {
      async create({ data }) {
        const record = {
          id: nextId('rtk'),
          userId: data.userId,
          tokenHash: data.tokenHash,
          familyId: data.familyId,
          expiresAt: data.expiresAt,
          revokedAt: data.revokedAt ?? null,
          replacedById: data.replacedById ?? null,
          createdAt: new Date(),
        };
        refreshTokens.set(record.id, record);
        return { ...record };
      },

      async findUnique({ where }) {
        for (const r of refreshTokens.values()) {
          if (where.tokenHash !== undefined && r.tokenHash === where.tokenHash) {
            return { ...r };
          }
          if (where.id !== undefined && r.id === where.id) {
            return { ...r };
          }
        }
        return null;
      },

      async updateMany({ where = {}, data }) {
        let count = 0;
        for (const r of refreshTokens.values()) {
          if (where.id !== undefined && r.id !== where.id) continue;
          if (where.familyId !== undefined && r.familyId !== where.familyId) continue;
          if (where.userId !== undefined && r.userId !== where.userId) continue;
          if (where.revokedAt === null && r.revokedAt !== null) continue;
          if (data.revokedAt !== undefined) r.revokedAt = data.revokedAt;
          if (data.replacedById !== undefined) r.replacedById = data.replacedById;
          count += 1;
        }
        return { count };
      },
    },

    async $transaction(fn) {
      return fn(client);
    },

    async $disconnect() {},

    __reset() {
      users.clear();
      tasks.clear();
      refreshTokens.clear();
    },
  };

  return client;
}

const prisma =
  process.env.USE_IN_MEMORY_DB === 'true'
    ? createInMemoryPrisma()
    : new PrismaClient();

module.exports = { prisma, createInMemoryPrisma };
