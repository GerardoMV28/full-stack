'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createTaskSchema,
  updateTaskSchema,
  listTasksSchema,
  taskIdParamSchema,
} = require('../schemas/task.schema');
const taskController = require('../controllers/task.controller');

const router = express.Router();

/**
 * Wraps an async route handler and forwards failures to Express error handling.
 *
 * @param {Function} handler - Async Express route handler.
 * @returns {import('express').RequestHandler} Wrapped handler.
 */
const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

router.use(requireAuth);

router.get(
  '/',
  validate(listTasksSchema, 'query'),
  asyncRoute(taskController.list),
);

router.get(
  '/:taskId',
  validate(taskIdParamSchema, 'params'),
  asyncRoute(taskController.getById),
);

router.post(
  '/',
  validate(createTaskSchema, 'body'),
  asyncRoute(taskController.create),
);

router.patch(
  '/:taskId',
  validate(taskIdParamSchema, 'params'),
  validate(updateTaskSchema, 'body'),
  asyncRoute(taskController.update),
);

router.delete(
  '/:taskId',
  validate(taskIdParamSchema, 'params'),
  asyncRoute(taskController.remove),
);

module.exports = router;
