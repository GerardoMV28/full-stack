'use strict';

process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = process.env.USE_IN_MEMORY_DB || 'true';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://app_user:local_dev_only_change_me@localhost:5432/task_manager';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET ||
  'test_only_access_secret_0123456789abcdef0123456789abcdef';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  'test_only_refresh_secret_fedcba9876543210fedcba9876543210';
process.env.CORS_ORIGINS = 'http://localhost:3000';
