#!/bin/bash

# Docker Build Script for Stock Scribe Analyzer
# This script builds and tags all Docker images

set -e

echo "🐳 Building Stock Scribe Analyzer Docker Images..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    print_error "Docker is not running. Please start Docker first."
    exit 1
fi

# Set image names and tags
IMAGE_NAME="stock-scribe-analyzer"
FRONTEND_IMAGE_NAME="stock-scribe-frontend"
TAG="latest"
VERSION="2.0.0"

print_status "Building Backend Image..."
docker build -t ${IMAGE_NAME}:${TAG} -t ${IMAGE_NAME}:${VERSION} \
    --build-arg NODE_ENV=production \
    --build-arg BUILD_DATE=$(date -u +'%Y-%m-%dT%H:%M:%SZ') \
    --build-arg VERSION=${VERSION} \
    .

if [ $? -eq 0 ]; then
    print_success "Backend image built successfully!"
else
    print_error "Failed to build backend image"
    exit 1
fi

print_status "Building Frontend Image..."
docker build -t ${FRONTEND_IMAGE_NAME}:${TAG} -t ${FRONTEND_IMAGE_NAME}:${VERSION} \
    -f Dockerfile.frontend \
    --build-arg NODE_ENV=production \
    --build-arg BUILD_DATE=$(date -u +'%Y-%m-%dT%H:%M:%SZ') \
    --build-arg VERSION=${VERSION} \
    .

if [ $? -eq 0 ]; then
    print_success "Frontend image built successfully!"
else
    print_error "Failed to build frontend image"
    exit 1
fi

# Show built images
print_status "Built Images:"
docker images | grep -E "(stock-scribe|REPOSITORY)"

print_status "Image sizes:"
docker images --format "table {{.Repository}}\t{{.Tag}}\t{{.Size}}" | grep stock-scribe

print_success "All Docker images built successfully!"
print_status "To run the application, use: docker-compose up -d"
print_status "To stop the application, use: docker-compose down"
