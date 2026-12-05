-- Intake & Dispatch — step 1: PostgreSQL schema
-- Requires pgcrypto (or PostgreSQL 13+) for gen_random_uuid()

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent uuid NOT NULL REFERENCES agents (id),
  source_channel text NOT NULL CHECK (source_channel IN ('form', 'email')),
  source_message_id text NOT NULL,
  customer_name text NULL,
  customer_phone text NULL,
  customer_email text NULL,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'working', 'waiting_approval', 'approved', 'rejected', 'failed')),
  input_raw text NULL,
  output_json jsonb NULL,
  route_json jsonb NULL,
  crm_ref text NULL,
  evidence text NULL,
  prompt_version text NULL,
  model_name text NULL,
  tokens_in integer NULL,
  tokens_out integer NULL,
  cost numeric(12, 6) NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_channel, source_message_id)
);

CREATE TABLE approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks (id),
  decided_by text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  decided_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks (id),
  event text NOT NULL,
  detail jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE llm_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks (id),
  model_name text NOT NULL,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  cost numeric(12, 6) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tasks_status ON tasks (status);
CREATE INDEX idx_tasks_agent ON tasks (agent);
CREATE INDEX idx_approvals_task_id ON approvals (task_id);
CREATE INDEX idx_logs_task_id ON logs (task_id);
CREATE INDEX idx_llm_usage_task_id ON llm_usage (task_id);
CREATE INDEX idx_llm_usage_created_at ON llm_usage (created_at);
