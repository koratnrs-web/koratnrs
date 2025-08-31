// Database connection and utilities for Stock Scribe Analyzer
import { Pool } from 'pg';

// Database configuration
const dbConfig = {
  host: process.env.DB_HOST || '192.168.1.179',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'stocknrs',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'Login123',
  max: parseInt(process.env.MAX_CONNECTIONS || '20'),
  idleTimeoutMillis: parseInt(process.env.IDLE_TIMEOUT || '30000'),
  connectionTimeoutMillis: parseInt(process.env.CONNECTION_TIMEOUT || '2000'),
};

// Create connection pool
const pool = new Pool(dbConfig);

// Test database connection
pool.on('connect', () => {
  console.log('✅ เชื่อมต่อฐานข้อมูล PostgreSQL สำเร็จ');
});

pool.on('error', (err) => {
  console.error('❌ เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล:', err);
});

// Database utility functions
export const db = {
  // Execute query
  query: (text, params) => pool.query(text, params),
  
  // Get client for transactions
  getClient: () => pool.connect(),
  
  // Test connection
  testConnection: async () => {
    try {
      const result = await pool.query('SELECT NOW() as timestamp');
      return { success: true, timestamp: result.rows[0].timestamp };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },
  
  // Close pool
  close: () => pool.end(),
  
  // Get pool stats
  getStats: () => ({
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount
  })
};

// Export pool for direct access if needed
export { pool };

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🔄 Closing database connections...');
  await pool.end();
  process.exit(0);
});
