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

const STATE_VALUES: Record<string, number> = {
  queued: 0, sent: 1, delivered: 2, failed: 2, opened: 3, clicked: 4, converted: 5
};

async function processWebhookCallbacksBatch(jobs: any[]) {
  if (jobs.length === 0) return;

  const lockedJobs = await db.$transaction(async (tx) => {
    const currentJobs = await tx.queueJob.findMany({
      where: { id: { in: jobs.map((j) => j.id) }, status: "pending" }
    });
    if (currentJobs.length === 0) return [];

    const ids = currentJobs.map((j) => j.id);
    await tx.queueJob.updateMany({
      where: { id: { in: ids } },
      data: {
        status: "processing",
        attempts: { increment: 1 }
      }
    });
    return currentJobs;
  });

  if (lockedJobs.length === 0) return;

  const parsedJobs = lockedJobs
    .map((j) => {
      try {
        return { job: j, payload: JSON.parse(j.payload) };
      } catch (_) {
        return null;
      }
    })
    .filter(Boolean) as Array<{
      job: any;
      payload: { communicationId: string; campaignId: string; status: string; errorDetail?: string | null };
    }>;

  const commIds = parsedJobs.map((pj) => pj.payload.communicationId);
  const commLogs = await db.communicationLog.findMany({
    where: { id: { in: commIds } },
    include: { customer: true }
  });
  const logsMap = new Map(commLogs.map((l) => [l.id, l]));

  // Aggregators
  const campaignUpdates = new Map<string, {
    sentCount: number;
    deliveredCount: number;
    openedCount: number;
    clickedCount: number;
    conversionCount: number;
    revenue: number;
  }>();

  const logsToUpdateByStatus = new Map<string, string[]>();
  const logsToUpdateFailed = new Map<string, string[]>();
  const ordersToCreate: any[] = [];
  const customersToUpdate = new Map<string, { ordersIncrement: number; spendIncrement: number }>();
  const simulatorLogsToCreate: any[] = [];

  for (const pj of parsedJobs) {
    const { communicationId, status, errorDetail, campaignId } = pj.payload;
    const log = logsMap.get(communicationId);
    if (!log) continue;

    const currentVal = STATE_VALUES[log.status] ?? 0;
    const newVal = STATE_VALUES[status] ?? 0;

    if (newVal <= currentVal && log.status !== "queued") {
      continue;
    }

    if (campaignId && !campaignUpdates.has(campaignId)) {
      campaignUpdates.set(campaignId, {
        sentCount: 0,
        deliveredCount: 0,
        openedCount: 0,
        clickedCount: 0,
        conversionCount: 0,
        revenue: 0
      });
    }
    const cUpdate = campaignId ? campaignUpdates.get(campaignId)! : null;

    if (status === "sent" && log.status === "queued") {
      if (cUpdate) cUpdate.sentCount += 1;
      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "info",
        message: `Channel Service: Ingested job for ${log.recipient} via ${log.channel.toUpperCase()}`,
        meta: JSON.stringify({ communicationId })
      });
      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "info",
        message: `Channel Service: Dispatched/Sent message to ${log.recipient}`,
        meta: JSON.stringify({ communicationId })
      });
    } else if (status === "failed") {
      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "warn",
        message: `Channel Service: Failed to deliver to ${log.recipient} (Provider rejection)`,
        meta: JSON.stringify({ communicationId })
      });
    } else if (status === "delivered" && currentVal < 2) {
      if (cUpdate) {
        cUpdate.deliveredCount += 1;
        if (log.status === "queued") cUpdate.sentCount += 1;
      }
      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "info",
        message: `Channel Service: Delivered message to ${log.recipient}`,
        meta: JSON.stringify({ communicationId })
      });
    } else if (status === "opened" && currentVal < 3) {
      if (cUpdate) {
        cUpdate.openedCount += 1;
        if (currentVal < 2) cUpdate.deliveredCount += 1;
        if (log.status === "queued") cUpdate.sentCount += 1;
      }
      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "success",
        message: `Channel Service: User ${log.recipient} opened/read message`,
        meta: JSON.stringify({ communicationId })
      });
    } else if (status === "clicked" && currentVal < 4) {
      if (cUpdate) {
        cUpdate.clickedCount += 1;
        if (currentVal < 3) cUpdate.openedCount += 1;
        if (currentVal < 2) cUpdate.deliveredCount += 1;
        if (log.status === "queued") cUpdate.sentCount += 1;
      }
      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "success",
        message: `Channel Service: User ${log.recipient} clicked link in message`,
        meta: JSON.stringify({ communicationId })
      });
    } else if (status === "converted" && currentVal < 5) {
      if (cUpdate) {
        cUpdate.conversionCount += 1;
        if (currentVal < 4) cUpdate.clickedCount += 1;
        if (currentVal < 3) cUpdate.openedCount += 1;
        if (currentVal < 2) cUpdate.deliveredCount += 1;
        if (log.status === "queued") cUpdate.sentCount += 1;
      }

      const category = log.customer.preferredCategory || "Coffee";
      const menu = PRODUCT_CATALOG[category] || PRODUCT_CATALOG.Coffee;
      const purchaseProduct = menu[Math.floor(Math.random() * menu.length)];
      const orderId = `ORD_SIM_${Math.floor(100000 + Math.random() * 900000)}_${randomUUID().slice(0, 8)}`;

      ordersToCreate.push({
        orderId,
        customerId: log.customerId,
        product: purchaseProduct.name,
        category: category,
        amount: purchaseProduct.price,
        purchaseDate: new Date()
      });

      if (cUpdate) cUpdate.revenue += purchaseProduct.price;

      if (!customersToUpdate.has(log.customerId)) {
        customersToUpdate.set(log.customerId, { ordersIncrement: 0, spendIncrement: 0 });
      }
      const custUpdate = customersToUpdate.get(log.customerId)!;
      custUpdate.ordersIncrement += 1;
      custUpdate.spendIncrement += purchaseProduct.price;

      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "success",
        message: `Channel Service: Conversion! User ${log.recipient} completed a purchase after campaign message. Registered Order ${orderId} for ₹${purchaseProduct.price}.`,
        meta: JSON.stringify({ communicationId })
      });

      simulatorLogsToCreate.push({
        id: randomUUID(),
        level: "success",
        message: `Queue Callback Processor: Converted ${log.customer.name}. Registered Order ${orderId} for ₹${purchaseProduct.price}.`
      });
    }

    if (status === "failed") {
      const errKey = errorDetail || "Unknown failure";
      if (!logsToUpdateFailed.has(errKey)) {
        logsToUpdateFailed.set(errKey, []);
      }
      logsToUpdateFailed.get(errKey)!.push(communicationId);
    } else {
      if (!logsToUpdateByStatus.has(status)) {
        logsToUpdateByStatus.set(status, []);
      }
      logsToUpdateByStatus.get(status)!.push(communicationId);
    }
  }

  await db.$transaction(async (tx) => {
    for (const [status, ids] of logsToUpdateByStatus.entries()) {
      await tx.communicationLog.updateMany({
        where: { id: { in: ids } },
        data: { status, errorDetail: null }
      });
    }

    for (const [errDetail, ids] of logsToUpdateFailed.entries()) {
      await tx.communicationLog.updateMany({
        where: { id: { in: ids } },
        data: { status: "failed", errorDetail: errDetail }
      });
    }

    for (const [campaignId, updates] of campaignUpdates.entries()) {
      await tx.campaign.update({
        where: { id: campaignId },
        data: {
          sentCount: { increment: updates.sentCount },
          deliveredCount: { increment: updates.deliveredCount },
          openedCount: { increment: updates.openedCount },
          clickedCount: { increment: updates.clickedCount },
          conversionCount: { increment: updates.conversionCount },
          revenue: { increment: updates.revenue }
        }
      });
    }

    if (ordersToCreate.length > 0) {
      await tx.order.createMany({
        data: ordersToCreate
      });
    }

    if (customersToUpdate.size > 0) {
      for (const [customerId, updates] of customersToUpdate.entries()) {
        await tx.customer.update({
          where: { customerId },
          data: {
            totalOrders: { increment: updates.ordersIncrement },
            totalSpend: { increment: updates.spendIncrement },
            lastPurchaseDate: new Date()
          }
        });
      }
    }

    if (simulatorLogsToCreate.length > 0) {
      await tx.simulatorLog.createMany({
        data: simulatorLogsToCreate
      });
    }

    await tx.queueJob.updateMany({
      where: { id: { in: lockedJobs.map((j) => j.id) } },
      data: { status: "completed" }
    });
  });

  const campaignIds = Array.from(new Set(parsedJobs.map((pj) => pj.payload.campaignId)));
  for (const cid of campaignIds) {
    if (!cid) continue;
    const remainingJobs = await db.queueJob.count({
      where: {
        queueName: "webhook-callbacks",
        status: "pending",
        payload: { contains: cid }
      }
    });

    if (remainingJobs === 0) {
      await db.campaign.update({
        where: { id: cid },
        data: { status: "completed" }
      });
      console.log(`[Queue] Campaign ${cid} fully completed simulation.`);
    }
  }
}

export async function processQueueJobsInline(maxJobs = 1000) {
  console.log(`[Queue] Running processQueueJobsInline (limit: ${maxJobs})...`);
  
  let jobsProcessed = 0;
  let processedAny = true;
  
  while (processedAny && jobsProcessed < maxJobs) {
    processedAny = false;
    
    const pendingJobs = await db.queueJob.findMany({
      where: {
        status: "pending",
        runAt: { lte: new Date() }
      },
      orderBy: { runAt: "asc" },
      take: maxJobs - jobsProcessed
    });

    const callbackJobs = pendingJobs.filter((j) => j.queueName === "webhook-callbacks");
    const otherJobs = pendingJobs.filter((j) => j.queueName !== "webhook-callbacks");

    if (callbackJobs.length > 0) {
      try {
        await processWebhookCallbacksBatch(callbackJobs);
        jobsProcessed += callbackJobs.length;
        processedAny = true;
      } catch (err) {
        console.error("[Queue] Failed to process webhook callbacks batch:", err);
      }
    }
    
    for (const job of otherJobs) {
      if (jobsProcessed >= maxJobs) break;
      
      const processor = PROCESSORS[job.queueName];
      if (!processor) {
        console.warn(`[Queue] No processor registered for queue: ${job.queueName}`);
        continue;
      }
      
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
        // 1. Fast, non-transactional read check first
        const nextJob = await db.queueJob.findFirst({
          where: {
            queueName,
            status: "pending",
            runAt: { lte: new Date() }
          },
          orderBy: { runAt: "asc" }
        });

        if (!nextJob) break;

        // 2. Only start transaction to lock the job if a job is found
        const job = await db.$transaction(async (tx) => {
          const current = await tx.queueJob.findUnique({
            where: { id: nextJob.id }
          });
          if (!current || current.status !== "pending") return null;

          return await tx.queueJob.update({
            where: { id: nextJob.id },
            data: {
              status: "processing",
              attempts: { increment: 1 }
            }
          });
        });

        if (!job) continue;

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
            setTimeout(poll, 10);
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
      await db.simulatorLog.create({
        data: {
          level: "info",
          message: `Channel Service: Ingested job for ${log.recipient} via ${log.channel.toUpperCase()}`,
          meta: JSON.stringify({ communicationId })
        }
      });
      await db.simulatorLog.create({
        data: {
          level: "info",
          message: `Channel Service: Dispatched/Sent message to ${log.recipient}`,
          meta: JSON.stringify({ communicationId })
        }
      });
    } else if (status === "failed") {
      await db.simulatorLog.create({
        data: {
          level: "warn",
          message: `Channel Service: Failed to deliver to ${log.recipient} (Provider rejection)`,
          meta: JSON.stringify({ communicationId })
        }
      });
    } else if (status === "delivered" && currentVal < 2) {
      statsUpdate.deliveredCount = { increment: 1 };
      if (log.status === "queued") statsUpdate.sentCount = { increment: 1 };
      await db.simulatorLog.create({
        data: {
          level: "info",
          message: `Channel Service: Delivered message to ${log.recipient}`,
          meta: JSON.stringify({ communicationId })
        }
      });
    } else if (status === "opened" && currentVal < 3) {
      statsUpdate.openedCount = { increment: 1 };
      if (currentVal < 2) statsUpdate.deliveredCount = { increment: 1 };
      if (log.status === "queued") statsUpdate.sentCount = { increment: 1 };
      await db.simulatorLog.create({
        data: {
          level: "success",
          message: `Channel Service: User ${log.recipient} opened/read message`,
          meta: JSON.stringify({ communicationId })
        }
      });
    } else if (status === "clicked" && currentVal < 4) {
      statsUpdate.clickedCount = { increment: 1 };
      if (currentVal < 3) statsUpdate.openedCount = { increment: 1 };
      if (currentVal < 2) statsUpdate.deliveredCount = { increment: 1 };
      if (log.status === "queued") statsUpdate.sentCount = { increment: 1 };
      await db.simulatorLog.create({
        data: {
          level: "success",
          message: `Channel Service: User ${log.recipient} clicked link in message`,
          meta: JSON.stringify({ communicationId })
        }
      });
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
      
      const orderId = `ORD_SIM_${Math.floor(100000 + Math.random() * 900000)}_${randomUUID().slice(0, 8)}`;
      const order = await db.order.create({
        data: {
          orderId,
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
          message: `Channel Service: Conversion! User ${log.recipient} completed a purchase after campaign message. Registered Order ${order.orderId} for ₹${purchaseProduct.price}.`,
          meta: JSON.stringify({ communicationId })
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

    // Automatically transition campaign to completed once all callback jobs finish
    const remainingJobs = await db.queueJob.count({
      where: {
        queueName: "webhook-callbacks",
        status: "pending",
        payload: { contains: log.campaignId }
      }
    });

    if (remainingJobs === 0) {
      await db.campaign.update({
        where: { id: log.campaignId },
        data: { status: "completed" }
      });
    }
  }, 500, 10); // high concurrency (10 parallel tasks)

  // 3. Journey Step Worker
  startWorker("journey-step", async (payload: { enrollmentId: string; customSteps?: any[]; currentStepIdx?: number }) => {
    const { enrollmentId, customSteps, currentStepIdx } = payload;
    const { executeStep } = await import("./journeyEngine");
    await executeStep(enrollmentId, customSteps, currentStepIdx);
  }, 500, 10);
}

// Automatically initialize workers when the module is loaded on server side
const isTestEnv = typeof process !== "undefined" && (process.env.IS_TEST === "true" || process.env.NODE_ENV === "test");
if (typeof window === "undefined" && !isTestEnv) {
  initializeQueueWorkers();
}

