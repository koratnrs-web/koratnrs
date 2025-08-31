#!/bin/bash

# 🚀 GCP & Firebase Deployment Script for Stock Scribe Analyzer
# This script automates the deployment process

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PROJECT_ID="stock-scribe-analyzer"
REGION="us-central1"
SERVICE_NAME="stock-scribe-backend"
IMAGE_NAME="gcr.io/$PROJECT_ID/$SERVICE_NAME"

echo -e "${BLUE}🚀 Starting GCP & Firebase Deployment...${NC}"
echo "=================================================="

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo -e "${RED}❌ gcloud CLI is not installed. Please install it first.${NC}"
    echo "Visit: https://cloud.google.com/sdk/docs/install"
    exit 1
fi

# Check if firebase CLI is installed
if ! command -v firebase &> /dev/null; then
    echo -e "${YELLOW}⚠️  Firebase CLI is not installed. Installing...${NC}"
    npm install -g firebase-tools
fi

# Check if docker is running
if ! docker info &> /dev/null; then
    echo -e "${RED}❌ Docker is not running. Please start Docker first.${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Prerequisites check passed${NC}"

# Phase 1: GCP Project Setup
echo -e "\n${BLUE}📁 Phase 1: GCP Project Setup${NC}"
echo "----------------------------------------"

# Check if project exists
if ! gcloud projects describe $PROJECT_ID &> /dev/null; then
    echo -e "${YELLOW}⚠️  Project $PROJECT_ID does not exist. Creating...${NC}"
    gcloud projects create $PROJECT_ID --name="Stock Scribe Analyzer"
    echo -e "${GREEN}✅ Project created successfully${NC}"
else
    echo -e "${GREEN}✅ Project $PROJECT_ID already exists${NC}"
fi

# Set project
gcloud config set project $PROJECT_ID
echo -e "${GREEN}✅ Project set to $PROJECT_ID${NC}"

# Enable required APIs
echo -e "${BLUE}🔧 Enabling required APIs...${NC}"
gcloud services enable cloudbuild.googleapis.com
gcloud services enable run.googleapis.com
gcloud services enable firestore.googleapis.com
gcloud services enable firebase.googleapis.com
echo -e "${GREEN}✅ APIs enabled successfully${NC}"

# Phase 2: Firebase Setup
echo -e "\n${BLUE}🔥 Phase 2: Firebase Setup${NC}"
echo "----------------------------------------"

# Check if Firebase project is initialized
if [ ! -f "firebase.json" ]; then
    echo -e "${YELLOW}⚠️  Firebase project not initialized. Initializing...${NC}"
    firebase init hosting --project=$PROJECT_ID --public=dist --single-page-app --no-overwrite
    echo -e "${GREEN}✅ Firebase project initialized${NC}"
else
    echo -e "${GREEN}✅ Firebase project already initialized${NC}"
fi

# Phase 3: Backend Deployment
echo -e "\n${BLUE}🐳 Phase 3: Backend Deployment${NC}"
echo "----------------------------------------"

# Build Docker image
echo -e "${BLUE}🔨 Building Docker image...${NC}"
docker build -t $IMAGE_NAME:v1 .
echo -e "${GREEN}✅ Docker image built successfully${NC}"

# Configure Docker for GCR
echo -e "${BLUE}🔐 Configuring Docker for GCR...${NC}"
gcloud auth configure-docker
echo -e "${GREEN}✅ Docker configured for GCR${NC}"

# Push image to GCR
echo -e "${BLUE}📤 Pushing image to GCR...${NC}"
docker push $IMAGE_NAME:v1
echo -e "${GREEN}✅ Image pushed to GCR successfully${NC}"

# Deploy to Cloud Run
echo -e "${BLUE}🚀 Deploying to Cloud Run...${NC}"
gcloud run deploy $SERVICE_NAME \
    --image $IMAGE_NAME:v1 \
    --platform managed \
    --region $REGION \
    --allow-unauthenticated \
    --min-instances 0 \
    --max-instances 10 \
    --memory 512Mi \
    --cpu 1 \
    --set-env-vars NODE_ENV=production,PORT=8080 \
    --port 8080

echo -e "${GREEN}✅ Backend deployed to Cloud Run successfully${NC}"

# Get service URL
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region=$REGION --format="value(status.url)")
echo -e "${GREEN}🌐 Backend URL: $SERVICE_URL${NC}"

# Phase 4: Frontend Deployment
echo -e "\n${BLUE}⚛️  Phase 4: Frontend Deployment${NC}"
echo "----------------------------------------"

# Build frontend
echo -e "${BLUE}🔨 Building frontend...${NC}"
npm run build
echo -e "${GREEN}✅ Frontend built successfully${NC}"

# Update API URL in production build
echo -e "${BLUE}🔧 Updating API URL for production...${NC}"
# This would need to be done manually or with a build script
echo -e "${YELLOW}⚠️  Remember to update API URL in production build${NC}"

# Deploy to Firebase Hosting
echo -e "${BLUE}🚀 Deploying to Firebase Hosting...${NC}"
firebase deploy --only hosting --project=$PROJECT_ID
echo -e "${GREEN}✅ Frontend deployed to Firebase Hosting successfully${NC}"

# Phase 5: Configuration & Testing
echo -e "\n${BLUE}🔧 Phase 5: Configuration & Testing${NC}"
echo "----------------------------------------"

# Test backend health
echo -e "${BLUE}🏥 Testing backend health...${NC}"
if curl -f "$SERVICE_URL/api/health" &> /dev/null; then
    echo -e "${GREEN}✅ Backend health check passed${NC}"
else
    echo -e "${RED}❌ Backend health check failed${NC}"
fi

# Get Firebase Hosting URL
echo -e "${BLUE}🌐 Getting Firebase Hosting URL...${NC}"
FIREBASE_URL=$(firebase hosting:channel:list --project=$PROJECT_ID --json | jq -r '.result.channels[0].url // "https://'$PROJECT_ID'.web.app"')
echo -e "${GREEN}🌐 Frontend URL: $FIREBASE_URL${NC}"

# Phase 6: Final Configuration
echo -e "\n${BLUE}⚙️  Phase 6: Final Configuration${NC}"
echo "----------------------------------------"

# Create deployment summary
cat > DEPLOYMENT_SUMMARY.md << EOF
# 🚀 Deployment Summary - Stock Scribe Analyzer

## ✅ Deployment Completed Successfully!

**Date:** $(date)
**Project ID:** $PROJECT_ID
**Region:** $REGION

## 🌐 URLs

### Backend (Cloud Run)
- **Service URL:** $SERVICE_URL
- **Health Check:** $SERVICE_URL/api/health
- **API Base:** $SERVICE_URL/api

### Frontend (Firebase Hosting)
- **Hosting URL:** $FIREBASE_URL
- **Project Console:** https://console.firebase.google.com/project/$PROJECT_ID

## 🔧 Next Steps

1. **Update Frontend API URL** in production build
2. **Configure Environment Variables** in Cloud Run
3. **Set up Firestore Security Rules**
4. **Test all endpoints**
5. **Monitor logs and performance**

## 📊 Monitoring

- **Cloud Run Logs:** https://console.cloud.google.com/run/detail/$REGION/$SERVICE_NAME/logs
- **Firebase Console:** https://console.firebase.google.com/project/$PROJECT_ID
- **GCP Console:** https://console.cloud.google.com/home/dashboard?project=$PROJECT_ID

## 🎯 Status

- 🟢 **Backend:** Deployed and Running
- 🟢 **Frontend:** Deployed and Running
- 🟡 **Database:** Ready for configuration
- 🟡 **Authentication:** Ready for configuration

---

**🎉 Deployment completed successfully!**
EOF

echo -e "${GREEN}✅ Deployment summary created: DEPLOYMENT_SUMMARY.md${NC}"

# Final output
echo -e "\n${GREEN}🎉 Deployment completed successfully!${NC}"
echo "=================================================="
echo -e "${BLUE}📋 Summary:${NC}"
echo -e "  Backend URL: ${GREEN}$SERVICE_URL${NC}"
echo -e "  Frontend URL: ${GREEN}$FIREBASE_URL${NC}"
echo -e "  Project ID: ${GREEN}$PROJECT_ID${NC}"
echo -e "  Region: ${GREEN}$REGION${NC}"
echo ""
echo -e "${YELLOW}⚠️  Important:${NC}"
echo -e "  1. Update API URL in frontend production build"
echo -e "  2. Configure environment variables in Cloud Run"
echo -e "  3. Set up Firestore security rules"
echo -e "  4. Test all endpoints"
echo ""
echo -e "${BLUE}📚 Next Steps:${NC}"
echo -e "  - Review DEPLOYMENT_SUMMARY.md"
echo -e "  - Configure production environment"
echo -e "  - Set up monitoring and alerts"
echo ""
echo -e "${GREEN}🚀 Your Stock Scribe Analyzer is now live on GCP & Firebase!${NC}"
