// API routes for Stock Scribe Analyzer
import { db } from './database.mjs';

// Products routes
export const productsRoutes = {
  // Get all products
  getAllProducts: async (req, res) => {
    try {
      const query = `
        SELECT p.*, c.name as category_name, s.name as supplier_name 
        FROM products p 
        LEFT JOIN categories c ON p.category_id = c.id 
        LEFT JOIN suppliers s ON p.supplier_id = s.id 
        ORDER BY p.created_at DESC
      `;
      const result = await db.query(query);
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching products:', error);
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลสินค้าได้' });
    }
  },

  // Get product by ID
  getProductById: async (req, res) => {
    try {
      const { id } = req.params;
      const query = `
        SELECT p.*, c.name as category_name, s.name as supplier_name 
        FROM products p 
        LEFT JOIN categories c ON p.category_id = c.id 
        LEFT JOIN suppliers s ON p.supplier_id = s.id 
        WHERE p.id = $1
      `;
      const result = await db.query(query, [id]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบสินค้าที่ต้องการ' });
      }
      
      res.json(result.rows[0]);
    } catch (error) {
      console.error('Error fetching product:', error);
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลสินค้าได้' });
    }
  },

  // Create product
  createProduct: async (req, res) => {
    try {
      const { name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode } = req.body;
      
      const query = `
        INSERT INTO products (name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
      `;
      
      const values = [name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode];
      const result = await db.query(query, values);
      
      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('Error creating product:', error);
      res.status(500).json({ error: 'ไม่สามารถสร้างสินค้าได้' });
    }
  },

  // Update product
  updateProduct: async (req, res) => {
    try {
      const { id } = req.params;
      const { name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode } = req.body;
      
      const query = `
        UPDATE products 
        SET name = $1, sku = $2, description = $3, category_id = $4, supplier_id = $5, 
            unit_price = $6, current_stock = $7, min_stock = $8, max_stock = $9, 
            unit = $10, location = $11, barcode = $12, updated_at = CURRENT_TIMESTAMP
        WHERE id = $13
        RETURNING *
      `;
      
      const values = [name, sku, description, category_id, supplier_id, unit_price, current_stock, min_stock, max_stock, unit, location, barcode, id];
      const result = await db.query(query, values);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบสินค้าที่ต้องการอัปเดต' });
      }
      
      res.json(result.rows[0]);
    } catch (error) {
      console.error('Error updating product:', error);
      res.status(500).json({ error: 'ไม่สามารถอัปเดตสินค้าได้' });
    }
  },

  // Delete product
  deleteProduct: async (req, res) => {
    try {
      const { id } = req.params;
      const result = await db.query('DELETE FROM products WHERE id = $1 RETURNING *', [id]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบสินค้าที่ต้องการลบ' });
      }
      
      res.json({ message: 'ลบสินค้าเรียบร้อยแล้ว', product: result.rows[0] });
    } catch (error) {
      console.error('Error deleting product:', error);
      res.status(500).json({ error: 'ไม่สามารถลบสินค้าได้' });
    }
  }
};

// Categories routes
export const categoriesRoutes = {
  // Get all categories
  getAllCategories: async (req, res) => {
    try {
      const result = await db.query('SELECT * FROM categories ORDER BY name');
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching categories:', error);
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลหมวดหมู่ได้' });
    }
  },

  // Create category
  createCategory: async (req, res) => {
    try {
      const { name, description } = req.body;
      const result = await db.query(
        'INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING *',
        [name, description]
      );
      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('Error creating category:', error);
      res.status(500).json({ error: 'ไม่สามารถสร้างหมวดหมู่ได้' });
    }
  }
};

// Suppliers routes
export const suppliersRoutes = {
  // Get all suppliers
  getAllSuppliers: async (req, res) => {
    try {
      const result = await db.query('SELECT * FROM suppliers ORDER BY name');
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching suppliers:', error);
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลผู้จัดหาได้' });
    }
  },

  // Create supplier
  createSupplier: async (req, res) => {
    try {
      const { name, contact_person, email, phone, address } = req.body;
      const result = await db.query(
        'INSERT INTO suppliers (name, contact_person, email, phone, address) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [name, contact_person, email, phone, address]
      );
      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('Error creating supplier:', error);
      res.status(500).json({ error: 'ไม่สามารถสร้างผู้จัดหาได้' });
    }
  }
};

// Movements routes
export const movementsRoutes = {
  // Get all movements
  getAllMovements: async (req, res) => {
    try {
      const query = `
        SELECT m.*, p.name as product_name, p.sku
        FROM movements m
        LEFT JOIN products p ON m.product_id = p.id
        ORDER BY m.created_at DESC
      `;
      const result = await db.query(query);
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching movements:', error);
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลการเคลื่อนไหวได้' });
    }
  },

  // Create movement
  createMovement: async (req, res) => {
    try {
      const { product_id, movement_type, quantity, unit_price, reference_no, note } = req.body;
      
      // Start transaction
      const client = await db.getClient();
      
      try {
        await client.query('BEGIN');
        
        // Create movement
        const movementQuery = `
          INSERT INTO movements (product_id, movement_type, quantity, unit_price, reference_no, note)
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING *
        `;
        const movementResult = await client.query(movementQuery, [product_id, movement_type, quantity, unit_price, reference_no, note]);
        
        // Update product stock
        let stockUpdateQuery;
        if (movement_type === 'IN') {
          stockUpdateQuery = 'UPDATE products SET current_stock = current_stock + $1 WHERE id = $2';
        } else if (movement_type === 'OUT') {
          stockUpdateQuery = 'UPDATE products SET current_stock = current_stock - $1 WHERE id = $2';
        }
        
        if (stockUpdateQuery) {
          await client.query(stockUpdateQuery, [quantity, product_id]);
        }
        
        await client.query('COMMIT');
        res.status(201).json(movementResult.rows[0]);
        
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      
    } catch (error) {
      console.error('Error creating movement:', error);
      res.status(500).json({ error: 'ไม่สามารถสร้างการเคลื่อนไหวได้' });
    }
  }
};

// Budget requests routes
export const budgetRequestsRoutes = {
  // Get all budget requests
  getAllBudgetRequests: async (req, res) => {
    try {
      const result = await db.query('SELECT * FROM budget_requests ORDER BY created_at DESC');
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching budget requests:', error);
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลคำขออนุมัติได้' });
    }
  },

  // Create budget request
  createBudgetRequest: async (req, res) => {
    try {
      const { requester, request_date, account_code, amount, note, material_list } = req.body;
      
      // Generate request number
      const date = new Date();
      const year = date.getFullYear();
      const countResult = await db.query('SELECT COUNT(*) FROM budget_requests WHERE EXTRACT(YEAR FROM created_at) = $1', [year]);
      const count = parseInt(countResult.rows[0].count) + 1;
      const request_no = `BR-${year}-${count.toString().padStart(3, '0')}`;
      
      const query = `
        INSERT INTO budget_requests (request_no, requester, request_date, account_code, amount, note, material_list)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `;
      
      const result = await db.query(query, [request_no, requester, request_date, account_code, amount, note, material_list]);
      res.status(201).json(result.rows[0]);
      
    } catch (error) {
      console.error('Error creating budget request:', error);
      res.status(500).json({ error: 'ไม่สามารถสร้างคำขออนุมัติได้' });
    }
  }
};

// Health check route
export const healthCheck = async (req, res) => {
  try {
    const dbResult = await db.testConnection();
    
    res.json({
      status: 'OK',
      timestamp: new Date().toISOString(),
      database: dbResult.success ? 'Connected' : 'Disconnected',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      environment: process.env.NODE_ENV || 'development'
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
};

// Approvers routes  
export const approversRoutes = {
  // Get all approvers
  getAllApprovers: async (req, res) => {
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
      await db.query(createTableQuery);
      
      // Check if table is empty and populate with sample data
      const countResult = await db.query('SELECT COUNT(*) FROM approvers');
      if (parseInt(countResult.rows[0].count) === 0) {
        const sampleData = `
          INSERT INTO approvers (name, email, department, position) VALUES 
          ('อาจารย์สมชาย วิทยากร', 'somchai.w@university.ac.th', 'คณะวิศวกรรมศาสตร์', 'ผู้จัดการฝ่ายวิชาการ'),
          ('อาจารย์สุดใจ เก่งการเงิน', 'sudjai.k@university.ac.th', 'คณะการจัดการ', 'หัวหน้าฝ่ายการเงิน'),
          ('อาจารย์มานะ อนุมัติดี', 'mana.a@university.ac.th', 'สำนักงานอธิการบดี', 'รองอธิการบดีฝ่ายวิชาการ'),
          ('อาจารย์วิไล พิจารณา', 'wilai.p@university.ac.th', 'คณะศิลปศาสตร์', 'คณบดี')
        `;
        await db.query(sampleData);
      }
      
      const result = await db.query('SELECT * FROM approvers WHERE is_active = true ORDER BY name');
      res.json(result.rows);
      
    } catch (error) {
      console.error('Error fetching approvers:', error);
      res.status(500).json({ error: 'ไม่สามารถดึงข้อมูลผู้อนุมัติได้' });
    }
  },
  
  // Create new approver
  createApprover: async (req, res) => {
    try {
      const { name, email, department, position } = req.body;
      
      const query = `
        INSERT INTO approvers (name, email, department, position)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `;
      
      const result = await db.query(query, [name, email, department, position]);
      res.status(201).json(result.rows[0]);
      
    } catch (error) {
      console.error('Error creating approver:', error);
      if (error.code === '23505') { // Unique constraint violation
        res.status(400).json({ error: 'อีเมลนี้มีอยู่ในระบบแล้ว' });
      } else {
        res.status(500).json({ error: 'ไม่สามารถสร้างข้อมูลผู้อนุมัติได้' });
      }
    }
  },
  
  // Update approver
  updateApprover: async (req, res) => {
    try {
      const { id } = req.params;
      const { name, email, department, position } = req.body;
      
      const query = `
        UPDATE approvers 
        SET name = $1, email = $2, department = $3, position = $4, updated_at = CURRENT_TIMESTAMP
        WHERE id = $5 
        RETURNING *
      `;
      
      const result = await db.query(query, [name, email, department, position, id]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบผู้อนุมัติที่ระบุ' });
      }
      
      res.json(result.rows[0]);
      
    } catch (error) {
      console.error('Error updating approver:', error);
      res.status(500).json({ error: 'ไม่สามารถอัปเดตข้อมูลผู้อนุมัติได้' });
    }
  },
  
  // Delete (deactivate) approver
  deleteApprover: async (req, res) => {
    try {
      const { id } = req.params;
      
      const query = `
        UPDATE approvers 
        SET is_active = false, updated_at = CURRENT_TIMESTAMP
        WHERE id = $1 
        RETURNING *
      `;
      
      const result = await db.query(query, [id]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบผู้อนุมัติที่ระบุ' });
      }
      
      res.json({ message: 'ลบข้อมูลผู้อนุมัติเรียบร้อยแล้ว' });
      
    } catch (error) {
      console.error('Error deleting approver:', error);
      res.status(500).json({ error: 'ไม่สามารถลบข้อมูลผู้อนุมัติได้' });
    }
  }
};
