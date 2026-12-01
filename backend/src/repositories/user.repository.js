'use strict';

const { prisma } = require('./prisma.client');

/** Creates a user record with an email and password hash. */
function createUser(data, db = prisma) {
  return db.user.create({ data });
}

/** Finds a user by normalized email address. */
function findByEmail(email, db = prisma) {
  return db.user.findUnique({ where: { email } });
}

module.exports = { prisma, createUser, findByEmail };
