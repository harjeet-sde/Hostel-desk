import "server-only";
import mysql, { type Pool } from "mysql2/promise";

declare global {
  var hostelDeskPool: Pool | undefined;
  var hostelDeskSchemaReady: Promise<void> | undefined;
}

let localPool: Pool | undefined;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function getPool(): Pool {
  if (globalThis.hostelDeskPool) return globalThis.hostelDeskPool;
  if (localPool) return localPool;

  localPool = mysql.createPool({
    host: required("DB_HOST"),
    port: Number(process.env.DB_PORT || 3306),
    database: required("DB_NAME"),
    user: required("DB_USER"),
    password: required("DB_PASSWORD"),
    waitForConnections: true,
    connectionLimit: 8,
    queueLimit: 0,
    timezone: "Z",
    ssl: process.env.DB_SSL === "true" ? {} : undefined,
  });

  if (process.env.NODE_ENV !== "production") globalThis.hostelDeskPool = localPool;
  return localPool;
}

// Route modules are imported during `next build`, when runtime-only database
// secrets may not be available. Defer pool creation until a handler uses it.
export const db = new Proxy({} as Pool, {
  get(_target, property) {
    const pool = getPool();
    const value = Reflect.get(pool, property, pool) as unknown;
    return typeof value === "function" ? value.bind(pool) : value;
  },
});

const ddl = [
  `CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student','admin') NOT NULL DEFAULT 'student',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sessions_user (user_id),
    INDEX idx_sessions_expiry (expires_at),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS complaints (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    complaint_id VARCHAR(16) NOT NULL UNIQUE,
    user_id BIGINT UNSIGNED NOT NULL,
    room VARCHAR(20) NOT NULL,
    category ENUM('Plumbing','Electrical','Cleaning','Furniture','Internet','Other') NOT NULL,
    title VARCHAR(90) NOT NULL,
    description VARCHAR(1200) NOT NULL,
    priority ENUM('Low','Medium','High') NOT NULL DEFAULT 'Medium',
    status ENUM('Pending','In Progress','Resolved','Rejected') NOT NULL DEFAULT 'Pending',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_complaints_user (user_id),
    INDEX idx_complaints_status (status),
    INDEX idx_complaints_created (created_at),
    CONSTRAINT fk_complaints_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function ensureSchema() {
  if (!globalThis.hostelDeskSchemaReady) {
    globalThis.hostelDeskSchemaReady = (async () => {
      const connection = await db.getConnection();
      try {
        for (const statement of ddl) await connection.query(statement);
      } finally {
        connection.release();
      }
    })().catch((error) => {
      globalThis.hostelDeskSchemaReady = undefined;
      throw error;
    });
  }
  return globalThis.hostelDeskSchemaReady;
}
