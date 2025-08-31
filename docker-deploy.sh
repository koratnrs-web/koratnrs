#!/bin/bash

# Docker Deploy Script for Stock Scribe Analyzer
# This script deploys the application using Docker Compose

set -e

echo "🚀 Deploying Stock Scribe Analyzer with Docker..."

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

# Check if Docker Compose is available
if ! command -v docker-compose &> /dev/null; then
    print_error "Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Function to check if port is available
check_port() {
    local port=$1
    if netstat -an | grep -q ":$port "; then
        print_warning "Port $port is already in use. Please free up the port first."
        return 1
    fi
    return 0
}

# Check required ports
print_status "Checking port availability..."
check_port 3001 || exit 1
check_port 80 || exit 1
check_port 5432 || exit 1
check_port 6379 || exit 1

print_success "All required ports are available!"

# Stop existing containers if running
print_status "Stopping existing containers..."
docker-compose down --remove-orphans 2>/dev/null || true

# Remove old images (optional)
read -p "Do you want to remove old images? (y/N): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    print_status "Removing old images..."
    docker image prune -f
    docker images | grep stock-scribe | awk '{print $3}' | xargs -r docker rmi -f
fi

# Build and start services
print_status "Building and starting services..."
docker-compose up --build -d

# Wait for services to be ready
print_status "Waiting for services to be ready..."
sleep 10

# Check service health
print_status "Checking service health..."

# Check backend health
print_status "Checking backend health..."
for i in {1..30}; do
    if curl -f http://localhost:3001/api/health > /dev/null 2>&1; then
        print_success "Backend is healthy!"
        break
    fi
    if [ $i -eq 30 ]; then
        print_error "Backend health check failed after 30 attempts"
        exit 1
    fi
    print_status "Waiting for backend... (attempt $i/30)"
    sleep 2
done

# Check frontend health
print_status "Checking frontend health..."
for i in {1..15}; do
    if curl -f http://localhost:80 > /dev/null 2>&1; then
        print_success "Frontend is healthy!"
        break
    fi
    if [ $i -eq 15 ]; then
        print_warning "Frontend health check failed after 15 attempts"
    fi
    print_status "Waiting for frontend... (attempt $i/15)"
    sleep 2
done

# Check database health
print_status "Checking database health..."
if docker-compose exec -T postgres pg_isready -U postgres -d stocknrs > /dev/null 2>&1; then
    print_success "Database is healthy!"
else
    print_warning "Database health check failed"
fi

# Show running containers
print_status "Running containers:"
docker-compose ps

# Show service URLs
echo
print_success "🎉 Deployment completed successfully!"
echo
echo "📱 Service URLs:"
echo "   Frontend:    http://localhost:80"
echo "   Backend API: http://localhost:3001"
echo "   Health:      http://localhost:3001/api/health"
echo
echo "🔧 Management Commands:"
echo "   View logs:     docker-compose logs -f"
echo "   Stop:          docker-compose down"
echo "   Restart:       docker-compose restart"
echo "   Update:        docker-compose pull && docker-compose up -d"
echo
echo "📊 Monitoring:"
echo "   Container status: docker-compose ps"
echo "   Resource usage:   docker stats"
echo "   Service logs:     docker-compose logs [service-name]"
