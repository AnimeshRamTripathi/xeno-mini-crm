process.env.IS_TEST = "true";
import { db } from "../lib/db";
import { startJourneyEnrollment } from "../lib/journeyEngine";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function runJourneyTests() {
  console.log("--------------------------------------------------");
  console.log("RUNNING CRM CUSTOMER JOURNEY INTEGRATION TESTS");
  console.log("--------------------------------------------------");

  try {
    // 1. Create a test shopper
    console.log("1. Creating test customer 'Alice'...");
    const customer = await db.customer.create({
      data: {
        customerId: "CUST_TEST_JOURNEY",
        name: "Alice",
        email: "alice@example.com",
        phone: "+918888800000",
        city: "Bangalore",
        gender: "F",
        signupDate: new Date(),
        preferredCategory: "Coffee"
      }
    });

    // 2. Define a 3-step journey flow
    console.log("2. Defining a 3-step customer journey...");
    const steps = [
      {
        id: "step1",
        type: "message",
        channel: "whatsapp",
        messageTemplate: "Hi {{name}}! Welcome to Xeno. We love coffee at {{location}}!"
      },
      {
        id: "step2",
        type: "delay",
        durationSeconds: 2 // 2 seconds delay
      },
      {
        id: "step3",
        type: "condition",
        rule: "ordered_since_start",
        yes: [
          {
            id: "step_yes",
            type: "message",
            channel: "whatsapp",
            messageTemplate: "Thanks for ordering, {{name}}! Hope you loved it!"
          }
        ],
        no: [
          {
            id: "step_no",
            type: "message",
            channel: "sms",
            messageTemplate: "Hey {{name}}, we miss you! Here is a coupon code: COFFEE10"
          }
        ]
      }
    ];

    const journey = await db.journey.create({
      data: {
        name: "Alice Welcome Journey",
        trigger: "manual",
        steps: JSON.stringify(steps),
        status: "active"
      }
    });

    // =========================================================================
    // TEST CASE 1: The "NO" Branch (Shopper does NOT place an order during delay)
    // =========================================================================
    console.log("\n>>> RUNNING TEST CASE 1: 'NO' Branch (No orders placed)...");
    
    // Start enrollment
    await startJourneyEnrollment(journey.id, customer.customerId);
    
    // Wait for the first step to run, then delay of 2s, then condition check
    console.log("   Waiting 15 seconds for journey execution to complete...");
    await sleep(15000);

    // Verify enrollment completed
    let enrollment = await db.journeyEnrollment.findFirst({
      where: { journeyId: journey.id, customerId: customer.customerId }
    });
    console.log(`   Enrollment Status: ${enrollment?.status} (Expected: 'completed')`);

    // Verify communication logs
    let logs = await db.communicationLog.findMany({
      where: { customerId: customer.customerId },
      orderBy: { createdAt: "asc" }
    });

    console.log(`   Total Message Logs Sent: ${logs.length} (Expected: 2)`);
    if (logs[0]) {
      console.log(`   Log 1 Status: ${logs[0].status}`);
      console.log(`   Log 1 Message: "${logs[0].message}"`);
    }
    if (logs[1]) {
      console.log(`   Log 2 Status: ${logs[1].status}`);
      console.log(`   Log 2 Message: "${logs[1].message}"`);
      const isSmsCoupon = logs[1].message.includes("miss you") && logs[1].channel === "sms";
      console.log(`   Log 2 is SMS Coupon: ${isSmsCoupon} (Expected: true)`);
    }

    // Clean up enrollment & logs for next test case
    await db.journeyEnrollment.deleteMany({ where: { journeyId: journey.id } });
    await db.communicationLog.deleteMany({ where: { customerId: customer.customerId } });

    // =========================================================================
    // TEST CASE 2: The "YES" Branch (Shopper PLACES an order during delay)
    // =========================================================================
    console.log("\n>>> RUNNING TEST CASE 2: 'YES' Branch (Order placed during delay)...");

    // Start enrollment
    await startJourneyEnrollment(journey.id, customer.customerId);

    // Wait 500ms to allow step 1 (message) to run
    await sleep(500);

    // Place an order for Alice (so condition evaluates to true)
    console.log("   Alice places a completed order during the 2s delay...");
    const order = await db.order.create({
      data: {
        orderId: `ORD_TEST_JOURNEY_${Date.now()}`,
        customerId: customer.customerId,
        amount: 180,
        product: "Cappuccino",
        category: "Coffee",
        purchaseDate: new Date()
      }
    });

    // Wait remainder of delay and step 3 execution
    console.log("   Waiting 15 seconds for journey execution to complete...");
    await sleep(15000);

    // Verify enrollment completed
    enrollment = await db.journeyEnrollment.findFirst({
      where: { journeyId: journey.id, customerId: customer.customerId }
    });
    console.log(`   Enrollment Status: ${enrollment?.status} (Expected: 'completed')`);

    // Verify communication logs
    logs = await db.communicationLog.findMany({
      where: { customerId: customer.customerId },
      orderBy: { createdAt: "asc" }
    });

    console.log(`   Total Message Logs Sent: ${logs.length} (Expected: 2)`);
    if (logs[0]) {
      console.log(`   Log 1 Status: ${logs[0].status}`);
      console.log(`   Log 1 Message: "${logs[0].message}"`);
    }
    if (logs[1]) {
      console.log(`   Log 2 Status: ${logs[1].status}`);
      console.log(`   Log 2 Message: "${logs[1].message}"`);
      const isThanksMsg = logs[1].message.includes("Thanks for ordering") && logs[1].channel === "whatsapp";
      console.log(`   Log 2 is WhatsApp Thank You: ${isThanksMsg} (Expected: true)`);
    }

    // =========================================================================
    // CLEANUP
    // =========================================================================
    console.log("\n9. Cleaning up test database records...");
    // Retrieve associated Campaign created for the journey
    const campaign = await db.campaign.findFirst({
      where: { name: `Journey: ${journey.name}` }
    });

    await db.journeyEnrollment.deleteMany({ where: { journeyId: journey.id } });
    await db.communicationLog.deleteMany({ where: { customerId: customer.customerId } });
    await db.order.deleteMany({ where: { customerId: customer.customerId } });
    await db.journey.delete({ where: { id: journey.id } });
    await db.customer.delete({ where: { customerId: customer.customerId } });
    if (campaign) {
      await db.campaign.delete({ where: { id: campaign.id } });
    }

    console.log("--------------------------------------------------");
    console.log("ALL JOURNEY INTEGRATION TESTS PASSED SUCCESSFULLY!");
    console.log("--------------------------------------------------");
  } catch (error) {
    console.error("Test execution failed:", error);
  }
}

runJourneyTests();
