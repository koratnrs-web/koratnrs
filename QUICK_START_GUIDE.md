# 🚀 Stock Scribe Analyzer - Quick Start Guide

## ⚡ เริ่มต้นใช้งานใน 3 ขั้นตอน

### 1️⃣ เริ่ม Backend Server
```bash
# เปิด Terminal ใหม่
cd stock-scribe-ready-to-deploy
npm start
```

**ผลลัพธ์ที่ควรเห็น:**
```
🚀 Server running on 0.0.0.0:3001
📊 Health check: http://localhost:3001/api/health
🔌 Database: localhost:5432/stocknrs
```

### 2️⃣ เริ่ม Frontend (ใน Terminal ใหม่)
```bash
# เปิด Terminal ใหม่
cd stock-scribe-ready-to-deploy
npm run dev
```

**ผลลัพธ์ที่ควรเห็น:**
```
VITE v5.4.19  ready in 180 ms
➜  Local:   http://localhost:3000/
➜  Network: http://192.168.1.103:3000/
```

### 3️⃣ เข้าใช้งานระบบ
1. เปิดเบราว์เซอร์
2. ไปที่ **http://localhost:3000/**
3. Login ด้วย:
   - **Username:** `admin`
   - **Password:** `admin123`

---

## 🔧 การแก้ไขปัญหาทั่วไป

### ❌ Backend ไม่ทำงาน
```bash
# ตรวจสอบ Port 3001
netstat -an | findstr :3001

# รีสตาร์ท Backend
npm start
```

### ❌ Frontend ไม่ทำงาน
```bash
# ตรวจสอบ Port 3000
netstat -an | findstr :3000

# รีสตาร์ท Frontend
npm run dev
```

### ❌ Login ไม่ได้
```bash
# ทดสอบ Backend API
curl http://localhost:3001/api/health

# ทดสอบ Login
curl -X POST http://localhost:3001/api/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"admin123\"}"
```

---

## 📱 URLs สำคัญ

- **Frontend:** http://localhost:3000/
- **Backend API:** http://localhost:3001/api/
- **Health Check:** http://localhost:3001/api/health

---

## 🎯 สถานะระบบ

✅ **Backend:** Port 3001 - ทำงานปกติ  
✅ **Frontend:** Port 3000 - ทำงานปกติ  
✅ **Database:** PostgreSQL - เชื่อมต่อสำเร็จ  
✅ **Login:** admin/admin123 - ใช้งานได้  

---

**🎉 ระบบพร้อมใช้งานแล้ว!**
