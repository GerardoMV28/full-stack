'use strict';

const { TaskService } = require('../services/task.service');

const service = new TaskService();

/** Lists the current user's paginated tasks. */
async function list(req, res) {
  res.json(await service.list(req.user.id, req.query));
}

/** Gets one owned task by ID. */
async function getById(req, res) {
  const item = await service.getById(req.user.id, req.params.taskId);
  res.json({ item });
}

/** Creates a task owned by the authenticated user. */
async function create(req, res) {
  const task = await service.create(req.user.id, req.body);
  res.status(201).json({ item: task });
}

/** Updates one task owned by the authenticated user. */
async function update(req, res) {
  const item = await service.update(req.user.id, req.params.taskId, req.body);
  res.json({ item });
}

/** Deletes one task owned by the authenticated user. */
async function remove(req, res) {
  await service.delete(req.user.id, req.params.taskId);
  res.status(204).end();
}

module.exports = { list, getById, create, update, remove };
