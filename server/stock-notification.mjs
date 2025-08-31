// Stock Notification System
// ระบบการแจ้งเตือน stock ต่ำแบบอัตโนมัติ

import { Pool } from 'pg';
import { handleEmailRequest } from './email-api.mjs';
import dotenv from 'dotenv';

dotenv.config();

// Database configuration
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'stocknrs',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'Login123',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
};

const pool = new Pool(dbConfig);

/**
 * ตรวจสอบสินค้าที่มี stock ต่ำ
 */
async function checkLowStockItems() {
  try {
    console.log('🔍 ตรวจสอบสินค้าที่มี stock ต่ำ...');
    
    const query = `
      SELECT 
        p.id,
        p.name,
        p.sku,
        p.current_stock,
        p.min_stock,
        p.max_stock,
        p.unit,
        c.name as category_name,
        s.name as supplier_name,
        s.email as supplier_email
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.current_stock <= p.min_stock 
        AND p.current_stock > 0
      ORDER BY p.current_stock ASC
    `;
    
    const result = await pool.query(query);
    
    if (result.rows.length === 0) {
      console.log('✅ ไม่มีสินค้าที่มี stock ต่ำ');
      return [];
    }
    
    console.log(`⚠️ พบสินค้าที่มี stock ต่ำ ${result.rows.length} รายการ`);
    return result.rows;
    
  } catch (error) {
    console.error('❌ เกิดข้อผิดพลาดในการตรวจสอบ stock:', error);
    throw error;
  }
}

/**
 * สร้างรายงาน stock ต่ำ
 */
function generateLowStockReport(lowStockItems) {
  const reportDate = new Date().toLocaleDateString('th-TH');
  const reportTime = new Date().toLocaleTimeString('th-TH');
  
  let htmlContent = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>รายงาน Stock ต่ำ - ${reportDate}</title>
      <style>
        body { font-family: 'Sarabun', Arial, sans-serif; margin: 0; padding: 20px; background-color: #f5f5f5; }
        .container { max-width: 800px; margin: 0 auto; background: white; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .header { background: linear-gradient(135deg, #ff6b6b 0%, #ee5a24 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
        .content { padding: 30px; }
        .footer { background: #f8f9fa; padding: 20px; text-align: center; border-radius: 0 0 10px 10px; color: #6c757d; }
        .alert-box { background: #fff3cd; border: 1px solid #ffeaa7; border-radius: 8px; padding: 20px; margin: 20px 0; }
        .stock-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        .stock-table th, .stock-table td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
        .stock-table th { background: #f8f9fa; font-weight: 600; }
        .stock-table tr:hover { background: #f8f9fa; }
        .critical { color: #dc3545; font-weight: 600; }
        .warning { color: #fd7e14; font-weight: 600; }
        .info { background: #e7f3ff; border-left: 4px solid #2196f3; padding: 15px; margin: 20px 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>⚠️ แจ้งเตือน Stock ต่ำ</h1>
          <p>ระบบ Stock Scribe Analyzer</p>
          <p>วันที่: ${reportDate} เวลา: ${reportTime}</p>
        </div>
        
        <div class="content">
          <div class="alert-box">
            <h2>🚨 สินค้าที่มี Stock ต่ำ</h2>
            <p>พบสินค้า ${lowStockItems.length} รายการที่มี stock ต่ำกว่าขั้นต่ำที่กำหนด</p>
            <p><strong>กรุณาตรวจสอบและดำเนินการเพิ่ม stock ตามความเหมาะสม</strong></p>
          </div>
          
          <div class="info">
            <h3>📊 สรุปสถานการณ์</h3>
            <ul>
              <li><strong>สินค้าที่มี stock ต่ำ:</strong> ${lowStockItems.length} รายการ</li>
              <li><strong>สินค้าที่หมด stock:</strong> ${lowStockItems.filter(item => item.current_stock === 0).length} รายการ</li>
              <li><strong>สินค้าที่ stock ต่ำมาก:</strong> ${lowStockItems.filter(item => item.current_stock <= Math.ceil(item.min_stock * 0.5)).length} รายการ</li>
            </ul>
          </div>
          
          <h3>📋 รายการสินค้าที่มี Stock ต่ำ</h3>
          <table class="stock-table">
            <thead>
              <tr>
                <th>รหัส SKU</th>
                <th>ชื่อสินค้า</th>
                <th>หมวดหมู่</th>
                <th>Stock ปัจจุบัน</th>
                <th>Stock ขั้นต่ำ</th>
                <th>Stock สูงสุด</th>
                <th>หน่วย</th>
                <th>สถานะ</th>
              </tr>
            </thead>
            <tbody>
  `;
  
  lowStockItems.forEach(item => {
    const stockRatio = item.current_stock / item.min_stock;
    let statusClass = '';
    let statusText = '';
    
    if (item.current_stock === 0) {
      statusClass = 'critical';
      statusText = 'หมด Stock';
    } else if (stockRatio <= 0.5) {
      statusClass = 'critical';
      statusText = 'ต่ำมาก';
    } else {
      statusClass = 'warning';
      statusText = 'ต่ำ';
    }
    
    htmlContent += `
      <tr>
        <td><strong>${item.sku}</strong></td>
        <td>${item.name}</td>
        <td>${item.category_name || '-'}</td>
        <td class="${statusClass}">${item.current_stock}</td>
        <td>${item.min_stock}</td>
        <td>${item.max_stock || '-'}</td>
        <td>${item.unit || '-'}</td>
        <td class="${statusClass}">${statusText}</td>
      </tr>
    `;
  });
  
  htmlContent += `
            </tbody>
          </table>
          
          <div class="info">
            <h3>💡 คำแนะนำ</h3>
            <ul>
              <li>ตรวจสอบสินค้าที่มี stock ต่ำและดำเนินการเพิ่ม stock ตามความเหมาะสม</li>
              <li>ติดต่อซัพพลายเออร์เพื่อสั่งซื้อสินค้าที่จำเป็น</li>
              <li>พิจารณาปรับปรุงการตั้งค่า stock ขั้นต่ำและสูงสุด</li>
              <li>ตรวจสอบแนวโน้มการใช้งานสินค้าเพื่อวางแผนการจัดซื้อ</li>
            </ul>
          </div>
        </div>
        
        <div class="footer">
          <p>อีเมลนี้ถูกส่งจากระบบ Stock Scribe Analyzer</p>
          <p>หากมีข้อสงสัย กรุณาติดต่อผู้ดูแลระบบ</p>
          <p><small>เวลาส่งรายงาน: ${new Date().toISOString()}</small></p>
        </div>
      </div>
    </body>
    </html>
  `;
  
  // สร้าง plain text version
  let textContent = `
รายงาน Stock ต่ำ - ${reportDate} ${reportTime}

ระบบ Stock Scribe Analyzer

⚠️ สินค้าที่มี Stock ต่ำ
พบสินค้า ${lowStockItems.length} รายการที่มี stock ต่ำกว่าขั้นต่ำที่กำหนด
กรุณาตรวจสอบและดำเนินการเพิ่ม stock ตามความเหมาะสม

📊 สรุปสถานการณ์:
- สินค้าที่มี stock ต่ำ: ${lowStockItems.length} รายการ
- สินค้าที่หมด stock: ${lowStockItems.filter(item => item.current_stock === 0).length} รายการ
- สินค้าที่ stock ต่ำมาก: ${lowStockItems.filter(item => item.current_stock <= Math.ceil(item.min_stock * 0.5)).length} รายการ

📋 รายการสินค้าที่มี Stock ต่ำ:
`;
  
  lowStockItems.forEach(item => {
    const stockRatio = item.current_stock / item.min_stock;
    let statusText = '';
    
    if (item.current_stock === 0) {
      statusText = 'หมด Stock';
    } else if (stockRatio <= 0.5) {
      statusText = 'ต่ำมาก';
    } else {
      statusText = 'ต่ำ';
    }
    
    textContent += `
${item.sku} - ${item.name}
  หมวดหมู่: ${item.category_name || '-'}
  Stock ปัจจุบัน: ${item.current_stock} ${item.unit || ''}
  Stock ขั้นต่ำ: ${item.min_stock} ${item.unit || ''}
  Stock สูงสุด: ${item.max_stock || '-'} ${item.unit || ''}
  สถานะ: ${statusText}
`;
  });
  
  textContent += `

💡 คำแนะนำ:
- ตรวจสอบสินค้าที่มี stock ต่ำและดำเนินการเพิ่ม stock ตามความเหมาะสม
- ติดต่อซัพพลายเออร์เพื่อสั่งซื้อสินค้าที่จำเป็น
- พิจารณาปรับปรุงการตั้งค่า stock ขั้นต่ำและสูงสุด
- ตรวจสอบแนวโน้มการใช้งานสินค้าเพื่อวางแผนการจัดซื้อ

---
อีเมลนี้ถูกส่งจากระบบ Stock Scribe Analyzer
หากมีข้อสงสัย กรุณาติดต่อผู้ดูแลระบบ
เวลาส่งรายงาน: ${new Date().toISOString()}
`;
  
  return { html: htmlContent, text: textContent };
}

/**
 * ส่งการแจ้งเตือน stock ต่ำ
 */
async function sendLowStockNotification(lowStockItems) {
  try {
    if (lowStockItems.length === 0) {
      console.log('✅ ไม่มีสินค้าที่ต้องแจ้งเตือน');
      return { success: true, message: 'ไม่มีสินค้าที่ต้องแจ้งเตือน' };
    }
    
    console.log('📧 ส่งการแจ้งเตือน stock ต่ำ...');
    
    // สร้างรายงาน
    const report = generateLowStockReport(lowStockItems);
    
    // ข้อมูลอีเมล
    const emailData = {
      to: process.env.APPROVER_EMAIL || 'approver@stockflow.com',
      cc: process.env.CC_EMAILS ? process.env.CC_EMAILS.split(',') : ['admin@stockflow.com'],
      subject: `⚠️ แจ้งเตือน Stock ต่ำ - ${lowStockItems.length} รายการ (${new Date().toLocaleDateString('th-TH')})`,
      html: report.html,
      text: report.text
    };
    
    console.log('📤 ส่งอีเมลแจ้งเตือน...');
    console.log('📍 ถึง:', emailData.to);
    console.log('📋 CC:', emailData.cc);
    
    // ส่งอีเมล
    const result = await handleEmailRequest({
      body: emailData
    }, {
      json: (data) => data,
      status: (code) => ({ statusCode: code })
    });
    
    if (result.success) {
      console.log('✅ ส่งการแจ้งเตือนสำเร็จ');
      return { success: true, message: 'ส่งการแจ้งเตือนสำเร็จ', messageId: result.messageId };
    } else {
      throw new Error(result.message || 'ไม่สามารถส่งการแจ้งเตือนได้');
    }
    
  } catch (error) {
    console.error('❌ เกิดข้อผิดพลาดในการส่งการแจ้งเตือน:', error);
    throw error;
  }
}

/**
 * ฟังก์ชันหลักสำหรับการตรวจสอบและแจ้งเตือน
 */
export async function checkAndNotifyLowStock() {
  try {
    console.log('🚀 เริ่มระบบการแจ้งเตือน Stock ต่ำ...');
    
    // ตรวจสอบสินค้าที่มี stock ต่ำ
    const lowStockItems = await checkLowStockItems();
    
    // ส่งการแจ้งเตือน
    const result = await sendLowStockNotification(lowStockItems);
    
    console.log('✅ ระบบการแจ้งเตือนทำงานเสร็จสิ้น');
    return result;
    
  } catch (error) {
    console.error('💥 เกิดข้อผิดพลาดในระบบการแจ้งเตือน:', error);
    throw error;
  }
}

/**
 * ฟังก์ชันสำหรับเรียกใช้จากภายนอก
 */
export async function manualLowStockCheck() {
  try {
    const result = await checkAndNotifyLowStock();
    console.log('📊 ผลลัพธ์:', result);
    return result;
  } catch (error) {
    console.error('❌ การตรวจสอบล้มเหลว:', error);
    return { success: false, error: error.message };
  }
}

// รันการทดสอบหากเรียกใช้โดยตรง
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('🧪 ทดสอบระบบการแจ้งเตือน Stock ต่ำ...');
  manualLowStockCheck()
    .then(result => {
      if (result.success) {
        console.log('🎉 การทดสอบสำเร็จ!');
        process.exit(0);
      } else {
        console.log('💥 การทดสอบล้มเหลว:', result.error);
        process.exit(1);
      }
    })
    .catch(error => {
      console.error('💥 เกิดข้อผิดพลาด:', error);
      process.exit(1);
    });
}
