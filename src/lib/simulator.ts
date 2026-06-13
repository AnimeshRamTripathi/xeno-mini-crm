import { db } from "./db";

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
  const cName = channel.toLowerCase();
  const baseProbs = CHANNEL_PROBABILITIES[cName] || CHANNEL_PROBABILITIES.sms;
  const probs = { ...baseProbs };

  // Fetch campaign and message details to adjust probabilities dynamically based on copy appeal and fatigue
  try {
    const commLog = await db.communicationLog.findUnique({
      where: { id: communicationId },
      include: { campaign: true }
    });

    if (commLog) {
      const msgText = (commLog.message || "").toLowerCase();
      const templateText = (commLog.campaign?.messageTemplate || "").toLowerCase();
      const combinedText = `${msgText} ${templateText}`;

      // 1. WhatsApp fatigue check for this specific customer
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const recentCommsCount = await db.communicationLog.count({
        where: {
          customerId: commLog.customerId,
          channel: "whatsapp",
          createdAt: { gte: thirtyDaysAgo }
        }
      });

      if (cName === "whatsapp" && recentCommsCount >= 6) {
        probs.openRate = Math.max(0.1, probs.openRate * 0.25);
        probs.clickRate = Math.max(0.05, probs.clickRate * 0.25);
        probs.conversionRate = Math.max(0.01, probs.conversionRate * 0.25);
        await logSim("warn", `Channel Service: WhatsApp Fatigue detected for customer ${recipient} (${recentCommsCount} logs in 30d). Reduced open/click probabilities by 75%.`, { communicationId });
      }

      // 2. High Appeal keywords (e.g. "100%", "free", "voucher", "gift", "100% off")
      if (
        combinedText.includes("100%") || 
        combinedText.includes("free") || 
        combinedText.includes("voucher") || 
        combinedText.includes("gift")
      ) {
        probs.openRate = Math.min(1.0, probs.openRate * 2.0 + 0.2);
        probs.clickRate = Math.min(1.0, probs.clickRate * 2.5 + 0.3);
        probs.conversionRate = 0.95; // 95% conversion for freebies/100% discount
      }
      // 3. Medium Appeal keywords (e.g. "discount", "offer", "sale", "promo", "off", "code")
      else if (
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
    }
  } catch (err) {
    console.error("Simulator: failed to query communication log for dynamic rates:", err);
  }

  await logSim("info", `Channel Service: Ingested job for ${recipient} via ${channel.toUpperCase()}`, { communicationId });

  const isServerless = process.env.VERCEL === "1";
  if (isServerless) {
    // 1. Roll the dice to determine the final state in one go
    let finalStatus = "sent";
    let errorDetail: string | undefined = undefined;

    const isDelivered = Math.random() < probs.deliveryRate;
    if (!isDelivered) {
      finalStatus = "failed";
      errorDetail = "Carrier connection timed out or address rejected.";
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

    // Write simulator logs for the step-by-step lifecycle in one go
    await logSim("info", `Channel Service: Dispatched/Sent message to ${recipient}`, { communicationId });
    if (!isDelivered) {
      await logSim("warn", `Channel Service: Failed to deliver to ${recipient} (Provider rejection)`, { communicationId });
    } else {
      await logSim("info", `Channel Service: Delivered message to ${recipient}`, { communicationId });
      if (finalStatus !== "delivered") {
        await logSim("success", `Channel Service: User ${recipient} opened/read message`, { communicationId });
        if (finalStatus !== "opened") {
          await logSim("success", `Channel Service: User ${recipient} clicked link in message`, { communicationId });
          if (finalStatus === "converted") {
            await logSim("success", `Channel Service: Conversion! User ${recipient} completed a purchase after campaign message.`, { communicationId });
          }
        }
      }
    }

    // Call fireCallbackWithRetry once with the final status!
    await fireCallbackWithRetry(hostUrl, {
      communicationId,
      status: finalStatus,
      timestamp: new Date().toISOString(),
      errorDetail
    });

    return;
  }

  // 1. Immediately transition to 'sent'
  await sleep(150); // slight network lag simulation
  let ok = await fireCallbackWithRetry(hostUrl, {
    communicationId,
    status: "sent",
    timestamp: new Date().toISOString()
  });
  if (!ok) return; // if callback fails, halt simulator tracking

  // 2. Deliver or Fail (Delay 1 to 3 seconds)
  await sleep(1000 + Math.random() * 2000);
  const isDelivered = Math.random() < probs.deliveryRate;
  
  if (!isDelivered) {
    await logSim("warn", `Channel Service: Failed to deliver to ${recipient} (Provider rejection)`, { communicationId });
    await fireCallbackWithRetry(hostUrl, {
      communicationId,
      status: "failed",
      timestamp: new Date().toISOString(),
      errorDetail: "Carrier connection timed out or address rejected."
    });
    return; // Stop lifecycle
  }

  // Delivered successfully
  await logSim("info", `Channel Service: Delivered message to ${recipient}`, { communicationId });
  ok = await fireCallbackWithRetry(hostUrl, {
    communicationId,
    status: "delivered",
    timestamp: new Date().toISOString()
  });
  if (!ok) return;

  // 3. Open (Delay 2 to 5 seconds)
  await sleep(2000 + Math.random() * 3000);
  const isOpened = Math.random() < probs.openRate;
  if (!isOpened) {
    await logSim("info", `Channel Service: Message delivered to ${recipient} but not read.`, { communicationId });
    return; // End of lifecycle (still marked as delivered in CRM)
  }

  // Opened / Read
  await logSim("success", `Channel Service: User ${recipient} opened/read message`, { communicationId });
  ok = await fireCallbackWithRetry(hostUrl, {
    communicationId,
    status: "opened", // CRM handles 'opened' or 'read'
    timestamp: new Date().toISOString()
  });
  if (!ok) return;

  // 4. Click (Delay 3 to 8 seconds)
  await sleep(3000 + Math.random() * 5000);
  const isClicked = Math.random() < probs.clickRate;
  if (!isClicked) {
    await logSim("info", `Channel Service: User ${recipient} read message, did not click.`, { communicationId });
    return; // End of lifecycle
  }

  // Clicked
  await logSim("success", `Channel Service: User ${recipient} clicked link in message`, { communicationId });
  ok = await fireCallbackWithRetry(hostUrl, {
    communicationId,
    status: "clicked",
    timestamp: new Date().toISOString()
  });
  if (!ok) return;

  // 5. Convert (Delay 4 to 10 seconds)
  await sleep(4000 + Math.random() * 6000);
  const isConverted = Math.random() < probs.conversionRate;
  if (!isConverted) {
    await logSim("info", `Channel Service: User ${recipient} clicked but did not purchase.`, { communicationId });
    return; // End of lifecycle
  }

  // Converted (Simulating purchase webhook)
  await logSim("success", `Channel Service: Conversion! User ${recipient} completed a purchase after campaign message.`, { communicationId });
  await fireCallbackWithRetry(hostUrl, {
    communicationId,
    status: "converted",
    timestamp: new Date().toISOString()
  });
}
