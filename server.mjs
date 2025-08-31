import express from 'express';
import cors from 'cors';
import { Pool } from 'pg';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import { handleEmailRequest, checkEmailServiceHealth } from './server/email-api.mjs';
import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

const app = express();

// ---- CORS configuration ----
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://192.168.1.103:3000').split(',');

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // Already handled by nginx
  crossOriginEmbedderPolicy: false // For compatibility
}));

// Rate limiting middleware
import rateLimit from 'express-rate-limit';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 requests per windowMs
  message: 'Too many login attempts, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiting
app.use('/api/login', loginLimiter);
app.use('/api/', apiLimiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files from dist directory
app.use(express.static("dist"));

// Database configuration
const dbConfig = {
  host: process.env.DB_HOST || '/cloudsql/stock-scribe-analyzer:us-central1:stock-scribe-db',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'stocknrs',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  max: parseInt(process.env.MAX_CONNECTIONS || '20'),
  idleTimeoutMillis: parseInt(process.env.IDLE_TIMEOUT || '30000'),
  connectionTimeoutMillis: parseInt(process.env.REQUEST_TIMEOUT || '2000'),
};

const pool = new Pool(dbConfig);

// Test database connection
pool.on('connect', () => {
  console.log('✅ เชื่อมต่อฐานข้อมูล PostgreSQL สำเร็จ');
});

// Authentication middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }
  
  jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret-change-in-production', (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
};

// Input validation middleware
const validateProduct = [
  body('name').trim().isLength({ min: 1, max: 255 }).escape(),
  body('sku').trim().isLength({ min: 1, max: 100 }).escape(),
  body('unit_price').isFloat({ min: 0 }),
  body('current_stock').isInt({ min: 0 }),
];

const validateCategory = [
  body('name').trim().isLength({ min: 1, max: 255 }).escape(),
  body('description').optional().trim().isLength({ max: 1000 }).escape(),
];

const validateSupplier = [
  body('name').trim().isLength({ min: 1, max: 255 }).escape(),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional().trim().isLength({ max: 20 }).escape(),
  body('address').optional().trim().isLength({ max: 500 }).escape(),
];

pool.on('error', (err) => {
  console.error('❌ เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล:', err);
});

// Routes

// Get all products
app.get('/api/products', authenticateToken, async (req, res) => {
  try {
    const query = `
      SELECT p.*, c.name as category_name, s.name as supplier_name 
      FROM products p 
      LEFT JOIN categories c ON p.category_id = c.id 
      LEFT JOIN suppliers s ON p.supplier_id = s.id 
      ORDER BY p.created_at DESC
    `;
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลสินค้าได้' });
  }
});

// Get all categories
app.get('/api/categories', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM categories ORDER BY name');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลหมวดหมู่ได้' });
  }
});

// Get all suppliers
app.get('/api/suppliers', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM suppliers ORDER BY name');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching suppliers:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลผู้จัดหาได้' });
  }
});

// Get all movements
app.get('/api/movements', authenticateToken, async (req, res) => {
  try {
    const query = `
      SELECT m.*, p.name as product_name, p.sku
      FROM movements m
      LEFT JOIN products p ON m.product_id = p.id
      ORDER BY m.created_at DESC
    `;
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching movements:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลการเคลื่อนไหวได้' });
  }
});

// Create product
app.post('/api/products', authenticateToken, validateProduct, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  
  try {
    const { name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode } = req.body;
    
    const query = `
      INSERT INTO products (name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `;
    const values = [name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode];
    
    const result = await pool.query(query, values);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'ไม่สามารถสร้างสินค้าได้' });
  }
});

// Create category
app.post('/api/categories', authenticateToken, validateCategory, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  
  try {
    const { name, description } = req.body;
    const query = 'INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING *';
    const result = await pool.query(query, [name, description]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating category:', error);
    res.status(500).json({ error: 'ไม่สามารถสร้างหมวดหมู่ได้' });
  }
});

// Create supplier
app.post('/api/suppliers', authenticateToken, validateSupplier, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  
  try {
    const { name, email, phone, address } = req.body;
    const query = 'INSERT INTO suppliers (name, email, phone, address) VALUES ($1, $2, $3, $4) RETURNING *';
    const result = await pool.query(query, [name, email, phone, address]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating supplier:', error);
    res.status(500).json({ error: 'ไม่สามารถสร้างผู้จัดหาได้' });
  }
});

// Create movement
app.post('/api/movements', authenticateToken, async (req, res) => {
  const client = await pool.connect();
  try {
    const { product_id, type, quantity, reason, reference, notes } = req.body;
    
    await client.query('BEGIN');
    
    // Add movement record
    const movementQuery = `
      INSERT INTO movements (product_id, type, quantity, reason, reference, notes)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    const movementValues = [product_id, type, quantity, reason, reference, notes];
    const movementResult = await client.query(movementQuery, movementValues);
    
    // Update product stock
    const stockChange = type === 'in' ? quantity : -quantity;
    const updateStockQuery = `
      UPDATE products 
      SET current_stock = current_stock + $1, updated_at = NOW()
      WHERE id = $2
    `;
    await client.query(updateStockQuery, [stockChange, product_id]);
    
    await client.query('COMMIT');
    res.status(201).json(movementResult.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating movement:', error);
    res.status(500).json({ error: 'ไม่สามารถสร้างการเคลื่อนไหวได้' });
  } finally {
    client.release();
  }
});

// Get product by ID
app.get('/api/products/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบสินค้า' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลสินค้าได้' });
  }
});

// Update product
app.put('/api/products/:id', authenticateToken, validateProduct, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  
  try {
    const { id } = req.params;
    const { name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode } = req.body;
    
    const query = `
      UPDATE products 
      SET name = $2, sku = $3, description = $4, category_id = $5, supplier_id = $6,
          unit_price = $7, current_stock = $8, min_stock = $9, max_stock = $10,
          unit = $11, location = $12, barcode = $13, updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `;
    const values = [id, name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode];
    
    const result = await pool.query(query, values);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบสินค้า' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตสินค้าได้' });
  }
});

// Delete product
app.delete('/api/products/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบสินค้า' });
    }
    res.json({ message: 'ลบสินค้าเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({ error: 'ไม่สามารถลบสินค้าได้' });
  }
});

// Update category
app.put('/api/categories/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    const query = 'UPDATE categories SET name = $2, description = $3, updated_at = NOW() WHERE id = $1 RETURNING *';
    const result = await pool.query(query, [id, name, description]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบหมวดหมู่' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตหมวดหมู่ได้' });
  }
});

// Delete category
app.delete('/api/categories/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM categories WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบหมวดหมู่' });
    }
    res.json({ message: 'ลบหมวดหมู่เรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({ error: 'ไม่สามารถลบหมวดหมู่ได้' });
  }
});

// Update supplier
app.put('/api/suppliers/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, address } = req.body;
    const query = 'UPDATE suppliers SET name = $2, email = $3, phone = $4, address = $5, updated_at = NOW() WHERE id = $1 RETURNING *';
    const result = await pool.query(query, [id, name, email, phone, address]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบผู้จัดหา' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating supplier:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตผู้จัดหาได้' });
  }
});

// Delete supplier
app.delete('/api/suppliers/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM suppliers WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบผู้จัดหา' });
    }
    res.json({ message: 'ลบผู้จัดหาเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting supplier:', error);
    res.status(500).json({ error: 'ไม่สามารถลบผู้จัดหาได้' });
  }
});

// Account codes
app.get('/api/account-codes', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM account_codes ORDER BY code');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching account codes:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลรหัสบัญชีได้' });
  }
});

app.post('/api/account-codes', async (req, res) => {
  try {
    const { code, name, description } = req.body;
    
    // Check if code already exists
    const existingCode = await pool.query('SELECT id FROM account_codes WHERE code = $1', [code]);
    if (existingCode.rows.length > 0) {
      return res.status(400).json({ error: 'รหัสบัญชีนี้มีอยู่แล้ว' });
    }
    
    const query = `
      INSERT INTO account_codes (code, name, description)
      VALUES ($1, $2, $3)
      RETURNING *
    `;
    const result = await pool.query(query, [code, name, description]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating account code:', error);
    if (error.code === '23505') { // Unique constraint violation
      res.status(400).json({ error: 'รหัสบัญชีนี้มีอยู่แล้ว' });
    } else {
      res.status(500).json({ error: 'ไม่สามารถสร้างรหัสบัญชีได้' });
    }
  }
});

app.put('/api/account-codes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { code, name, description } = req.body;
    
    // Check if the new code already exists (but not for this record)
    const existingCode = await pool.query('SELECT id FROM account_codes WHERE code = $1 AND id != $2', [code, id]);
    if (existingCode.rows.length > 0) {
      return res.status(400).json({ error: 'รหัสบัญชีนี้มีอยู่แล้ว' });
    }
    
    const query = `
      UPDATE account_codes 
      SET code = $2, name = $3, description = $4, updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `;
    const result = await pool.query(query, [id, code, name, description]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบรหัสบัญชี' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating account code:', error);
    if (error.code === '23505') { // Unique constraint violation
      res.status(400).json({ error: 'รหัสบัญชีนี้มีอยู่แล้ว' });
    } else {
      res.status(500).json({ error: 'ไม่สามารถแก้ไขรหัสบัญชีได้' });
    }
  }
});

app.delete('/api/account-codes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Check if this account code is being used by any budget requests
    const usageCheck = await pool.query('SELECT COUNT(*) as count FROM budget_requests WHERE account_code = (SELECT code FROM account_codes WHERE id = $1)', [id]);
    const usageCount = parseInt(usageCheck.rows[0].count);
    
    if (usageCount > 0) {
      return res.status(400).json({ 
        error: `ไม่สามารถลบรหัสบัญชีได้ เนื่องจากมีการใช้งานในคำขออนุมัติ ${usageCount} รายการ` 
      });
    }
    
    const result = await pool.query('DELETE FROM account_codes WHERE id = $1 RETURNING *', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบรหัสบัญชี' });
    }
    
    res.json({ message: 'ลบรหัสบัญชีเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting account code:', error);
    res.status(500).json({ error: 'ไม่สามารถลบรหัสบัญชีได้' });
  }
});

// Budget requests
app.get('/api/budget-requests', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM budget_requests ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching budget requests:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลคำขอของบประมาณได้' });
  }
});

app.get('/api/budget-requests/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM budget_requests WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบคำขอของบประมาณ' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching budget request:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลคำขอของบประมาณได้' });
  }
});

app.post('/api/budget-requests', async (req, res) => {
  try {
    console.log('📨 Received budget request:', req.body);
    const { requester, request_date, account_code, amount, note, material_list } = req.body;
    
    // Generate request number
    const date = new Date();
    const year = date.getFullYear();
    const countResult = await pool.query('SELECT COUNT(*) FROM budget_requests WHERE EXTRACT(YEAR FROM created_at) = $1', [year]);
    const count = parseInt(countResult.rows[0].count) + 1;
    const request_no = `BR-${year}-${count.toString().padStart(3, '0')}`; 
    
    console.log('📝 Generated request_no:', request_no);
    
    // Get account name from account_codes table
    let account_name = 'Unknown';
    try {
      const accountResult = await pool.query('SELECT name FROM account_codes WHERE code = $1', [account_code]);
      account_name = accountResult.rows[0]?.name || 'Unknown';
    } catch (accountError) {
      console.warn('Could not fetch account name:', accountError.message);
    }
    
    const query = `
      INSERT INTO budget_requests (request_no, requester, request_date, account_code, account_name, amount, note, material_list, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;
    
    const values = [
      request_no, 
      requester, 
      request_date, 
      account_code, 
      account_name,
      amount, 
      note || '', 
      JSON.stringify(material_list || []),
      'PENDING'
    ];
    
    console.log('💾 Inserting with values:', values);
    const result = await pool.query(query, values);
    console.log('✅ Budget request created successfully:', result.rows[0]);
    res.status(201).json(result.rows[0]);
    
  } catch (error) {
    console.error('❌ Error creating budget request:', error);
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
    res.status(500).json({ 
      error: 'ไม่สามารถสร้างคำขอของบประมาณได้',
      details: error.message 
    });
  }
});

app.put('/api/budget-requests/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const query = 'UPDATE budget_requests SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *';
    const result = await pool.query(query, [id, status]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบคำขอของบประมาณ' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating budget request:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตคำขอของบประมาณได้' });
  }
});

app.delete('/api/budget-requests/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM budget_requests WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบคำขอของบประมาณ' });
    }
    res.json({ message: 'ลบคำขอของบประมาณเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting budget request:', error);
    res.status(500).json({ error: 'ไม่สามารถลบคำขอของบประมาณได้' });
  }
});

// Approvals
app.get('/api/approvals', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM approvals ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching approvals:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลการอนุมัติได้' });
  }
});

app.post('/api/approvals', async (req, res) => {
  try {
    const { request_id, approver_name, approval_date, comments } = req.body;
    const query = `
      INSERT INTO approvals (request_id, approver_name, approval_date, comments)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    const values = [request_id, approver_name, approval_date, comments];
    const result = await pool.query(query, values);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating approval:', error);
    res.status(500).json({ error: 'ไม่สามารถสร้างการอนุมัติได้' });
  }
});

// Get statistics
app.get('/api/stats', async (req, res) => {
  try {
    const queries = await Promise.all([
      pool.query('SELECT COUNT(*) as total_products FROM products'),
      pool.query('SELECT SUM(current_stock * unit_price) as total_value FROM products'),
      pool.query('SELECT COUNT(*) as low_stock FROM products WHERE current_stock <= min_stock AND current_stock > 0'),
      pool.query('SELECT COUNT(*) as out_of_stock FROM products WHERE current_stock = 0'),
      pool.query('SELECT COUNT(*) as recent_movements FROM movements WHERE created_at >= NOW() - INTERVAL \'7 days\'')
    ]);

    const stats = {
      totalProducts: parseInt(queries[0].rows[0].total_products) || 0,
      totalValue: parseFloat(queries[1].rows[0].total_value) || 0,
      lowStockItems: parseInt(queries[2].rows[0].low_stock) || 0,
      outOfStockItems: parseInt(queries[3].rows[0].out_of_stock) || 0,
      recentMovements: parseInt(queries[4].rows[0].recent_movements) || 0,
    };
    
    res.json(stats);
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลสถิติได้' });
  }
});

// Settings
app.get('/api/settings', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM settings ORDER BY key');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลการตั้งค่าได้' });
  }
});

app.put('/api/settings/:key', async (req, res) => {
  try {
    const { key } = req.params;
    const { value, category, updated_at } = req.body;
    
    const query = `
      INSERT INTO settings (key, value, category, updated_at) 
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (key) 
      DO UPDATE SET 
        value = EXCLUDED.value,
        category = EXCLUDED.category,
        updated_at = EXCLUDED.updated_at
      RETURNING *
    `;
    
    const result = await pool.query(query, [key, value, category, updated_at]);
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating setting:', error);
    res.status(500).json({ error: 'ไม่สามารถอัปเดตการตั้งค่าได้' });
  }
});

// Requesters
app.get('/api/requesters', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM requesters WHERE is_active = true ORDER BY id');
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching requesters:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลผู้ขอได้' });
  }
});

app.post('/api/requesters', async (req, res) => {
  try {
    const { name, email, department, is_active } = req.body;
    const query = `
      INSERT INTO requesters (name, email, department, is_active)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    const result = await pool.query(query, [name, email, department, is_active]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating requester:', error);
    res.status(500).json({ error: 'ไม่สามารถสร้างผู้ขอได้' });
  }
});

app.put('/api/requesters/deactivate-all', async (req, res) => {
  try {
    await pool.query('UPDATE requesters SET is_active = false WHERE is_active = true');
    res.json({ message: 'ปิดการใช้งานผู้ขอทั้งหมดเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deactivating requesters:', error);
    res.status(500).json({ error: 'ไม่สามารถปิดการใช้งานผู้ขอได้' });
  }
});

// Bulk delete operations (ADMIN ONLY)
app.delete('/api/movements/delete-all', authenticateToken, async (req, res) => {
  // Check if user has admin privileges
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  try {
    await pool.query('DELETE FROM movements');
    res.json({ message: 'ลบข้อมูลการเคลื่อนไหวทั้งหมดเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting all movements:', error);
    res.status(500).json({ error: 'ไม่สามารถลบข้อมูลการเคลื่อนไหวได้' });
  }
});

app.delete('/api/products/delete-all', authenticateToken, async (req, res) => {
  // Check if user has admin privileges
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  try {
    await pool.query('DELETE FROM products');
    res.json({ message: 'ลบข้อมูลสินค้าทั้งหมดเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting all products:', error);
    res.status(500).json({ error: 'ไม่สามารถลบข้อมูลสินค้าได้' });
  }
});

app.delete('/api/categories/delete-all', authenticateToken, async (req, res) => {
  // Check if user has admin privileges
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  try {
    await pool.query('DELETE FROM categories');
    res.json({ message: 'ลบข้อมูลหมวดหมู่ทั้งหมดเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting all categories:', error);
    res.status(500).json({ error: 'ไม่สามารถลบข้อมูลหมวดหมู่ได้' });
  }
});

app.delete('/api/suppliers/delete-all', authenticateToken, async (req, res) => {
  // Check if user has admin privileges
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  try {
    await pool.query('DELETE FROM suppliers');
    res.json({ message: 'ลบข้อมูลผู้จัดหาทั้งหมดเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Error deleting all suppliers:', error);
    res.status(500).json({ error: 'ไม่สามารถลบข้อมูลผู้จัดหาได้' });
  }
});

// Authentication endpoints
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    // In production, validate against database
    // For now, use a simple check (CHANGE THIS IN PRODUCTION)
    if (username === 'admin' && password === process.env.ADMIN_PASSWORD) {
      const token = jwt.sign(
        { username, isAdmin: true },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );
      res.json({ token, user: { username, isAdmin: true } });
    } else {
      res.status(401).json({ error: 'Invalid credentials' });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Email API endpoints
app.post('/api/send-email', handleEmailRequest);

// ---- Email health with x-api-key (PUBLIC but keyed) ----
app.get('/api/email/health', async (req, res) => {
  const key = (req.get('x-api-key') || '').trim();
  const envKey = (process.env.EMAIL_HEALTH_KEY || '').trim();
  
  // Debug logging
  console.log('🔑 Received API Key:', key);
  console.log('🔑 Expected API Key:', envKey);
  console.log('🔑 Key match:', key === envKey);
  
  if (!envKey || key !== envKey) {
    console.log('❌ API Key authentication failed');
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    console.log('✅ API Key authenticated, checking email service health...');
    
    // เรียกฟังก์ชันตรวจสอบสุขภาพ email service
    const healthStatus = await checkEmailServiceHealth();
    
    console.log('📧 Email service health status:', healthStatus);
    
    // ส่ง response กลับ
    res.json({
      status: 'healthy',
      service: 'email',
      timestamp: new Date().toISOString(),
      details: 'Email service health check completed successfully',
      ...healthStatus
    });
    
  } catch (error) {
    console.error('❌ Email health check error:', error);
    res.status(500).json({ 
      error: 'Email health check failed',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Stock Notification endpoints
app.get('/api/stock/low-stock-check', authenticateToken, async (req, res) => {
  try {
    const { checkAndNotifyLowStock } = await import('./server/stock-notification.mjs');
    const result = await checkAndNotifyLowStock();
    res.json(result);
  } catch (error) {
    console.error('Error checking low stock:', error);
    res.status(500).json({ error: 'ไม่สามารถตรวจสอบ stock ต่ำได้' });
  }
});

app.post('/api/stock/notification-test', authenticateToken, async (req, res) => {
  try {
    const { manualLowStockCheck } = await import('./server/stock-notification.mjs');
    const result = await manualLowStockCheck();
    res.json(result);
  } catch (error) {
    console.error('Error testing stock notification:', error);
    res.status(500).json({ error: 'ไม่สามารถทดสอบการแจ้งเตือนได้' });
  }
});

// Approvers routes
app.get('/api/approvers', async (req, res) => {
  try {
    // Create approvers table if not exists
    const createTableQuery = `
      CREATE TABLE IF NOT EXISTS approvers (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        department VARCHAR(255),
        position VARCHAR(255),
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;
    await pool.query(createTableQuery);
    
    // Check if table is empty and populate with sample data
    const countResult = await pool.query('SELECT COUNT(*) FROM approvers');
    if (parseInt(countResult.rows[0].count) === 0) {
      const sampleData = `
        INSERT INTO approvers (name, email, department, position) VALUES 
        ('อาจารย์สมชาย วิทยากร', 'somchai.w@university.ac.th', 'คณะวิศวกรรมศาสตร์', 'ผู้จัดการฝ่ายวิชาการ'),
        ('อาจารย์สุดใจ เก่งการเงิน', 'sudjai.k@university.ac.th', 'คณะการจัดการ', 'หัวหน้าฝ่ายการเงิน'),
        ('อาจารย์มานะ อนุมัติดี', 'mana.a@university.ac.th', 'สำนักงานอธิการบดี', 'รองอธิการบดีฝ่ายวิชาการ'),
        ('อาจารย์วิไล พิจารณา', 'wilai.p@university.ac.th', 'คณะศิลปศาสตร์', 'คณบดี')
      `;
      await pool.query(sampleData);
    }
    
    const result = await pool.query('SELECT * FROM approvers WHERE is_active = true ORDER BY name');
    res.json(result.rows);
    
  } catch (error) {
    console.error('Error fetching approvers:', error);
    res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลผู้อนุมัติได้' });
  }
});

app.post('/api/approvers', async (req, res) => {
  try {
    const { name, email, department, position } = req.body;
    
    const query = `
      INSERT INTO approvers (name, email, department, position)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    
    const result = await pool.query(query, [name, email, department, position]);
    res.status(201).json(result.rows[0]);
    
  } catch (error) {
    console.error('Error creating approver:', error);
    if (error.code === '23505') { // Unique constraint violation
      res.status(400).json({ error: 'อีเมลนี้มีอยู่ในระบบแล้ว' });
    } else {
      res.status(500).json({ error: 'ไม่สามารถสร้างข้อมูลผู้อนุมัติได้' });
    }
  }
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    // Test database connection
    const dbResult = await pool.query('SELECT NOW() as timestamp');
    
    res.json({
      status: 'OK',
      timestamp: new Date().toISOString(),
      database: 'Connected',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: process.version
    });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(503).json({
      status: 'ERROR',
      timestamp: new Date().toISOString(),
      database: 'Disconnected',
      error: error.message
    });
  }
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on 0.0.0.0:${PORT}`);
  
  if (process.send) { try { process.send('ready'); } catch(e) {} }
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🔌 Database: ${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🔄 Shutting down gracefully...');
  await pool.end();
  process.exit(0);
});