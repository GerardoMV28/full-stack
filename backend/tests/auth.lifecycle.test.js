'use strict';

const request = require('supertest');
const { app } = require('../src/app');
const { prisma } = require('../src/repositories/task.repository');

describe('refresh-token lifecycle (Section 19a & Section 20)', () => {
  const password = 'a-long-local-test-password';
  let seq = 0;

  beforeEach(() => {
    if (typeof prisma.__reset === 'function') prisma.__reset();
  });

  async function register(emailOverride) {
    seq += 1;
    const email = emailOverride || `refresh-${seq}@example.test`;
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password });
    expect(response.status).toBe(201);
    return { ...response.body, email };
  }

  test('rotation returns a different refresh token', async () => {
    const initial = await register();
    const response = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initial.refreshToken });

    expect(response.status).toBe(200);
    expect(response.body.refreshToken).not.toBe(initial.refreshToken);
    expect(typeof response.body.accessToken).toBe('string');
  });

  test('reuse of an old token revokes the newer token family token', async () => {
    const initial = await register();
    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initial.refreshToken });
    expect(rotated.status).toBe(200);

    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initial.refreshToken });
    expect(reuse.status).toBe(401);

    const newer = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken });
    expect(newer.status).toBe(401);
  });

  test('logout makes the refresh token unusable', async () => {
    const tokens = await register();
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: tokens.refreshToken });
    expect(logout.status).toBe(204);

    const refresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: tokens.refreshToken });
    expect(refresh.status).toBe(401);
  });

  test('logout-all revokes refresh tokens across multiple sessions', async () => {
    const account = await register('multi-session@example.test');

    const sessionOne = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: account.email, password });
    const sessionTwo = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: account.email, password });

    expect(sessionOne.status).toBe(200);
    expect(sessionTwo.status).toBe(200);

    const logoutAll = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${sessionOne.body.accessToken}`);
    expect(logoutAll.status).toBe(204);

    const refreshOne = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: sessionOne.body.refreshToken });
    const refreshTwo = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: sessionTwo.body.refreshToken });

    expect(refreshOne.status).toBe(401);
    expect(refreshTwo.status).toBe(401);
  });

  test('rejects duplicate registration (409) and invalid credentials (401 generic message)', async () => {
    await register('dup@example.test');

    const dup = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'dup@example.test', password });
    expect(dup.status).toBe(409);

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'dup@example.test', password: 'wrong-password-123' });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.message).toBe('Invalid email or password.');

    const missingUser = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'unknown@example.test', password: 'wrong-password-123' });
    expect(missingUser.status).toBe(401);
    expect(missingUser.body.error.message).toBe('Invalid email or password.');
  });
});
