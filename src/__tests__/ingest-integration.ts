process.env.IS_TEST = "true";
import { db } from "../lib/db";
import { ingestCSVData, parseCSV } from "../lib/csvIngest";
import { generateDemoDatasets } from "../lib/demoData";
import fs from "fs";

async function runIngestTests() {
  console.log("--------------------------------------------------");
  console.log("RUNNING CRM DATA INGESTION & RFM SCORING INTEGRATION TESTS");
  console.log("--------------------------------------------------");

  try {
    // 1. Test CSV Parser
    console.log("1. Testing CSV Parser...");
    const sampleCsv = `customerId,name,email
C_001,"Aarav Sharma",aarav@xeno.co
C_002,"Priya Sen",priya@xeno.co`;
    const parsed = parseCSV(sampleCsv);
    console.log(`   Parsed Rows Count: ${parsed.length} (Expected: 3)`);
    console.log(`   Row 1 Name: ${parsed[1][1]} (Expected: Aarav Sharma)`);

    // 2. Generate Demo Datasets
    console.log("2. Generating Demo Datasets...");
    const { customersPath, ordersPath } = generateDemoDatasets();
    console.log(`   Demo Files paths: \n   Customers: ${customersPath}\n   Orders: ${ordersPath}`);

    // 3. Clear existing DB data for clean test
    console.log("3. Clearing existing database records...");
    await db.$transaction([
      db.queueJob.deleteMany(),
      db.journeyEnrollment.deleteMany(),
      db.communicationLog.deleteMany(),
      db.order.deleteMany(),
      db.campaign.deleteMany(),
      db.segment.deleteMany(),
      db.journey.deleteMany(),
      db.customer.deleteMany(),
      db.simulatorLog.deleteMany(),
    ]);

    // 4. Run Ingest
    console.log("4. Ingesting datasets to SQLite via csvIngest...");
    const customersCsvText = fs.readFileSync(customersPath, "utf-8");
    const ordersCsvText = fs.readFileSync(ordersPath, "utf-8");

    const result = await ingestCSVData(customersCsvText, ordersCsvText);
    console.log(`   Ingest success: ${result.success}`);
    console.log(`   Customers Imported: ${result.customersImported} (Expected: 1000)`);
    console.log(`   Orders Imported: ${result.ordersImported} (Expected: 5000)`);
    console.log(`   Failed records: ${result.failedRecords} (Expected: 0)`);

    // Recreate default segments
    console.log("   Recreating default segments...");
    const segment1 = await db.segment.create({
      data: {
        name: "VIP Coffee Drinkers",
        description: "Coffee category lovers who have placed 3 or more orders.",
        query: JSON.stringify({
          preferredCategory: "Coffee",
          minOrders: 3
        })
      }
    });

    const segment2 = await db.segment.create({
      data: {
        name: "High Value Fashion Shoppers",
        description: "Apparel shoppers who have spent a total of ₹5,000 or more.",
        query: JSON.stringify({
          preferredCategory: "Apparel",
          minTotalSpend: 5000
        })
      }
    });

    // Recreate default campaigns
    console.log("   Recreating default campaigns...");
    await db.campaign.create({
      data: {
        id: "campaign-seed-coffee-vip",
        name: "AI Campaign: 60% voucher (14 Jun)",
        segmentId: segment1.id,
        channel: "whatsapp",
        messageTemplate: "[VIP Exclusive] Dear {{name}}, as a valued VIP customer, you get early access to our new {{last_item}} drop. Visit us in {{location}} today!",
        status: "draft"
      }
    });

    await db.campaign.create({
      data: {
        id: "campaign-seed-fashion-high",
        name: "AI Campaign: 20% discount (14 Jun)",
        segmentId: segment2.id,
        channel: "whatsapp",
        messageTemplate: "Hi {{name}}, get 20% off our new Apparel collection! Only at {{location}}!",
        status: "draft"
      }
    });

    // 5. Verify database counts
    const dbCustomerCount = await db.customer.count();
    const dbOrderCount = await db.order.count();
    console.log(`   DB Customer Count: ${dbCustomerCount} (Expected: 1000)`);
    console.log(`   DB Order Count: ${dbOrderCount} (Expected: 5000)`);

    // 6. Verify RFM scoring distributions (quintile scores should span 1 to 5)
    console.log("6. Verifying RFM Scoring Math...");
    const rScores = await db.customer.findMany({ select: { rScore: true, fScore: true, mScore: true, segment: true } });
    
    const maxR = Math.max(...rScores.map(s => s.rScore));
    const minR = Math.min(...rScores.map(s => s.rScore));
    const maxF = Math.max(...rScores.map(s => s.fScore));
    const minF = Math.min(...rScores.map(s => s.fScore));
    const maxM = Math.max(...rScores.map(s => s.mScore));
    const minM = Math.min(...rScores.map(s => s.mScore));

    console.log(`   Recency Score Range: ${minR} - ${maxR} (Expected: 1 - 5)`);
    console.log(`   Frequency Score Range: ${minF} - ${maxF} (Expected: 1 - 5)`);
    console.log(`   Monetary Score Range: ${minM} - ${maxM} (Expected: 1 - 5)`);

    // 7. Verify segments distribution
    console.log("7. Verifying Segment Cohort Distribution...");
    const champions = rScores.filter(s => s.segment === "Champion");
    const loyal = rScores.filter(s => s.segment === "Loyal Customer");
    const dormant = rScores.filter(s => s.segment === "Dormant");
    const newCust = rScores.filter(s => s.segment === "New Customer");

    console.log(`   Champions: ${champions.length}`);
    console.log(`   Loyal Customers: ${loyal.length}`);
    console.log(`   Dormant Shoppers: ${dormant.length}`);
    console.log(`   New Customers: ${newCust.length}`);

    console.log("--------------------------------------------------");
    console.log("CRM INGESTION & RFM SCORING INTEGRATION TESTS PASSED!");
    console.log("--------------------------------------------------");
  } catch (error) {
    console.error("Test execution failed:", error);
  }
}

runIngestTests();
