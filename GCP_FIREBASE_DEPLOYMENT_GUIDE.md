# 🚀 GCP & Firebase Deployment Guide - Stock Scribe Analyzer

## 📋 **Step-by-Step Deployment Guide**

**Project:** Stock Scribe Analyzer  
**Platform:** Google Cloud Platform (GCP) + Firebase  
**Cost:** Always Free Tier  
**Difficulty:** Intermediate

---

## 🎯 **Overview**

คู่มือนี้จะแนะนำการ deploy Stock Scribe Analyzer บน GCP และ Firebase โดยใช้ Always Free Tier เพื่อประหยัดค่าใช้จ่าย

### **Architecture:**
- **Backend:** Node.js API → Cloud Run
- **Frontend:** React App → Firebase Hosting
- **Database:** Firestore Database
- **Authentication:** Firebase Auth

---

## 📁 **Phase 1: GCP Project Setup**

### **Step 1: สร้าง GCP Project**
1. ไปที่ [Google Cloud Console](https://console.cloud.google.com/)
2. คลิก "Select a project" → "New Project"
3. ตั้งชื่อ: `stock-scribe-analyzer`
4. เลือก Organization (ถ้ามี)
5. คลิก "Create"

### **Step 2: เปิด Firebase API**
1. ใน GCP Console เดียวกัน
2. ไปที่ "Firebase" ในเมนูด้านซ้าย
3. คลิก "Get started with Firebase"
4. เลือก project ที่สร้างไว้
5. คลิก "Continue"

---

## 🔥 **Phase 2: Firebase Setup**

### **Step 3: สร้าง Firestore Database**
1. ใน Firebase Console → "Firestore Database"
2. คลิก "Create database"
3. เลือก "Start in production mode"
4. เลือก Location:
   - **US Central (nam5)** - us-central1
   - **Europe West (eur3)** - europe-west1
5. คลิก "Done"

### **Step 4: เปิด Firebase Authentication**
1. ไปที่ "Authentication" → "Get started"
2. เปิด "Email/Password" provider
3. คลิก "Save"

### **Step 5: เปิด Firebase Hosting**
1. ไปที่ "Hosting" → "Get started"
2. คลิก "Continue"
3. เลือก project directory (จะตั้งค่าทีหลัง)

---

## 🐳 **Phase 3: Backend Deployment (Cloud Run)**

### **Step 6: สร้าง Dockerfile**
ไฟล์ `Dockerfile` ของเราพร้อมแล้ว:
```dockerfile
FROM node:20-alpine AS base
# ... existing code ...
```

### **Step 7: Build และ Push Docker Image**
```bash
# Set project ID
export PROJECT_ID=stock-scribe-analyzer

# Build image
docker build -t gcr.io/$PROJECT_ID/stock-scribe-backend:v1 .

# Configure Docker for GCR
gcloud auth configure-docker

# Push to GCR
docker push gcr.io/$PROJECT_ID/stock-scribe-backend:v1
```

### **Step 8: Deploy to Cloud Run**
```bash
# Deploy to Cloud Run
gcloud run deploy stock-scribe-backend \
  --image gcr.io/$PROJECT_ID/stock-scribe-backend:v1 \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 10 \
  --memory 512Mi \
  --cpu 1 \
  --set-env-vars NODE_ENV=production
```

### **Step 9: ตั้งค่า Environment Variables**
ใน Cloud Run Console:
```
NODE_ENV=production
PORT=8080
FRONTEND_URL=https://your-project.web.app
JWT_SECRET=your-production-jwt-secret
ADMIN_PASSWORD=your-production-admin-password
```

---

## ⚛️ **Phase 4: Frontend Deployment (Firebase Hosting)**

### **Step 10: ติดตั้ง Firebase CLI**
```bash
npm install -g firebase-tools
firebase login
```

### **Step 11: Initialize Firebase Project**
```bash
firebase init hosting
# เลือก project ที่สร้างไว้
# เลือก public directory: dist
# Configure as single-page app: Yes
# Overwrite index.html: No
```

### **Step 12: Build Frontend**
```bash
npm run build
```

### **Step 13: Deploy to Firebase Hosting**
```bash
firebase deploy --only hosting
```

---

## 🔧 **Phase 5: Configuration & Testing**

### **Step 14: อัปเดต Frontend API URL**
ใน `src/lib/apiService.ts`:
```typescript
const getApiBaseUrl = () => {
  if (process.env.NODE_ENV === 'production') {
    return 'https://stock-scribe-backend-xxxxx-uc.a.run.app/api';
  }
  return 'http://localhost:3001/api';
};
```

### **Step 15: ตั้งค่า CORS ใน Backend**
ใน `server.mjs`:
```javascript
const allowedOrigins = [
  'http://localhost:3000',
  'https://your-project.web.app',
  'https://yourdomain.com'
];
```

### **Step 16: Test Deployment**
1. **Backend:** `https://stock-scribe-backend-xxxxx-uc.a.run.app/api/health`
2. **Frontend:** `https://your-project.web.app`
3. **Database:** Firebase Console → Firestore

---

## 💰 **Phase 6: Cost Optimization**

### **Always Free Tier Limits:**
- **Cloud Run:** 2 million requests/month
- **Firestore:** 1GB storage, 50K reads/day, 20K writes/day
- **Firebase Hosting:** 10GB storage, 360MB/day transfer

### **Cost Saving Tips:**
1. **Min Instances = 0:** Scale to zero when not in use
2. **Memory Limit:** 512Mi (minimum required)
3. **Region Selection:** us-central1 หรือ europe-west1
4. **Database Rules:** Strict security rules

---

## 🛡️ **Phase 7: Security Configuration**

### **Firestore Security Rules:**
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Allow read/write only if authenticated
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

### **Cloud Run Security:**
- **HTTPS Only:** Enabled by default
- **IAM Roles:** Minimal required permissions
- **VPC Connector:** Not needed for basic setup

---

## 📊 **Phase 8: Monitoring & Maintenance**

### **Cloud Run Monitoring:**
- **Logs:** Cloud Logging
- **Metrics:** Cloud Monitoring
- **Alerts:** Set up for errors and high latency

### **Firebase Monitoring:**
- **Performance:** Firebase Performance Monitoring
- **Crashlytics:** Error tracking
- **Analytics:** User behavior insights

---

## 🚨 **Troubleshooting**

### **Common Issues:**

#### **1. Backend Not Starting**
```bash
# Check logs
gcloud logs read --filter resource.type="cloud_run_revision"

# Check environment variables
gcloud run services describe stock-scribe-backend
```

#### **2. Frontend Build Errors**
```bash
# Clear cache
npm run clean
rm -rf node_modules
npm install
npm run build
```

#### **3. Database Connection Issues**
- ตรวจสอบ Firestore rules
- ตรวจสอบ API key
- ตรวจสอบ CORS settings

---

## 📋 **Deployment Checklist**

### **Pre-Deployment:**
- [ ] GCP Project created
- [ ] Firebase API enabled
- [ ] Firestore database created
- [ ] Authentication configured
- [ ] Hosting enabled

### **Backend Deployment:**
- [ ] Dockerfile ready
- [ ] Environment variables set
- [ ] Cloud Run service deployed
- [ ] Health check passing
- [ ] CORS configured

### **Frontend Deployment:**
- [ ] Firebase CLI installed
- [ ] Project initialized
- [ ] Build successful
- [ ] Deployed to hosting
- [ ] API URL updated

### **Post-Deployment:**
- [ ] All endpoints working
- [ ] Database accessible
- [ ] Authentication working
- [ ] Performance acceptable
- [ ] Monitoring configured

---

## 🔗 **Useful Commands**

### **GCP Commands:**
```bash
# List projects
gcloud projects list

# Set project
gcloud config set project stock-scribe-analyzer

# List services
gcloud run services list

# View logs
gcloud logs tail --service=stock-scribe-backend
```

### **Firebase Commands:**
```bash
# Login
firebase login

# List projects
firebase projects:list

# Deploy hosting
firebase deploy --only hosting

# Deploy functions
firebase deploy --only functions
```

---

## 📚 **Additional Resources**

### **Documentation:**
- [GCP Documentation](https://cloud.google.com/docs)
- [Firebase Documentation](https://firebase.google.com/docs)
- [Cloud Run Tutorial](https://cloud.google.com/run/docs/quickstarts/build-and-deploy)

### **Tools:**
- [GCP Console](https://console.cloud.google.com/)
- [Firebase Console](https://console.firebase.google.com/)
- [Cloud Shell](https://shell.cloud.google.com/)

---

## 🎯 **สรุป**

การ deploy Stock Scribe Analyzer บน GCP และ Firebase จะให้คุณ:
- ✅ **Free Tier:** ประหยัดค่าใช้จ่าย
- ✅ **Scalability:** Auto-scaling ตาม demand
- ✅ **Security:** HTTPS, IAM, Firestore rules
- ✅ **Monitoring:** Built-in logging และ metrics
- ✅ **Global CDN:** Firebase Hosting

**ระบบจะพร้อมใช้งานใน 2-3 ชั่วโมง และมีค่าใช้จ่าย 0 บาทต่อเดือน!**

---

**🚀 Ready to Deploy!**

*อัปเดตล่าสุด: 31 สิงหาคม 2025, 12:38 UTC*
*สถานะ: DEPLOYMENT GUIDE READY*
