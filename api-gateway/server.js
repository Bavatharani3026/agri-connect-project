require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = process.env.PORT || 8085;

// Middleware - Logger
app.use(morgan('dev'));

// CORS configuration supporting credentials and all local dev origins
const corsOptions = {
  origin: (origin, callback) => {
    // allow requests with no origin (like mobile apps, curl, etc.)
    if (!origin) return callback(null, true);
    if (
      origin.startsWith('http://localhost') ||
      origin.startsWith('http://127.0.0.1') ||
      origin === process.env.FRONTEND_URL
    ) {
      return callback(null, true);
    }
    return callback(null, true); // Permissive in dev
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'apikey']
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); // Handle preflight for all routes

app.use(express.json());

// Health endpoints
app.get('/', (req, res) => {
  res.json({
    service: 'Agri-Connect API Gateway',
    status: 'Running',
    port: PORT,
    adminService: process.env.ADMIN_SERVICE_URL || 'http://localhost:5001'
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'UP', port: PORT });
});

// Proxy options helper
const createServiceProxy = (target, name) =>
  createProxyMiddleware({
    target,
    changeOrigin: true,
    // Preserve full path so backend receives /api/auth/login, etc.
    pathRewrite: (path, req) => req.originalUrl,
    on: {
      error: (err, req, res) => {
        console.error(`[Gateway Error] Proxy to ${name} (${target}) failed:`, err.message);
        if (!res.headersSent) {
          res.status(502).json({
            error: 'Bad Gateway',
            message: `${name} is currently unreachable at ${target}.`,
            details: err.message
          });
        }
      },
      proxyReq: (proxyReq, req) => {
        // Forward body for POST/PUT when body was parsed by express.json()
        if (req.body && Object.keys(req.body).length > 0) {
          const bodyData = JSON.stringify(req.body);
          proxyReq.setHeader('Content-Type', 'application/json');
          proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
          proxyReq.write(bodyData);
        }
      }
    }
  });

// Auth verification middleware for protected service routes
const authenticateUser = async (req, res, next) => {
  // Allow health check and public marketplace browsing without auth
  if (req.path === '/health') return next();
  if (req.method === 'GET' && req.path.startsWith('/marketplace')) return next();

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Missing Authorization token' });
  }

  try {
    const adminUrl = process.env.ADMIN_SERVICE_URL || 'http://localhost:5001';
    const verifyRes = await fetch(`${adminUrl}/api/auth/verify`, {
      method: 'GET',
      headers: { Authorization: authHeader }
    });

    const text = await verifyRes.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      console.error(`[Gateway Auth] Non-JSON response from Admin Service (${verifyRes.status}):`, text);
      return res.status(502).json({ success: false, message: `Admin Service error (${verifyRes.status})` });
    }

    if (!data) {
      console.error(`[Gateway Auth] Empty response from Admin Service (${verifyRes.status}). Make sure Admin Service is restarted.`);
      return res.status(502).json({ success: false, message: `Admin Service returned empty ${verifyRes.status}. Restart Admin Service.` });
    }

    if (!verifyRes.ok || !data.success) {
      return res.status(verifyRes.status).json(data);
    }

    // Forward authenticated user identity & role to downstream microservices
    req.headers['x-user-id'] = data.user_id;
    req.headers['x-user-role'] = data.role;
    next();
  } catch (err) {
    console.error('[Gateway Auth] Failed to verify token with Admin Service:', err.message);
    return res.status(502).json({ success: false, message: 'Auth verification failed' });
  }
};

// Routes
// 1. Auth routes -> Admin Service (:5001)
app.use('/api/auth', createServiceProxy(process.env.ADMIN_SERVICE_URL || 'http://localhost:5001', 'Admin Service'));

// 2. Admin routes -> Admin Service (:5001). Admin endpoints are protected by
// the same token verification used by the other platform services.
app.use('/api/admin', authenticateUser, createServiceProxy(process.env.ADMIN_SERVICE_URL || 'http://localhost:5001', 'Admin Service'));

// 3. Protected microservice routes (authenticated via Admin Service, forwards x-user-id & x-user-role)
app.use('/api/farmers', authenticateUser, createServiceProxy(process.env.FARMER_SERVICE_URL || 'http://localhost:5002', 'Farmer Service'));
app.use('/api/officers', authenticateUser, createServiceProxy(process.env.OFFICER_SERVICE_URL || 'http://localhost:5003', 'Officer Service'));
app.use('/api/suppliers', authenticateUser, createServiceProxy(process.env.SUPPLIER_SERVICE_URL || 'http://localhost:5004', 'Supplier Service'));

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `No route found for ${req.method} ${req.originalUrl} on API Gateway.`
  });
});

app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`  Agri-Connect API Gateway running on port ${PORT}`);
  console.log(`  Auth routes -> ${process.env.ADMIN_SERVICE_URL || 'http://localhost:5001'}`);
  console.log(`===============================================`);
});
