import { db } from "./db";
import { evaluateSegment } from "./segmentEvaluator";
import { randomUUID } from "crypto";

/**
 * ============================================================================
 * Xeno CRM Event-Driven Queue Engine (Mimics BullMQ + Redis Architecture)
 * ============================================================================
 * 
 * SCALE ASSUMPTIONS & DESIGN TRADEOFFS:
 * 1. Concurrency Controls:
 *    BullMQ handles locks in Redis. Here we utilize atomic updates inside SQLite
 *    transactions. In production with high concurrency, we would replace this with
 *    SELECT ... FOR UPDATE or move to Redis.
 * 
 * 2. Webhook Callback Volatility & Out-of-Order Delivery:
 *    Webhooks can arrive out-of-order due to network retries. Our worker checks
 *    the hierarchical status value, ensuring we NEVER regress states (e.g. from
 *    'converted' back to 'delivered').
 * 
 * 3. High Volume Performance:
 *    By processing dispatches and callbacks in background queues, the client gets
 *    instant HTTP 200 responses. This ensures Next.js API endpoints remain responsive
 *    even under batch campaigns of 100k+ shoppers.
 */

// Exponential backoff for retries (2s, 4s, 8s, 16s...)
function calculateBackoff(attempts: number): number {
  return Math.pow(2, attempts) * 1000;
}

// -------------------------------------------------------------
// Product Catalog & Smart Recommendation Engine (Task 2)
// -------------------------------------------------------------
const PRODUCT_CATALOG: Record<string, { name: string; price: number }[]> = {
  Coffee: [
    { name: "Cappuccino Double", price: 210 },
    { name: "Vanilla Cold Brew", price: 240 },
    { name: "Avocado Sourdough Toast", price: 380 },
    { name: "Roasted Coffee Beans Bag (250g)", price: 490 }
  ],
  Apparel: [
    { name: "Slim Fit Denim Jacket", price: 3499 },
    { name: "Classic Linen Shirt", price: 1899 },
    { name: "Tailored Chinos", price: 2199 },
    { name: "Floral Summer Dress", price: 2799 }
  ],
  Beauty: [
    { name: "Hyaluronic Acid Serum", price: 899 },
    { name: "Vitamin C Glow Cream", price: 1199 },
    { name: "Matte Liquid Lipstick Velvet Cherry", price: 799 }
  ],
  Activewear: [
    { name: "Vapor-Dry Running Shorts", price: 1499 },
    { name: "Premium Eco Yoga Mat", price: 2499 },
    { name: "Ultra-Soft Fleece Hoodie", price: 2999 },
    { name: "Compression Athletic Tights", price: 1899 }
  ]
};

const PAIRING_RECOMMENDATIONS: Record<string, string> = {
  "Cappuccino Double": "Avocado Sourdough Toast (₹380)",
  "Vanilla Cold Brew": "Roasted Coffee Beans Bag (250g) (₹490)",
  "Avocado Sourdough Toast": "Vanilla Cold Brew (₹240)",
  "Roasted Coffee Beans Bag (250g)": "Cappuccino Double (₹210)",
  "Slim Fit Denim Jacket": "Tailored Chinos (₹2199)",
  "Classic Linen Shirt": "Slim Fit Denim Jacket (₹3499)",
  "Tailored Chinos": "Classic Linen Shirt (₹1899)",
  "Floral Summer Dress": "Matte Liquid Lipstick Velvet Cherry (₹799)",
  "Hyaluronic Acid Serum": "Vitamin C Glow Cream (₹1199)",
  "Vitamin C Glow Cream": "Hyaluronic Acid Serum (₹899)",
  "Matte Liquid Lipstick Velvet Cherry": "Hyaluronic Acid Serum (₹899)",
  "Vapor-Dry Running Shorts": "Ultra-Soft Fleece Hoodie (₹2999)",
  "Premium Eco Yoga Mat": "Ultra-Soft Fleece Hoodie (₹2999)",
  "Ultra-Soft Fleece Hoodie": "Vapor-Dry Running Shorts (₹1499)",
  "Compression Athletic Tights": "Premium Eco Yoga Mat (₹2499)"
};

function personalizeMessage(template: string, customer: any) {
  let msg = template;

  // Extract location and preferred category from first-class fields, fallback to metadata
  let location = customer.city || "our store";
  let prefCategory = customer.preferredCategory || "our collection";
  if (customer.metadata) {
    try {
      const meta = JSON.parse(customer.metadata);
      if (!customer.city && meta.location) location = meta.location;
      if (!customer.preferredCategory && meta.preferredCategory) prefCategory = meta.preferredCategory;
    } catch (_) {}
  }

  // Extract name of the last item ordered
  let lastProduct = "our catalog favorites";
  let recommendation = "";

  if (customer.orders && customer.orders.length > 0) {
    const sortedOrders = [...customer.orders].sort(
      (a: any, b: any) => new Date(b.purchaseDate || b.createdAt).getTime() - new Date(a.purchaseDate || a.createdAt).getTime()
    );
    lastProduct = sortedOrders[0].product || "our catalog favorites";
    recommendation = PAIRING_RECOMMENDATIONS[lastProduct] || "";
  }

  if (!recommendation) {
    // Fallback recommendation
    const menu = PRODUCT_CATALOG[prefCategory] || PRODUCT_CATALOG.Coffee;
    recommendation = `${menu[0].name} (₹${menu[0].price})`;
  }

  // Replace placeholders globally
  msg = msg.replace(/\{\{name\}\}/g, customer.name);
  msg = msg.replace(/\{\{location\}\}/g, location);
  msg = msg.replace(/\{\{preferredCategory\}\}/g, prefCategory);
  msg = msg.replace(/\{\{last_item\}\}/g, lastProduct);
  msg = msg.replace(/\{\{recommendation\}\}/g, recommendation);

  return msg;
}

// -------------------------------------------------------------
// Core Queue API
// -------------------------------------------------------------
const PROCESSORS: Record<string, (payload: any) => Promise<void>> = {};

export async function processQueueJobsInline(maxJobs = 15) {
  console.log(`[Queue] Running processQueueJobsInline (limit: ${maxJobs})...`);
  
  let jobsProcessed = 0;
  let processedAny = true;
  
  while (processedAny && jobsProcessed < maxJobs) {
    processedAny = false;
    
    // Find any pending jobs whose runAt <= now
    const pendingJobs = await db.queueJob.findMany({
      where: {
        status: "pending",
        runAt: { lte: new Date() }
      },
      orderBy: { runAt: "asc" },
      take: maxJobs - jobsProcessed
    });
    
    for (const job of pendingJobs) {
      if (jobsProcessed >= maxJobs) break;
      
      const processor = PROCESSORS[job.queueName];
      if (!processor) {
        console.warn(`[Queue] No processor registered for queue: ${job.queueName}`);
        continue;
      }
      
      // Attempt to lock and process this job
      const lockedJob = await db.$transaction(async (tx) => {
        const current = await tx.queueJob.findUnique({
          where: { id: job.id }
        });
        if (!current || current.status !== "pending") return null;
        
        return await tx.queueJob.update({
          where: { id: job.id },
          data: {
            status: "processing",
            attempts: { increment: 1 }
          }
        });
      });
      
      if (!lockedJob) continue;
      
      jobsProcessed++;
      processedAny = true;
      
      try {
        const parsedPayload = JSON.parse(lockedJob.payload);
        await processor(parsedPayload);
        
        await db.queueJob.update({
          where: { id: lockedJob.id },
          data: { status: "completed" }
        });
        console.log(`[Queue] Job ${lockedJob.id} of queue ${lockedJob.queueName} completed successfully inline.`);
      } catch (error: any) {
        console.error(`[Queue] Inline Job ${lockedJob.id} failed:`, error);
        const isLastAttempt = lockedJob.attempts >= lockedJob.maxAttempts;
        const nextRun = new Date(Date.now() + calculateBackoff(lockedJob.attempts));
        
        await db.queueJob.update({
          where: { id: lockedJob.id },
          data: {
            status: isLastAttempt ? "failed" : "pending",
            errorDetail: error.message || String(error),
            runAt: isLastAttempt ? lockedJob.runAt : nextRun
          }
        });
      }
    }
  }
}

export async function addJob(queueName: string, payload: any, delayMs: number = 0, processInline = true) {
  const runAt = new Date(Date.now() + delayMs);
  
  const job = await db.queueJob.create({
    data: {
      queueName,
      payload: JSON.stringify(payload),
      status: "pending",
      attempts: 0,
      maxAttempts: 5,
      runAt
    }
  });

  const isServerless = process.env.VERCEL === "1";
  if (isServerless && processInline) {
    await processQueueJobsInline();
  }

  return job;
}

export function startWorker(
  queueName: string,
  processor: (payload: any) => Promise<void>,
  intervalMs: number = 1000,
  concurrencyLimit: number = 5
) {
  PROCESSORS[queueName] = processor;

  const isServerless = process.env.VERCEL === "1";
  if (isServerless) {
    console.log(`[Queue] Skipping worker interval for '${queueName}' (serverless mode active).`);
    return () => {};
  }

  let activeJobs = 0;
  let isPolling = false;

  const poll = async () => {
    if (isPolling) return;
    isPolling = true;

    try {
      while (activeJobs < concurrencyLimit) {
        // Lock job atomically inside transaction
        const job = await db.$transaction(async (tx) => {
          const nextJob = await tx.queueJob.findFirst({
            where: {
              queueName,
              status: "pending",
              runAt: { lte: new Date() }
            },
            orderBy: { runAt: "asc" }
          });

          if (!nextJob) return null;

          return await tx.queueJob.update({
            where: { id: nextJob.id },
            data: {
              status: "processing",
              attempts: { increment: 1 }
            }
          });
        });

        if (!job) break;

        activeJobs++;

        (async (currentJob) => {
          try {
            const parsedPayload = JSON.parse(currentJob.payload);
            await processor(parsedPayload);
            
            await db.queueJob.update({
              where: { id: currentJob.id },
              data: { status: "completed" }
            });
          } catch (error: any) {
            console.error(`Queue [${queueName}] Job ${currentJob.id} failed:`, error);
            
            const isLastAttempt = currentJob.attempts >= currentJob.maxAttempts;
            const nextRun = new Date(Date.now() + calculateBackoff(currentJob.attempts));

            await db.queueJob.update({
              where: { id: currentJob.id },
              data: {
                status: isLastAttempt ? "failed" : "pending",
                errorDetail: error.message || String(error),
                runAt: isLastAttempt ? currentJob.runAt : nextRun
              }
            });
          } finally {
            activeJobs--;
          }
        })(job);
      }
    } catch (err) {
      console.error(`Queue [${queueName}] poll failed:`, err);
    } finally {
      isPolling = false;
    }
  };

  const timer = setInterval(poll, intervalMs);
  return () => clearInterval(timer);
}


// -------------------------------------------------------------
// Background Worker Processors
// -------------------------------------------------------------
const STATE_VALUES: Record<string, number> = {
  queued: 0, sent: 1, delivered: 2, failed: 2, opened: 3, clicked: 4, converted: 5
};

let workersInitialized = false;

export function initializeQueueWorkers() {
  if (workersInitialized) return;
  workersInitialized = true;

  console.log("🚀 Initializing CRM Background Queue Workers...");

  // 1. Campaign Send Worker
  startWorker("campaign-send", async (payload: { campaignId: string; hostUrl: string }) => {
    const { campaignId, hostUrl } = payload;

    const campaign = await db.campaign.findUnique({
      where: { id: campaignId },
      include: { segment: true }
    });

    if (!campaign) throw new Error("Campaign not found");

    const matchingCustomers = await evaluateSegment(db, campaign.segment.query);
    if (matchingCustomers.length === 0) {
      await db.campaign.update({
        where: { id: campaignId },
        data: { status: "completed" }
      });
      return;
    }

    await db.communicationLog.deleteMany({
      where: { campaignId: campaign.id }
    });

    const logsData = matchingCustomers.map((customer) => {
      const personalizedMsg = personalizeMessage(campaign.messageTemplate, customer);
      const recipient = campaign.channel.toLowerCase() === "email" ? customer.email : customer.phone;

      return {
        id: randomUUID(),
        campaignId: campaign.id,
        customerId: customer.customerId,
        recipient,
        channel: campaign.channel,
        message: personalizedMsg,
        status: "queued"
      };
    });

    // Bulk insert logs in a single query
    await db.communicationLog.createMany({
      data: logsData
    });

    await db.campaign.update({
      where: { id: campaignId },
      data: { status: "sending" }
    });

    // Send HTTP POST to Simulator Gateway API
    const channelSendUrl = `${hostUrl}/api/channel/send`;
    const gatewayResponse = await fetch(channelSendUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        communications: logsData.map((log) => ({
          id: log.id,
          recipient: log.recipient,
          message: log.message,
          channel: log.channel
        }))
      })
    });

    if (!gatewayResponse.ok) {
      throw new Error(`Channel service gateway returned status ${gatewayResponse.status}`);
    }

    await db.simulatorLog.create({
      data: {
        level: "info",
        message: `Queue Worker: Dispatched campaign "${campaign.name}" (${logsData.length} messages) to Channel Service.`
      }
    });
  }, 1000, 2);

  // 2. Webhook Callback Worker (Resolves state regressions & orders)
  startWorker("webhook-callbacks", async (payload: { communicationId: string; status: string; errorDetail?: string | null }) => {
    const { communicationId, status, errorDetail } = payload;

    const log = await db.communicationLog.findUnique({
      where: { id: communicationId },
      include: { campaign: true, customer: true }
    });

    if (!log) throw new Error("Log record not found");

    const currentVal = STATE_VALUES[log.status] ?? 0;
    const newVal = STATE_VALUES[status] ?? 0;

    // Reject out-of-order state regression
    if (newVal <= currentVal && log.status !== "queued") {
      console.log(`[Queue Worker] Ignored state regression on ${communicationId} (${log.status} -> ${status})`);
      return;
    }

    const statsUpdate: Record<string, any> = {};

    if (status === "sent" && log.status === "queued") {
      statsUpdate.sentCount = { increment: 1 };
    } else if (status === "delivered" && currentVal < 2) {
      statsUpdate.deliveredCount = { increment: 1 };
      if (log.status === "queued") statsUpdate.sentCount = { increment: 1 };
    } else if (status === "opened" && currentVal < 3) {
      statsUpdate.openedCount = { increment: 1 };
      if (currentVal < 2) statsUpdate.deliveredCount = { increment: 1 };
      if (log.status === "queued") statsUpdate.sentCount = { increment: 1 };
    } else if (status === "clicked" && currentVal < 4) {
      statsUpdate.clickedCount = { increment: 1 };
      if (currentVal < 3) statsUpdate.openedCount = { increment: 1 };
      if (currentVal < 2) statsUpdate.deliveredCount = { increment: 1 };
      if (log.status === "queued") statsUpdate.sentCount = { increment: 1 };
    } else if (status === "converted" && currentVal < 5) {
      statsUpdate.conversionCount = { increment: 1 };
      if (currentVal < 4) statsUpdate.clickedCount = { increment: 1 };
      if (currentVal < 3) statsUpdate.openedCount = { increment: 1 };
      if (currentVal < 2) statsUpdate.deliveredCount = { increment: 1 };
      if (log.status === "queued") statsUpdate.sentCount = { increment: 1 };

      // Simulate completed Order based on demographic catalog pairing
      const category = log.customer.preferredCategory || "Coffee";

      const menu = PRODUCT_CATALOG[category] || PRODUCT_CATALOG.Coffee;
      const purchaseProduct = menu[Math.floor(Math.random() * menu.length)];
      
      const order = await db.order.create({
        data: {
          orderId: `ORD_SIM_${Math.floor(100000 + Math.random() * 900000)}`,
          customerId: log.customerId,
          product: purchaseProduct.name,
          category: category,
          amount: purchaseProduct.price,
          purchaseDate: new Date()
        }
      });

      statsUpdate.revenue = { increment: purchaseProduct.price };

      // Update customer stats directly in DB
      await db.customer.update({
        where: { customerId: log.customerId },
        data: {
          totalOrders: { increment: 1 },
          totalSpend: { increment: purchaseProduct.price },
          lastPurchaseDate: new Date()
        }
      });

      await db.simulatorLog.create({
        data: {
          level: "success",
          message: `Queue Callback Processor: Converted ${log.customer.name}. Registered Order ${order.orderId} for ₹${purchaseProduct.price}.`
        }
      });
    }

    // Run updates in SQLite transaction
    await db.$transaction(async (tx) => {
      await tx.communicationLog.update({
        where: { id: communicationId },
        data: {
          status,
          errorDetail: errorDetail || null
        }
      });

      if (Object.keys(statsUpdate).length > 0) {
        await tx.campaign.update({
          where: { id: log.campaignId },
          data: statsUpdate
        });
      }
    });
  }, 500, 10); // high concurrency (10 parallel tasks)

  // 3. Journey Step Worker
  startWorker("journey-step", async (payload: { enrollmentId: string; customSteps?: any[]; currentStepIdx?: number }) => {
    const { enrollmentId, customSteps, currentStepIdx } = payload;
    const { executeStep } = await import("./journeyEngine");
    await executeStep(enrollmentId, customSteps, currentStepIdx);
  }, 500, 10);
}

// Automatically initialize workers when the module is loaded on server side
if (typeof window === "undefined") {
  initializeQueueWorkers();
}

