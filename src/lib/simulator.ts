import { db } from "./db";
import { randomUUID } from "crypto";

// State transition probabilities per channel (WhatsApp, SMS, Email, RCS)
const CHANNEL_PROBABILITIES: Record<string, {
  deliveryRate: number; // sent -> delivered
  openRate: number;     // delivered -> opened
  clickRate: number;    // opened -> clicked
  conversionRate: number; // clicked -> converted
}> = {
  whatsapp: {
    deliveryRate: 0.96, // 96% delivered
    openRate: 0.88,     // 88% opened
    clickRate: 0.45,    // 45% clicked
    conversionRate: 0.22 // 22% converted
  },
  sms: {
    deliveryRate: 0.92,
    openRate: 0.75,
    clickRate: 0.22,
    conversionRate: 0.15
  },
  email: {
    deliveryRate: 0.98,
    openRate: 0.45,
    clickRate: 0.18,
    conversionRate: 0.12
  },
  rcs: {
    deliveryRate: 0.90,
    openRate: 0.80,
    clickRate: 0.32,
    conversionRate: 0.18
  }
};

// Sleep helper
const sleep = (ms: number) => {
  const isServerless = process.env.VERCEL === "1";
  const delay = isServerless ? 5 : ms;
  return new Promise((resolve) => setTimeout(resolve, delay));
};

// Helper to write to simulator console logs
async function logSim(level: "info" | "success" | "warn" | "error", message: string, meta?: any) {
  try {
    await db.simulatorLog.create({
      data: {
        level,
        message,
        meta: meta ? JSON.stringify(meta) : null
      }
    });
  } catch (err) {
    console.error("Failed to write simulator log:", err);
  }
}

// Call callback API with retry logic
async function fireCallbackWithRetry(hostUrl: string, payload: {
  communicationId: string;
  status: string;
  timestamp: string;
  errorDetail?: string;
}, retries = 3, delayMs = 1000): Promise<boolean> {
  const isServerless = process.env.VERCEL === "1";
  if (isServerless) {
    try {
      const { addJob } = await import("./queue");
      await addJob("webhook-callbacks", {
        communicationId: payload.communicationId,
        status: payload.status,
        errorDetail: payload.errorDetail
      }, 0, false);
      return true;
    } catch (err: any) {
      await logSim("error", `Inline webhook callback error: ${err.message}`, { payload });
      return false;
    }
  }

  const url = `${hostUrl}/api/crm/callback`;
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      
      if (response.ok) {
        return true;
      }
      
      const text = await response.text();
      await logSim("warn", `Webhook callback attempt ${attempt} failed with status ${response.status}: ${text.slice(0, 100)}`, { payload });
    } catch (error: any) {
      await logSim("warn", `Webhook callback attempt ${attempt} network error: ${error.message}`, { payload });
    }
    
    if (attempt < retries) {
      await sleep(delayMs * attempt); // exponential backoff
    }
  }
  
  await logSim("error", `Webhook callback failed after ${retries} attempts. Communication ID: ${payload.communicationId}`, { payload });
  return false;
}

export async function runSimulation(
  hostUrl: string,
  communicationId: string,
  channel: string,
  recipient: string
) {
  await runSimulationBulk(hostUrl, [{ id: communicationId, channel, recipient }]);
}

// -------------------------------------------------------------
// Product Catalog & Smart Recommendation Engine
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

export async function runSimulationBulk(
  hostUrl: string,
  communications: Array<{ id: string; channel: string; recipient: string }>
) {
  if (communications.length === 0) return;

  const communicationIds = communications.map((c) => c.id);

  // 1. Fetch communication logs and campaign details
  const commLogs = await db.communicationLog.findMany({
    where: { id: { in: communicationIds } },
    include: { customer: true }
  });

  if (commLogs.length === 0) return;

  const logsMap = new Map(commLogs.map((l) => [l.id, l]));

  // Get campaign template (assuming all communications belong to the same campaign in a batch)
  let campaignId = commLogs[0].campaignId;
  let campaignTemplate = "";
  if (campaignId) {
    const campaign = await db.campaign.findUnique({
      where: { id: campaignId }
    });
    campaignTemplate = (campaign?.messageTemplate || "").toLowerCase();
  }

  // 2. Query fatigue counts in a single query
  const customerIds = commLogs.map((l) => l.customerId);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const recentComms = await db.communicationLog.groupBy({
    by: ["customerId"],
    where: {
      customerId: { in: customerIds },
      channel: "whatsapp",
      createdAt: { gte: thirtyDaysAgo }
    },
    _count: { id: true }
  });
  const recentCommsMap = new Map(recentComms.map((r) => [r.customerId, r._count.id]));

  const jobsToInsert: any[] = [];
  const nowMs = Date.now();
  const totalStaggerDurationMs = Math.min(60000, communications.length * 80);
  const staggerInterval = communications.length > 1 ? totalStaggerDurationMs / (communications.length - 1) : 0;

  // 3. Process each message to generate delayed simulation jobs
  for (let i = 0; i < communications.length; i++) {
    const comm = communications[i];
    const commLog = logsMap.get(comm.id);
    if (!commLog) continue;

    const baseOffset = i * staggerInterval + Math.random() * Math.min(staggerInterval, 500);
    const shopperNowMs = nowMs + baseOffset;

    const cName = comm.channel.toLowerCase();
    const baseProbs = CHANNEL_PROBABILITIES[cName] || CHANNEL_PROBABILITIES.sms;
    const probs = { ...baseProbs };

    // Apply copy appeal and fatigue adjustments
    const msgText = (commLog.message || "").toLowerCase();
    const combinedText = `${msgText} ${campaignTemplate}`;

    const recentCommsCount = recentCommsMap.get(commLog.customerId) || 0;

    if (cName === "whatsapp" && recentCommsCount >= 6) {
      probs.openRate = Math.max(0.1, probs.openRate * 0.25);
      probs.clickRate = Math.max(0.05, probs.clickRate * 0.25);
      probs.conversionRate = Math.max(0.01, probs.conversionRate * 0.25);
    }

    if (
      combinedText.includes("100%") ||
      combinedText.includes("free") ||
      combinedText.includes("voucher") ||
      combinedText.includes("gift")
    ) {
      probs.openRate = Math.min(1.0, probs.openRate * 2.0 + 0.2);
      probs.clickRate = Math.min(1.0, probs.clickRate * 2.5 + 0.3);
      probs.conversionRate = 0.95;
    } else if (
      combinedText.includes("discount") ||
      combinedText.includes("offer") ||
      combinedText.includes("sale") ||
      combinedText.includes("promo") ||
      combinedText.includes("off") ||
      combinedText.includes("code")
    ) {
      probs.openRate = Math.min(1.0, probs.openRate * 1.5 + 0.1);
      probs.clickRate = Math.min(1.0, probs.clickRate * 1.8 + 0.15);
      probs.conversionRate = Math.min(1.0, probs.conversionRate * 2.0 + 0.2);
    }

    // Roll final status
    let finalStatus = "sent";

    const isDelivered = Math.random() < probs.deliveryRate;
    if (!isDelivered) {
      finalStatus = "failed";
    } else {
      const isOpened = Math.random() < probs.openRate;
      if (!isOpened) {
        finalStatus = "delivered";
      } else {
        const isClicked = Math.random() < probs.clickRate;
        if (!isClicked) {
          finalStatus = "opened";
        } else {
          const isConverted = Math.random() < probs.conversionRate;
          if (!isConverted) {
            finalStatus = "clicked";
          } else {
            finalStatus = "converted";
          }
        }
      }
    }

    // Generate delayed queue jobs representing the lifecycle stages
    const pushJob = (status: string, runAt: Date, errorDetail?: string | null) => {
      jobsToInsert.push({
        id: randomUUID(),
        queueName: "webhook-callbacks",
        payload: JSON.stringify({
          communicationId: comm.id,
          campaignId: campaignId || "",
          status,
          errorDetail
        }),
        status: "pending",
        attempts: 0,
        maxAttempts: 5,
        runAt,
        createdAt: new Date(),
        updatedAt: new Date()
      });
    };

    // Stage 1: Sent (immediate within 0-1s of shopper's start)
    const tSent = new Date(shopperNowMs + 200 + Math.random() * 800);
    pushJob("sent", tSent);

    if (finalStatus === "failed") {
      // Stage 2: Failed (1-3s of shopper's start)
      const tFailed = new Date(shopperNowMs + 1000 + Math.random() * 2000);
      pushJob("failed", tFailed, "Carrier connection timed out or address rejected.");
    } else if (finalStatus !== "sent") {
      // Stage 2: Delivered (1-4s of shopper's start)
      const tDelivered = new Date(shopperNowMs + 1000 + Math.random() * 3000);
      pushJob("delivered", tDelivered);

      if (finalStatus !== "delivered") {
        // Stage 3: Opened (3-8s of shopper's start)
        const tOpened = new Date(shopperNowMs + 3000 + Math.random() * 5000);
        pushJob("opened", tOpened);

        if (finalStatus !== "opened") {
          // Stage 4: Clicked (6-14s of shopper's start)
          const tClicked = new Date(shopperNowMs + 6000 + Math.random() * 8000);
          pushJob("clicked", tClicked);

          if (finalStatus === "converted") {
            // Stage 5: Converted (10-25s of shopper's start)
            const tConverted = new Date(shopperNowMs + 10000 + Math.random() * 15000);
            pushJob("converted", tConverted);
          }
        }
      }
    }
  }

  // 4. Bulk insert all simulation jobs in a single query
  if (jobsToInsert.length > 0) {
    await db.queueJob.createMany({
      data: jobsToInsert
    });
  }

  // Log to simulator console that jobs are enqueued for execution
  await db.simulatorLog.create({
    data: {
      level: "info",
      message: `Simulator Engine: Enqueued ${jobsToInsert.length} status lifecycle jobs to process over the next 30 seconds.`
    }
  });
}
