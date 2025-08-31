// Express middleware for Stock Scribe Analyzer
import cors from 'cors';

// CORS configuration
const corsOptions = {
    origin: process.env.CORS_ORIGIN 
    ? process.env.CORS_ORIGIN.split(',')
    : ['http://localhost:3000', 'http://localhost:8080', 'http://192.168.1.179:3000'],
  credentials: true,
  optionsSuccessStatus: 200
};

// CORS middleware
export const corsMiddleware = cors(corsOptions);

// Request logging middleware
export const requestLogger = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} - ${res.statusCode} - ${duration}ms`);
  });
  
  next();
};

// Error handling middleware
export const errorHandler = (err, req, res, next) => {
  console.error('❌ Error:', err);
  
  // Default error
  const error = {
    message: err.message || 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์',
    status: err.status || 500,
    timestamp: new Date().toISOString()
  };
  
  // Development mode - include stack trace
  if (process.env.NODE_ENV === 'development') {
    error.stack = err.stack;
  }
  
  res.status(error.status).json(error);
};

// Not found middleware
export const notFound = (req, res) => {
  res.status(404).json({
    message: 'ไม่พบ API endpoint ที่ต้องการ',
    path: req.originalUrl,
    method: req.method,
    timestamp: new Date().toISOString()
  });
};

// Rate limiting middleware (basic)
export const rateLimiter = (req, res, next) => {
  // Simple rate limiting - can be enhanced with Redis
  const clientIP = req.ip || req.connection.remoteAddress;
  
  // For now, just pass through - can implement actual rate limiting later
  next();
};

// Security headers middleware
export const securityHeaders = (req, res, next) => {
  // Security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  next();
};

// Body parser validation middleware
export const validateBody = (req, res, next) => {
  // Check if request has body and content-type
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    if (!req.body || Object.keys(req.body).length === 0) {
      return res.status(400).json({
        message: 'Request body is required',
        timestamp: new Date().toISOString()
      });
    }
  }
  
  next();
};
