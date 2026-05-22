-- ClaimIQ AI — PostgreSQL migration V001
-- Multimodal Insurance Claims Intelligence & Fraud Scoring

BEGIN;

-- ─── TABLES ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    hashed_password VARCHAR(255) NOT NULL,
    full_name       VARCHAR(255) NOT NULL,
    role            VARCHAR(50)  NOT NULL DEFAULT 'adjuster',
    is_active       VARCHAR(10)  NOT NULL DEFAULT 'true',
    tenant_id       UUID,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insurance_claims (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_number            VARCHAR(100) NOT NULL UNIQUE,
    policy_number           VARCHAR(100) NOT NULL,
    claim_type              VARCHAR(50)  NOT NULL,
    status                  VARCHAR(50)  NOT NULL DEFAULT 'submitted',
    claimant_name           VARCHAR(255) NOT NULL,
    claimant_email          VARCHAR(255),
    claimant_phone          VARCHAR(20),
    incident_date           TIMESTAMPTZ  NOT NULL,
    incident_description    TEXT         NOT NULL,
    incident_location       VARCHAR(500),
    claimed_amount          FLOAT        NOT NULL,
    approved_amount         FLOAT,
    settlement_amount       FLOAT,
    coverage_type           VARCHAR(100) NOT NULL,
    coverage_limit          FLOAT        NOT NULL,
    deductible              FLOAT        NOT NULL,
    fraud_score             FLOAT,
    fraud_status            VARCHAR(50),
    assigned_adjuster_id    UUID,
    assigned_at             TIMESTAMPTZ,
    tenant_id               UUID         NOT NULL,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    closed_at               TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS claim_documents (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id                    UUID         NOT NULL,
    document_type               VARCHAR(100) NOT NULL,
    file_name                   VARCHAR(255) NOT NULL,
    blob_url                    TEXT         NOT NULL,
    file_size_bytes             INTEGER      NOT NULL DEFAULT 0,
    ocr_status                  VARCHAR(50)  NOT NULL DEFAULT 'pending',
    ocr_confidence              FLOAT,
    ocr_extracted_data          TEXT,
    classification              VARCHAR(100),
    classification_confidence   FLOAT,
    tenant_id                   UUID         NOT NULL,
    created_at                  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fraud_indicators (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id        UUID         NOT NULL,
    rule_name       VARCHAR(255) NOT NULL,
    indicator_type  VARCHAR(50)  NOT NULL,
    description     TEXT         NOT NULL,
    confidence      FLOAT        NOT NULL DEFAULT 0.0,
    triggered       VARCHAR(10)  NOT NULL DEFAULT 'false',
    severity        VARCHAR(50)  NOT NULL,
    evidence        TEXT,
    tenant_id       UUID         NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS adjuster_notes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id            UUID        NOT NULL,
    adjuster_id         UUID        NOT NULL,
    note_type           VARCHAR(50) NOT NULL,
    text_content        TEXT,
    voice_file_url      TEXT,
    voice_transcript    TEXT,
    transcript_status   VARCHAR(50) NOT NULL DEFAULT 'pending',
    visibility          VARCHAR(50) NOT NULL DEFAULT 'internal',
    tenant_id           UUID        NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type      VARCHAR(100) NOT NULL,
    actor_id        UUID         NOT NULL,
    resource_type   VARCHAR(100) NOT NULL,
    resource_id     UUID         NOT NULL,
    action          VARCHAR(255) NOT NULL,
    details         TEXT         NOT NULL,
    tenant_id       UUID,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─── INDEXES ───────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_users_email              ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_tenant             ON users(tenant_id);

CREATE INDEX IF NOT EXISTS idx_claims_claim_number      ON insurance_claims(claim_number);
CREATE INDEX IF NOT EXISTS idx_claims_policy            ON insurance_claims(policy_number);
CREATE INDEX IF NOT EXISTS idx_claims_status            ON insurance_claims(status);
CREATE INDEX IF NOT EXISTS idx_claims_tenant            ON insurance_claims(tenant_id);
CREATE INDEX IF NOT EXISTS idx_claims_adjuster          ON insurance_claims(assigned_adjuster_id);
CREATE INDEX IF NOT EXISTS idx_claims_fraud_score       ON insurance_claims(fraud_score DESC);
CREATE INDEX IF NOT EXISTS idx_claims_created_at        ON insurance_claims(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_documents_claim          ON claim_documents(claim_id);
CREATE INDEX IF NOT EXISTS idx_documents_tenant         ON claim_documents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_documents_ocr_status     ON claim_documents(ocr_status);

CREATE INDEX IF NOT EXISTS idx_fraud_claim              ON fraud_indicators(claim_id);
CREATE INDEX IF NOT EXISTS idx_fraud_tenant             ON fraud_indicators(tenant_id);
CREATE INDEX IF NOT EXISTS idx_fraud_triggered          ON fraud_indicators(triggered);
CREATE INDEX IF NOT EXISTS idx_fraud_severity           ON fraud_indicators(severity);

CREATE INDEX IF NOT EXISTS idx_notes_claim              ON adjuster_notes(claim_id);
CREATE INDEX IF NOT EXISTS idx_notes_adjuster           ON adjuster_notes(adjuster_id);
CREATE INDEX IF NOT EXISTS idx_notes_tenant             ON adjuster_notes(tenant_id);

CREATE INDEX IF NOT EXISTS idx_audit_event              ON audit_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_actor              ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_resource           ON audit_logs(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_tenant             ON audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at         ON audit_logs(created_at DESC);

-- ─── UPDATE TRIGGERS ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_users_updated
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_claims_updated
    BEFORE UPDATE ON insurance_claims
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_documents_updated
    BEFORE UPDATE ON claim_documents
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_fraud_updated
    BEFORE UPDATE ON fraud_indicators
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_notes_updated
    BEFORE UPDATE ON adjuster_notes
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
