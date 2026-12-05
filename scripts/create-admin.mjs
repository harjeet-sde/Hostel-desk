import dotenv from "dotenv";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

dotenv.config({ path: ".env.local" });
const required = (name) => {
  if (!process.env[name]) throw new Error(`Set ${name} in .env.local first.`);
  return process.env[name];
};
const db = mysql.createPool({ host: required("DB_HOST"), port: Number(process.env.DB_PORT || 3306), database: required("DB_NAME"), user: required("DB_USER"), password: required("DB_PASSWORD"), ssl: process.env.DB_SSL === "true" ? {} : undefined, timezone: "Z" });
const rl = readline.createInterface({ input: stdin, output: stdout });
try {
  await db.query(`CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student','admin') NOT NULL DEFAULT 'student',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await db.query(`CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sessions_user (user_id),
    INDEX idx_sessions_expiry (expires_at),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  const name = (await rl.question("Admin display name: ")).trim();
  const email = (await rl.question("Admin email: ")).trim().toLowerCase();
  const password = await rl.question("Admin password (minimum 12 characters): ");
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 72) throw new Error("Use a valid name and email, and a 12–72 character password.");
  const [existing] = await db.execute("SELECT id, role FROM users WHERE email = ? LIMIT 1", [email]);
  const passwordHash = await bcrypt.hash(password, 12);
  if (existing.length) {
    const current = existing[0];
    console.log(`An account already exists with role: ${current.role}.`);
    const confirm = (await rl.question("Promote/reset this account as admin with the new password? Type YES to confirm: ")).trim();
    if (confirm !== "YES") throw new Error("No changes made. Run this command again and type YES to confirm the admin reset.");
    await db.execute("UPDATE users SET name = ?, password_hash = ?, role = 'admin' WHERE id = ?", [name, passwordHash, current.id]);
    await db.execute("DELETE FROM auth_sessions WHERE user_id = ?", [current.id]);
    console.log(`Admin account updated for ${email}; previous sessions were signed out.`);
  } else {
    await db.execute("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')", [name, email, passwordHash]);
    console.log(`Admin account created for ${email}.`);
  }
} finally {
  rl.close();
  await db.end();
}
