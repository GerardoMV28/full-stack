-- Run this once as the local PostgreSQL superuser (postgres) to set up
-- the local development role and database without Docker.
-- Example:
--   & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -p 5432 -f prisma\setup_local_postgres.sql

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN PASSWORD 'local_dev_only_change_me' CREATEDB;
  ELSE
    ALTER ROLE app_user WITH LOGIN PASSWORD 'local_dev_only_change_me' CREATEDB;
  END IF;
END
$$;

SELECT 'CREATE DATABASE task_manager OWNER app_user'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'task_manager')\gexec

GRANT ALL PRIVILEGES ON DATABASE task_manager TO app_user;
