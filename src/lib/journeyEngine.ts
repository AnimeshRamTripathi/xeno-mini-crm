import { db } from "./db";
import { runSimulation } from "./simulator";
import { randomUUID } from "crypto";

const globalForCampaignLocks = (globalThis as any)._campaignLocks || ((globalThis as any)._campaignLocks = {});

export interface JourneyStep {
  id: string;
  type: "message" | "delay" | "condition";
  // For type = 'message'
  channel?: string;
  messageTemplate?: string;
  // For type = 'delay'
  durationSeconds?: number;
  // For type = 'condition'
  rule?: "ordered_since_start";
  yes?: JourneyStep[];
  no?: JourneyStep[];
}

// Sleep helper
const sleep = (ms: number) => {
  const isServerless = process.env.VERCEL === "1";
  const delay = isServerless ? 5 : ms;
  return new Promise(resolve => setTimeout(resolve, delay));
};

async function logSim(message: string, level = "info") {
  try {
    await db.simulatorLog.create({
      data: {
        level,
        message
      }
    });
  } catch (_) {}
}

export async function startJourneyEnrollment(journeyId: string, customerId: string) {
  // Create an enrollment
  const enrollment = await db.journeyEnrollment.create({
    data: {
      journeyId,
      customerId,
      currentStepIndex: 0,
      status: "active",
      nextRunAt: new Date()
    }
  });

  const isServerless = process.env.VERCEL === "1";
  if (isServerless) {
    // Add job to execute the step asynchronously without blocking the request
    const { addJob } = await import("./queue");
    await addJob("journey-step", { enrollmentId: enrollment.id }, 0, false);
  } else {
    // Run the first step asynchronously (non-blocking)
    executeStep(enrollment.id).catch(err => {
      console.error(`Journey execution error for enrollment ${enrollment.id}:`, err);
    });
  }
}

export async function bulkStartJourneyEnrollment(journeyId: string, customerIds: string[]) {
  if (customerIds.length === 0) return;

  const now = new Date();

  // 1. Generate enrollment records with randomUUIDs
  const enrollmentsData = customerIds.map(customerId => {
    const id = randomUUID();
    return {
      id,
      journeyId,
      customerId,
      currentStepIndex: 0,
      status: "active",
      nextRunAt: now,
      createdAt: now,
      updatedAt: now
    };
  });

  // Bulk insert enrollments
  await db.journeyEnrollment.createMany({
    data: enrollmentsData
  });

  const isServerless = process.env.VERCEL === "1";
  if (isServerless) {
    // Bulk insert queue jobs for "journey-step"
    const jobsData = enrollmentsData.map(enrollment => {
      const id = randomUUID();
      return {
        id,
        queueName: "journey-step",
        payload: JSON.stringify({ enrollmentId: enrollment.id }),
        status: "pending",
        attempts: 0,
        maxAttempts: 5,
        runAt: now,
        createdAt: now,
        updatedAt: now
      };
    });

    await db.queueJob.createMany({
      data: jobsData
    });
  } else {
    // Non-serverless: Run the first step asynchronously (non-blocking) for each enrollment
    for (const enrollment of enrollmentsData) {
      executeStep(enrollment.id).catch(err => {
        console.error(`Journey execution error for enrollment ${enrollment.id}:`, err);
      });
    }
  }
}

export async function executeStep(enrollmentId: string, customSteps?: JourneyStep[], currentStepIdx = 0) {
  const enrollment = await db.journeyEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      journey: true
    }
  });

  if (!enrollment || enrollment.status !== "active") return;

  const customer = await db.customer.findUnique({
    where: { customerId: enrollment.customerId },
    include: { orders: true }
  });

  if (!customer) {
    console.error(`Customer not found for enrollment: ${enrollmentId}`);
    return;
  }

  // 1. Parse steps from customSteps (for branch execution) or journey steps (main timeline)
  let steps: JourneyStep[] = [];
  try {
    steps = customSteps || JSON.parse(enrollment.journey.steps);
  } catch (e) {
    console.error("Failed to parse journey steps:", e);
    await db.journeyEnrollment.update({
      where: { id: enrollmentId },
      data: { status: "failed" }
    });
    return;
  }

  // 2. Check if we reached the end of the current steps list
  const idx = customSteps ? currentStepIdx : enrollment.currentStepIndex;
  if (idx >= steps.length) {
    if (customSteps) {
      // Completed a branch. Resume main timeline or complete journey.
      // For this implementation, finishing a branch completes the journey enrollment.
      await db.journeyEnrollment.update({
        where: { id: enrollmentId },
        data: { status: "completed" }
      });
      await logSim(`Journey "${enrollment.journey.name}": Shopper ${customer.name} completed the automation workflow successfully.`, "success");
    } else {
      // Finished main timeline steps
      await db.journeyEnrollment.update({
        where: { id: enrollmentId },
        data: { status: "completed" }
      });
      await logSim(`Journey "${enrollment.journey.name}": Shopper ${customer.name} completed the automation workflow successfully.`, "success");
    }
    return;
  }

  const step = steps[idx];
  await logSim(`Journey "${enrollment.journey.name}": Executing step ${idx + 1} (${step.type.toUpperCase()}) for ${customer.name}`);

  // 3. Process different step types
  if (step.type === "message") {
    // Determine target recipient address
    const channel = step.channel || "whatsapp";
    const recipient = channel.toLowerCase() === "email" ? customer.email : customer.phone;

    // Resolve personalization template
    let personalizedMsg = step.messageTemplate || "";
    personalizedMsg = personalizedMsg.replace(/\{\{name\}\}/g, customer.name);
    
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
    if ((customer as any).orders && (customer as any).orders.length > 0) {
      const sortedOrders = [...(customer as any).orders].sort(
        (a: any, b: any) => new Date(b.purchaseDate || b.createdAt).getTime() - new Date(a.purchaseDate || a.createdAt).getTime()
      );
      lastProduct = sortedOrders[0].product || "our catalog favorites";
    }

    personalizedMsg = personalizedMsg.replace(/\{\{location\}\}/g, location);
    personalizedMsg = personalizedMsg.replace(/\{\{preferredCategory\}\}/g, prefCategory);
    personalizedMsg = personalizedMsg.replace(/\{\{last_item\}\}/g, lastProduct);

    // To track communication logs, we associate them with a Journey Campaign
    // Find or create a Campaign for this journey to receive log callbacks
    let campaign = await db.campaign.findFirst({
      where: { name: `Journey: ${enrollment.journey.name}` }
    });

    if (!campaign) {
      const lockKey = `Journey: ${enrollment.journey.name}`;
      if (!globalForCampaignLocks[lockKey]) {
        globalForCampaignLocks[lockKey] = (async () => {
          let c = await db.campaign.findFirst({
            where: { name: lockKey }
          });
          
          if (!c) {
            // Find any segment to link (prisma schema requires a segment)
            const segment = await db.segment.findFirst();
            const segmentId = segment ? segment.id : (await db.segment.create({
              data: { name: "Internal", query: "{}" }
            })).id;

            c = await db.campaign.create({
              data: {
                name: lockKey,
                segmentId,
                channel: channel.toLowerCase(),
                messageTemplate: step.messageTemplate || "",
                status: "completed" // already launched
              }
            });
          }
          return c;
        })();
      }
      campaign = await globalForCampaignLocks[lockKey];
    }

    if (!campaign) {
      throw new Error(`Failed to resolve campaign for journey: ${enrollment.journey.name}`);
    }

    // Create the CRM communication log
    const commLog = await db.communicationLog.create({
      data: {
        campaignId: campaign.id,
        customerId: enrollment.customerId,
        recipient,
        channel,
        message: personalizedMsg,
        status: "queued"
      }
    });

    // Fire callback simulation in the background
    // Calculate host dynamically
    let hostUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    if (process.env.VERCEL_URL) {
      hostUrl = `https://${process.env.VERCEL_URL}`;
    }
    const isServerless = process.env.VERCEL === "1";
    if (isServerless) {
      try {
        await runSimulation(hostUrl, commLog.id, channel, recipient);
      } catch (err) {
        console.error("Simulation failed inside journey engine:", err);
      }
    } else {
      runSimulation(hostUrl, commLog.id, channel, recipient).catch(err => {
        console.error("Simulation failed inside journey engine:", err);
      });
    }

    // Move to next step immediately
    await advanceStep(enrollmentId, customSteps, idx);

  } else if (step.type === "delay") {
    // Delay step (democratized days into seconds for rapid evaluation)
    const delaySeconds = step.durationSeconds || 5;
    await logSim(`Journey "${enrollment.journey.name}": Shopper ${customer.name} entered delay node (waiting ${delaySeconds}s)...`);
    
    await advanceStep(enrollmentId, customSteps, idx, delaySeconds * 1000);

  } else if (step.type === "condition") {
    // Condition check: e.g. Did they buy since enrolling in the journey?
    const sinceTime = enrollment.createdAt;
    
    const ordersCount = await db.order.count({
      where: {
        customerId: enrollment.customerId,
        purchaseDate: { gte: sinceTime }
      }
    });

    const isYes = ordersCount > 0;
    await logSim(`Journey "${enrollment.journey.name}": Evaluating order condition for ${customer.name} -> Purchase completed since start? ${isYes ? "YES" : "NO"}`, "success");

    const branch = isYes ? step.yes : step.no;
    
    if (branch && branch.length > 0) {
      // Execute the branch starting from step index 0
      const isServerless = process.env.VERCEL === "1";
      if (isServerless) {
        await executeStep(enrollmentId, branch, 0);
      } else {
        executeStep(enrollmentId, branch, 0).catch(err => {
          console.error("Branch step execution failed:", err);
        });
      }
    } else {
      // Empty branch finishes the enrollment
      await db.journeyEnrollment.update({
        where: { id: enrollmentId },
        data: { status: "completed" }
      });
      await logSim(`Journey "${enrollment.journey.name}": Shopper ${customer.name} reached empty branch. Completed enrollment.`);
    }
  }
}

async function advanceStep(enrollmentId: string, customSteps?: JourneyStep[], currentIdx = 0, delayMs = 0) {
  const isServerless = process.env.VERCEL === "1";
  
  if (customSteps) {
    if (isServerless) {
      // Enqueue next branch step to avoid timing out serverless execution
      const { addJob } = await import("./queue");
      await addJob("journey-step", { enrollmentId, customSteps, currentStepIdx: currentIdx + 1 }, delayMs, false);
    } else {
      // We are in a branching list, execute next branch step
      if (delayMs > 0) {
        setTimeout(async () => {
          await executeStep(enrollmentId, customSteps, currentIdx + 1);
        }, delayMs);
      } else {
        await executeStep(enrollmentId, customSteps, currentIdx + 1);
      }
    }
  } else {
    // Update main index and execute next main timeline step
    const updated = await db.journeyEnrollment.update({
      where: { id: enrollmentId },
      data: {
        currentStepIndex: { increment: 1 }
      }
    });
    
    if (isServerless) {
      // Enqueue next main step to avoid timing out serverless execution
      const { addJob } = await import("./queue");
      await addJob("journey-step", { enrollmentId, currentStepIdx: updated.currentStepIndex }, delayMs, false);
    } else {
      if (delayMs > 0) {
        setTimeout(async () => {
          await executeStep(enrollmentId, undefined, updated.currentStepIndex);
        }, delayMs);
      } else {
        await executeStep(enrollmentId, undefined, updated.currentStepIndex);
      }
    }
  }
}
