# Campaign Command

Kenya-focused, multi-campaign SaaS foundation.

## Stack
- Web: Next.js + TypeScript
- API: NestJS + TypeScript
- Mobile: Flutter (Android)
- Data: PostgreSQL + PostGIS, Prisma
- Local infrastructure: Docker Compose (PostGIS, Redis, MinIO)

## Prerequisites
- Ubuntu 26.04 (or compatible Linux)
- Node.js LTS and pnpm
- Docker Engine + Docker Compose plugin
- Flutter stable + Android SDK (for mobile)

## Quick start

1. Copy `.env.example` to `.env` for Docker Compose, and copy `apps/api/.env.example` to `apps/api/.env` for Prisma and the API. Review the local development credentials.
2. Start infrastructure:
   ```bash
   docker compose up -d
   ```
3. Install JavaScript dependencies:
   ```bash
   pnpm install
   ```
4. Generate Prisma Client and apply the initial migration:
   ```bash
   pnpm db:generate
   pnpm db:migrate
   ```
5. Start web and API:
   ```bash
   pnpm dev
   ```
6. Create the Flutter application:
   ```bash
   ./scripts/create-mobile.sh
   ```

Web: http://localhost:3000  
API: http://localhost:4000/api/v1  
MinIO console: http://localhost:9001

## Important
This is a development scaffold, not a production-ready election or campaign system.
Before real personal or financial data is entered, implement and test authentication,
tenant isolation, role/geographic permissions, audit controls, data-protection processes,
backup restoration, and applicable Kenyan legal compliance.

The initial schema is a foundation. Spatial geometry migrations, PostgreSQL Row-Level
Security policies, and official Kenya geographic datasets are deliberately separate
implementation tasks so they can be reviewed and validated before use.
