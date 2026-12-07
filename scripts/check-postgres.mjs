import { config } from 'dotenv';
import pg from 'pg';

config({ quiet: true });

const connectionString = process.env.DATABASE_URL?.trim();
const postgresConfig = {
  host: process.env.POSTGRES_HOST?.trim(),
  port: Number(process.env.POSTGRES_PORT || 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DATABASE?.trim(),
};

if (connectionString && !/^postgres(?:ql)?:\/\//i.test(connectionString)) {
  console.error('DATABASE_URL 必须使用 postgresql:// 或 postgres:// 格式。');
  process.exitCode = 1;
} else if (!connectionString && (!postgresConfig.host || !postgresConfig.user || !postgresConfig.password || !postgresConfig.database)) {
  console.error('请配置 POSTGRES_HOST、POSTGRES_PORT、POSTGRES_USER、POSTGRES_PASSWORD 和 POSTGRES_DATABASE。');
  process.exitCode = 1;
} else if (!connectionString && (!Number.isInteger(postgresConfig.port) || postgresConfig.port < 1 || postgresConfig.port > 65535)) {
  console.error('POSTGRES_PORT 必须是 1 到 65535 之间的整数。');
  process.exitCode = 1;
} else {
  try {
    const client = new pg.Client({
      ...(connectionString ? { connectionString } : postgresConfig),
      connectionTimeoutMillis: 5000,
      query_timeout: 5000,
    });
    try {
      await client.connect();
      await client.query('SELECT 1');
    } finally {
      await client.end();
    }
    console.log('PostgreSQL 连接成功。');
  } catch {
    console.error('PostgreSQL 连接检查失败，请核对网络、凭据和 TLS 参数。');
    process.exitCode = 1;
  }
}
