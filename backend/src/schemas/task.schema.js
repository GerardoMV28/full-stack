'use strict';

const { z } = require('zod');

/** Validates a new task payload. */
const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
});

/** Validates a partial task update. */
const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    completed: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required.',
  });

/** Validates pagination query parameters. */
const listTasksSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Validates route taskId parameter format to avoid malformed IDs reaching DB. */
const taskIdParamSchema = z.object({
  taskId: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid task ID format.'),
});

module.exports = {
  createTaskSchema,
  updateTaskSchema,
  listTasksSchema,
  taskIdParamSchema,
};
