# Raahat Disaster Management System - Setup Guide

## Prerequisites

Before setting up the project, ensure you have the following installed:

- **Node.js** (v18 or higher)
- **npm** or **yarn**
- **PostgreSQL** (v13 or higher)
- **PostGIS Extension** (v3.0 or higher)

## Initial Setup Commands

### 1. Install Dependencies

```bash
# Navigate to server directory
cd server

# Install dependencies
npm install

# Install Prisma CLI globally (optional but recommended)
npm install -g prisma
```

### 2. Database Setup

#### Step 1: Create PostgreSQL Database

```bash
# Connect to PostgreSQL as superuser
sudo -u postgres psql

# Create database and user
CREATE DATABASE raahat_db;
CREATE USER raahat_user WITH ENCRYPTED PASSWORD 'your_secure_password';
GRANT ALL PRIVILEGES ON DATABASE raahat_db TO raahat_user;

# Connect to the new database
\c raahat_db

# Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;

# Verify PostGIS installation
SELECT PostGIS_Version();

# Exit PostgreSQL
\q
```

#### Step 2: Configure Environment Variables

```bash
# Copy environment template
cp .env.example .env

# Edit .env file with your database credentials
nano .env
```

Update the DATABASE_URL in your `.env` file:

```env
DATABASE_URL="postgresql://raahat_user:your_secure_password@localhost:5432/raahat_db?schema=public"
```

### 3. Database Migration and Setup

```bash
# Generate Prisma client
npm run prisma:generate

# Run database migrations
npm run prisma:migrate

# Seed the database with initial data
npm run prisma:seed
```

### 4. Start the Development Server

```bash
# Start in development mode with auto-reload
npm run dev

# Or start in production mode
npm start
```

## Verification

### 1. Health Check

Once the server is running, verify it's working:

```bash
# Check health endpoint
curl http://localhost:5000/api/health
```

Expected response:

```json
{
  "status": "OK",
  "message": "Raahat Disaster Management API is running",
  "timestamp": "2025-08-24T...",
  "environment": "development",
  "serverless": false,
  "database": "Connected",
  "postgis": "3.0.0",
  "services": {
    "authentication": "Active",
    "geospatial": "Active",
    "notifications": "Active"
  }
}
```

### 2. Test PostGIS Functionality

```bash
# Test geospatial endpoint
curl "http://localhost:5000/api/disasters/check-point/40.7589/-73.9851"
```

## Available API Endpoints

### Authentication

- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/verify` - Token verification

### Users

- `GET /api/users` - Get users list
- `GET /api/users/me` - Get current user profile
- `PUT /api/users/me` - Update user profile

### SOS Requests

- `POST /api/sos` - Create SOS request
- `GET /api/sos` - Get SOS requests (with geospatial filtering)
- `PUT /api/sos/:id/assign` - Assign SOS to volunteer
- `PUT /api/sos/:id/resolve` - Mark SOS as resolved

### Disaster Events

- `POST /api/disasters` - Create disaster event
- `GET /api/disasters` - Get disaster events
- `GET /api/disasters/:id` - Get specific disaster
- `PUT /api/disasters/:id` - Update disaster status
- `GET /api/disasters/check-point/:lat/:lng` - Check if point is in disaster zone

## Database Schema Overview

### Core Models

#### User

- Basic user information with role-based access
- Geospatial location support
- Roles: USER, VOLUNTEER, ADMIN, DEPARTMENT, SUPER_ADMIN

#### SOS

- Emergency requests with geospatial coordinates
- Status tracking: NEW, ASSIGNED, RESOLVED
- Assignment to volunteers

#### DisasterEvent

- Disaster boundaries using PostGIS Polygon
- Types: FLOOD, FIRE, EARTHQUAKE, CYCLONE
- Active/inactive status

## Geospatial Features

### PostGIS Functions Used

- `ST_GeomFromText()` - Create geometry from WKT
- `ST_DWithin()` - Distance-based queries
- `ST_Contains()` - Point-in-polygon queries
- `ST_AsGeoJSON()` - Export as GeoJSON

### Example Geospatial Queries

#### Create SOS with Location

```sql
INSERT INTO sos_requests (text, location, status, category, urgency, "createdById")
VALUES (
  'Emergency at Central Park',
  ST_GeomFromText('POINT(-73.965355 40.782865)', 4326),
  'NEW',
  'Needs Rescue',
  'High',
  1
);
```

#### Find SOS Requests Within Radius

```sql
SELECT * FROM sos_requests
WHERE ST_DWithin(
  location::geography,
  ST_GeomFromText('POINT(-73.965355 40.782865)', 4326)::geography,
  5000  -- 5km radius
);
```

#### Check if Point is in Disaster Zone

```sql
SELECT * FROM disaster_events
WHERE ST_Contains(
  "affectedArea",
  ST_GeomFromText('POINT(-73.965355 40.782865)', 4326)
)
AND "isActive" = true;
```

## Serverless Deployment (AWS Lambda)

### Setup for Lambda

```bash
# Install serverless dependencies
npm install -g serverless

# Deploy to AWS
npm run deploy
```

### Environment Variables for Lambda

Set these in your AWS Lambda environment:

- `DATABASE_URL`
- `JWT_SECRET`
- `IS_LAMBDA=true`

## Development Scripts

- `npm run dev` - Start development server with nodemon
- `npm run start` - Start production server
- `npm run prisma:studio` - Open Prisma Studio (database GUI)
- `npm run prisma:migrate` - Run database migrations
- `npm run prisma:reset` - Reset database (BE CAREFUL!)
- `npm run db:setup` - Complete database setup (migrate + generate + seed)

## Production Considerations

1. **Environment Variables**: Update all sensitive values in production
2. **Database**: Use managed PostgreSQL service with PostGIS support
3. **Security**: Enable HTTPS, implement proper rate limiting
4. **Monitoring**: Add logging and monitoring services
5. **Backup**: Implement regular database backups
6. **Scaling**: Consider read replicas for heavy read workloads

## Troubleshooting

### PostGIS Extension Issues

```sql
-- Check if PostGIS is installed
SELECT * FROM pg_available_extensions WHERE name = 'postgis';

-- Install PostGIS if missing
CREATE EXTENSION IF NOT EXISTS postgis;
```

### Database Connection Issues

- Verify PostgreSQL is running
- Check DATABASE_URL format
- Ensure user has proper permissions

### Migration Issues

```bash
# Reset migrations (DESTRUCTIVE - use carefully)
npm run prisma:reset

# Generate client after schema changes
npm run prisma:generate
```

## Support

For issues and questions:

1. Check the health endpoint: `/api/health`
2. Review server logs
3. Verify PostGIS installation
4. Check database permissions
