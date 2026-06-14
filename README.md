# 🚀 Xeno Mini CRM

<div align="center">

![Xeno Mini CRM](https://img.shields.io/badge/Xeno-Mini%20CRM-818cf8?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJNMTIgMkw0IDZWMThMMTIgMjJMMjAgMThWNkwxMiAyWiIgZmlsbD0iIzgxOGNmOCIvPjwvc3ZnPg==)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=for-the-badge&logo=nextdotjs)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=for-the-badge&logo=prisma)](https://prisma.io)
[![PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-00E699?style=for-the-badge&logo=postgresql)](https://neon.tech)
[![Gemini AI](https://img.shields.io/badge/Google-Gemini%20AI-4285F4?style=for-the-badge&logo=google)](https://ai.google.dev)
[![Vercel](https://img.shields.io/badge/Vercel-Deployed-000000?style=for-the-badge&logo=vercel)](https://vercel.com)

**An AI-powered Customer Relationship Management platform with real-time campaign simulation, RFM-based audience segmentation, and multi-channel messaging automation.**

[**🌐 Live Demo**](https://xeno-mini-crm-iota.vercel.app) · [**📹 Video Walkthrough**](#) · [**📖 Docs**](#architecture)

</div>

---

## 📸 Screenshots

| Dashboard | Campaigns | AI Segmentation |
|---|---|---|
| Real-time KPIs, RFM cohorts, AI insights | Campaign dispatch with live delivery funnel | Natural language → database query |

---

## ✨ Features

### 📊 Dashboard & Analytics
- **Real-time KPI cards** — Total customers, active campaigns, revenue, conversion rate
- **Revenue timeline chart** — Organic vs campaign-driven revenue, visualised with Recharts
- **Channel performance table** — Sent / Delivered / CTR breakdown by WhatsApp, SMS, Email, RCS
- **RFM Cohort Grid** — Champions, Loyal Customers, VIP, At Risk, Dormant — with one-click segment save
- **AI Business Insights** — 3 Gemini-generated intelligence cards, cached and refreshed every 3 minutes

### 🎯 Campaign Engine
- Create campaigns targeting any saved segment
- **AI Channel Strategist** — recommends the best channel based on audience profile
- **AI Copywriter** — generates 3 personalized message templates instantly
- Single-channel and multi-channel dispatch
- **Real-time delivery funnel** — Sent → Delivered → Opened → Clicked → Converted, updating live every 2 seconds
- Parallel campaign dispatch — run any number of campaigns simultaneously

### 👥 Customer Segmentation (AI-Native)
- **Natural language segmentation** — type *"Snacks buyers from Mumbai with 3+ orders"* and Gemini converts it to a structured query
- **Manual filter builder** — category, location, gender, spend, order count, inactivity days
- **Dynamic template suggestions** — auto-generated from actual categories and cities in the database
- RFM cohort-based segment saves

### 🗺️ Journey Automation
- Multi-step customer journey designer
- Three step types: **Message** (send on any channel), **Delay** (wait N seconds), **Condition** (did they buy? → yes/no branches)
- Parallel enrollment — all matching customers run through the journey simultaneously

### 📡 Simulation Engine
- Realistic channel delivery probabilities:
  - **WhatsApp**: 96% delivery, 88% open, 45% CTR, 22% conversion
  - **Email**: 98% delivery, 45% open, 18% CTR, 12% conversion
  - **SMS**: 92% delivery, 75% open, 22% CTR, 15% conversion
  - **RCS**: 90% delivery, 80% open, 32% CTR, 18% conversion
- **Message fatigue detection** — reduced rates for over-messaged customers
- **Copy appeal boost** — promotional keywords increase conversion probability
- Staggered delivery — messages arrive over 60 seconds, mirroring real-world behaviour
- Conversions create real `Order` records and update customer spend

### 🤖 AI Copilot
- Chat assistant powered by Gemini
- Ask questions in plain English about your customer data
- Context-aware answers using live database state

### 📁 Data Ingestion
- Upload Customer + Order CSV files
- Built-in CSV parser (handles quotes, commas, CRLF)
- Header validation with clear error messages
- Automatic **RFM scoring** and **cohort segmentation** on upload
- Preferred category detection per customer

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     USER BROWSER                                │
│         Next.js Frontend React SPA (7 tabs)                     │
│         3-second polling loop → drives queue forward            │
└───────────────────────┬─────────────────────────────────────────┘
                        │ HTTP / JSON
                        ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API ROUTES                                 │
│  /api/campaigns  /api/dashboard/stats  /api/channel/send        │
│  /api/segments   /api/shoppers         /api/journeys            │
│  Every GET/POST runs processQueueJobsInline()                   │
└───────────────────────┬─────────────────────────────────────────┘
                        │ triggers
                        ▼
┌──────────────────────────────────┬─────────────────┬────────────┐
│      Queue Engine                │ Simulator Engine│  Journey   │
│      queue.ts                    │ simulator.ts    │  Engine    │
│  ┌─────────────────────────┐     │                 │            │
│  │ campaign-send worker    │     │ Channel probs   │ message    │
│  │ webhook-callbacks worker│     │ Fatigue logic   │ delay      │
│  │ journey-step worker     │     │ Staggered jobs  │ condition  │
│  │ STATE_VALUES machine    │     │                 │            │
│  └─────────────────────────┘     │                 │            │
└──────────────────────────────────┴─────────────────┴────────────┘
                        │ Prisma ORM (type-safe queries)
                        ▼
┌────────────────────────┬────────────────────────────────────────┐
│    Prisma ORM          │  Neon PostgreSQL (prod) / SQLite (dev) │
│    schema.prisma       │  9 tables, 12MB / 512MB used           │
└────────────────────────┴────────────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────────────┐
│              ▲ Vercel Serverless Deployment                     │
└─────────────────────────────────────────────────────────────────┘
```

### 🔑 Key Design Decision — The Queue

**Problem:** Vercel is serverless — there are no persistent background threads. Traditional job queues (BullMQ + Redis) require a always-on worker process.

**Solution:** A **database-backed inline queue** stored in the `QueueJob` PostgreSQL table. Instead of a persistent worker, every incoming API request calls `processQueueJobsInline()`, which picks up pending jobs and executes them. The frontend's 3-second polling loop becomes the heartbeat that drives the entire simulation engine.

**Why this works:**
- Zero additional infrastructure (no Redis, no separate worker service)
- Works perfectly on Vercel's serverless architecture  
- `STATE_VALUES` numeric hierarchy prevents state regression even with out-of-order webhook delivery
- Bulk `createMany` inserts make 1000-customer campaigns fast

---

## 🗄️ Database Schema

| Table | Purpose |
|---|---|
| `Customer` | Shopper profiles with RFM scores (R, F, M: 1–5), segment label, preferred category |
| `Order` | Purchase records linked to customers |
| `Segment` | Saved audience filter rules stored as JSON |
| `Campaign` | Messaging dispatches with aggregated delivery counters |
| `CommunicationLog` | One row per message — tracks lifecycle: queued → sent → delivered → opened → clicked → converted |
| `QueueJob` | Background job queue — every async task is a row here |
| `SimulatorLog` | Real-time event log shown in the Simulator Console |
| `Journey` | Multi-step automation workflows (steps stored as JSON) |
| `JourneyEnrollment` | Per-customer journey progress tracker |

---

## 📈 RFM Scoring

On CSV upload, every customer gets automatically scored using the **RFM framework**:

| Dimension | Meaning | Score |
|---|---|---|
| **R** (Recency) | Days since last purchase | 5 = recent, 1 = long ago |
| **F** (Frequency) | Number of orders | 5 = many orders, 1 = few |
| **M** (Monetary) | Total lifetime spend | 5 = high spender, 1 = low |

Scores are computed using **quintile percentiles** across the entire customer base. Based on combined scores, customers are assigned to cohorts:

| Cohort | Rule |
|---|---|
| 🏆 Champion | R≥4, F≥4, M≥4 |
| 💚 Loyal Customer | R≥3, F≥3 |
| 💎 VIP Customer | M=5, R≥3 |
| ⚠️ At Risk | R≤2, F≥3 |
| 😴 Dormant | R≤2, F≤2 or no orders |
| 🆕 New Customer | R≥4, F≤1 |

---

## 🛠️ Tech Stack

| Layer | Technology | Why |
|---|---|---|
| **Framework** | Next.js 15 (App Router) | Full-stack, SSR, API routes, serverless-ready |
| **Language** | TypeScript 5 | End-to-end type safety |
| **ORM** | Prisma 7 | Type-safe queries, dual DB support (SQLite/Postgres) |
| **DB (Dev)** | SQLite via better-sqlite3 | Zero setup, file-based |
| **DB (Prod)** | Neon PostgreSQL | Serverless HTTP driver, no connection pool issues |
| **AI** | Google Gemini (gemini-2.0-flash) | Segment parsing, copy generation, insights |
| **Charts** | Recharts | React-native charting |
| **Animations** | Framer Motion | Smooth panel transitions |
| **Icons** | Lucide React | Consistent icon set |
| **Deployment** | Vercel | Auto-deploy from Git, edge network |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn
- A [Neon](https://neon.tech) PostgreSQL database (free tier works)
- A [Google AI Studio](https://aistudio.google.com) API key

### 1. Clone & Install

```bash
git clone https://github.com/your-username/xeno-mini-crm.git
cd xeno-mini-crm
npm install
```

### 2. Set Up Environment Variables

Create a `.env.local` file in the project root:

```env
# Database
DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require"

# AI
GEMINI_API_KEY="your_gemini_api_key_here"

# App URL (for simulator callbacks)
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 3. Run Database Migrations

```bash
npx prisma migrate deploy
```

### 4. Seed Demo Data (Optional)

```bash
npm run seed
```

### 5. Start Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) 🎉

---

## 📁 Project Structure

```
xeno-mini-crm/
├── prisma/
│   └── schema.prisma          # Database schema — all 9 table definitions
├── src/
│   ├── app/
│   │   ├── page.tsx           # Root SPA shell — global state + polling loop
│   │   ├── page.module.css    # Dark glassmorphism design system
│   │   └── api/               # All backend REST API routes
│   │       ├── campaigns/     # Campaign CRUD + dispatch + detail
│   │       ├── dashboard/     # Aggregated analytics
│   │       ├── segments/      # Segment management
│   │       ├── shoppers/      # Customer directory + profiles
│   │       ├── simulator/     # Simulator console logs
│   │       ├── channel/send/  # Channel gateway
│   │       ├── crm/           # Callback receiver + filters
│   │       ├── journeys/      # Journey automation
│   │       ├── ai/            # AI endpoints
│   │       └── ingest/        # CSV upload processing
│   ├── components/
│   │   ├── Dashboard.tsx      # Analytics dashboard
│   │   ├── Campaigns.tsx      # Campaign management
│   │   ├── Shoppers.tsx       # Customer directory
│   │   ├── Segments.tsx       # Segment builder
│   │   ├── Journeys.tsx       # Journey designer
│   │   ├── Simulator.tsx      # Real-time console
│   │   ├── Copilot.tsx        # AI chat assistant
│   │   └── UploadData.tsx     # CSV upload UI
│   └── lib/
│       ├── db.ts              # Prisma client (SQLite/Postgres switch)
│       ├── queue.ts           # Event-driven background job engine
│       ├── simulator.ts       # Channel delivery simulation
│       ├── journeyEngine.ts   # Journey automation executor
│       ├── segmentEvaluator.ts # Customer filter logic
│       ├── csvIngest.ts       # CSV parser + RFM scoring pipeline
│       └── ai.ts              # Gemini AI integration
└── public/                    # Static assets
```

---

## 🌐 API Reference

| Endpoint | Method | Description |
|---|---|---|
| `/api/campaigns` | GET | List all campaigns (runs queue inline) |
| `/api/campaigns` | POST | Create new campaign |
| `/api/campaigns/send` | POST | Dispatch campaign to segment |
| `/api/campaigns/[id]` | GET | Campaign detail + communication logs |
| `/api/dashboard/stats` | GET | Aggregated KPIs + AI insights |
| `/api/segments` | GET/POST | List / create segments |
| `/api/shoppers` | GET | Customer list or single profile (`?id=X`) |
| `/api/simulator/logs` | GET | Latest 60 simulator events (runs queue) |
| `/api/channel/send` | POST | Channel gateway — triggers simulation |
| `/api/crm/callback` | POST | Webhook callback receiver |
| `/api/crm/filters` | GET | Dynamic categories + cities from DB |
| `/api/journeys` | GET/POST | List / activate journeys |
| `/api/ingest` | POST | CSV upload processing |
| `/api/ai/segment` | POST | AI natural language → segment query |
| `/api/ai/insights` | POST | Generate AI business insights |
| `/api/ai/draft` | POST | AI campaign copy generation |

---

## 🤖 AI Features Deep Dive

### Dynamic Context Injection
Before every Gemini API call, the system queries its own database to fetch actual product categories and cities present in the uploaded data. This means AI suggestions automatically adapt to any dataset — no hardcoding.

```typescript
// Fetch real categories from DB before calling Gemini
const categories = await db.customer.findMany({
  select: { preferredCategory: true },
  distinct: ["preferredCategory"]
});
// Pass to Gemini prompt: "Available categories: Snacks, Beverages, Coffee..."
```

### Stale-While-Revalidate for AI Insights
Dashboard insights are cached in the database for 3 minutes. On cache miss, mock insights are returned instantly while Gemini regenerates in the background — ensuring the dashboard always loads fast.

### Message Personalization Tokens
Campaign templates support dynamic tokens:
- `{{name}}` — Customer's name
- `{{location}}` — Customer's city
- `{{preferredCategory}}` — Their most-purchased product category
- `{{last_item}}` — Most recently purchased product
- `{{recommendation}}` — AI cross-sell recommendation

---

## 📊 Campaign Dispatch — End-to-End Flow

```
1. User clicks "Dispatch"
   └─► POST /api/campaigns/send
       └─► addJob("campaign-send", { campaignId }) → QueueJob table

2. Next API poll (3 seconds)
   └─► processQueueJobsInline()
       └─► campaign-send worker:
           ├─► evaluateSegment() → finds N matching customers
           ├─► db.communicationLog.createMany() → N rows (status: "queued")
           └─► POST /api/channel/send
               └─► runSimulationBulk()
                   └─► For each message: roll dice → schedule future jobs
                       (sent: 0-1s, delivered: 1-4s, opened: 3-8s, clicked: 6-14s, converted: 10-25s)

3. Every subsequent poll
   └─► processQueueJobsInline()
       └─► webhook-callbacks worker:
           ├─► Update CommunicationLog status
           ├─► Increment Campaign counters (sentCount++, deliveredCount++...)
           └─► If "converted": create Order + update customer spend

4. Campaign complete
   └─► All jobs processed → campaign.status = "completed"
   └─► UI shows green "Completed" badge ✅
```

---

## ⚙️ Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ Yes | Neon PostgreSQL connection string |
| `GEMINI_API_KEY` | ✅ Yes | Google AI Studio API key |
| `NEXT_PUBLIC_APP_URL` | ✅ Yes | Your app's public URL (used for simulator callbacks) |
| `VERCEL` | Auto | Set automatically by Vercel to `"1"` |
| `VERCEL_URL` | Auto | Set automatically by Vercel |

---

## 🚢 Deployment

### Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/your-username/xeno-mini-crm)

1. Click the button above
2. Add environment variables in Vercel dashboard
3. Deploy ✅

### Manual Deployment

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

---

## 📝 CSV Format

### customers.csv
```csv
customerId,name,email,phone,city,gender,signupDate
C001,Rahul Sharma,rahul@email.com,+919876543210,Mumbai,Male,2023-01-15
C002,Priya Patel,priya@email.com,+919876543211,Delhi,Female,2023-02-20
```

### orders.csv
```csv
orderId,customerId,product,category,amount,purchaseDate
O001,C001,Cappuccino Double,Coffee,210,2024-01-10
O002,C001,Vanilla Cold Brew,Coffee,240,2024-02-15
O003,C002,Slim Fit Denim Jacket,Apparel,3499,2024-01-20
```

---

## 🧪 Running Tests

```bash
npm run test
```

---

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

<div align="center">

Built with ❤️ using Next.js, Prisma, Neon PostgreSQL, and Google Gemini AI

**[🌐 Live Demo](https://xeno-mini-crm-iota.vercel.app)**

</div>
