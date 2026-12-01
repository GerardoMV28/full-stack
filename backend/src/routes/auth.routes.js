'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAuth } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  registerSchema,
  loginSchema,
  refreshSchema,
} = require('../schemas/auth.schema');
const authController = require('../controllers/auth.controller');

const router = express.Router();
const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const isTest = process.env.NODE_ENV === 'test';
const limiter = (max) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: isTest ? max * 20 : max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Try again later.',
      },
    },
  });

router.post(
  '/register',
  limiter(10),
  validate(registerSchema, 'body'),
  asyncRoute(authController.register),
);

router.post(
  '/login',
  limiter(10),
  validate(loginSchema, 'body'),
  asyncRoute(authController.login),
);

router.post(
  '/refresh',
  limiter(30),
  validate(refreshSchema, 'body'),
  asyncRoute(authController.refresh),
);

router.post(
  '/logout',
  limiter(30),
  validate(refreshSchema, 'body'),
  asyncRoute(authController.logout),
);

router.post('/logout-all', requireAuth, asyncRoute(authController.logoutAll));

module.exports = router;
