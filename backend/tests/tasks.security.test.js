'use strict';

const request = require('supertest');
const { app } = require('../src/app');
const { prisma } = require('../src/repositories/task.repository');

describe('tasks CRUD, validation, pagination, and ownership (Section 20)', () => {
  const password = 'a-long-local-test-password';

  beforeEach(() => {
    if (typeof prisma.__reset === 'function') prisma.__reset();
  });

  async function registerUser(email) {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password });
    expect(res.status).toBe(201);
    return res.body.accessToken;
  }

  test('rejects unauthenticated requests to protected task routes', async () => {
    const res = await request(app).get('/api/v1/tasks');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  test('validates task payload and pagination bounds with safe error responses', async () => {
    const token = await registerUser('val@example.test');

    const blank = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '   ' });
    expect(blank.status).toBe(400);
    expect(blank.body.error.code).toBe('VALIDATION_ERROR');

    const badPagination = await request(app)
      .get('/api/v1/tasks?page=1&limit=500')
      .set('Authorization', `Bearer ${token}`);
    expect(badPagination.status).toBe(400);

    const badId = await request(app)
      .patch('/api/v1/tasks/bad!id')
      .set('Authorization', `Bearer ${token}`)
      .send({ completed: true });
    expect(badId.status).toBe(400);
  });

  test('User A can CRUD own tasks while User B cannot read, update, or delete User A tasks', async () => {
    const tokenA = await registerUser('usera@example.test');
    const tokenB = await registerUser('userb@example.test');

    // User A creates a task (attempting to pass a forged ownerId is ignored by Zod strip + repo)
    const created = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Review API security',
        description: 'Check ownership and validation',
        ownerId: 'forged-user-id',
      });

    expect(created.status).toBe(201);
    const taskId = created.body.item.id;
    expect(created.body.item.ownerId).not.toBe('forged-user-id');

    // User A sees the task in paginated list
    const listA = await request(app)
      .get('/api/v1/tasks?page=1&limit=20')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.items.length).toBe(1);

    // User B sees empty list and cannot read, update, or delete User A's task
    const listB = await request(app)
      .get('/api/v1/tasks?page=1&limit=20')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(listB.status).toBe(200);
    expect(listB.body.items).toEqual([]);

    const readB = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(readB.status).toBe(404);

    const updateB = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ completed: true });
    expect(updateB.status).toBe(404);

    const deleteB = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(deleteB.status).toBe(404);

    // User A updates and deletes own task successfully
    const updateA = await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ completed: true, title: 'Reviewed API security' });
    expect(updateA.status).toBe(200);
    expect(updateA.body.item.completed).toBe(true);
    expect(updateA.body.item.title).toBe('Reviewed API security');

    const deleteA = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(deleteA.status).toBe(204);
  });
});
