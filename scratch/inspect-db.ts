import { db } from "../src/lib/db";

async function inspect() {
  console.log("=== DIAGNOSTICS ===");
  const customerCount = await db.customer.count();
  console.log("Total Customers:", customerCount);

  const campaignCount = await db.campaign.count();
  console.log("Total Campaigns:", campaignCount);

  const campaigns = await db.campaign.findMany({
    select: {
      id: true,
      name: true,
      status: true,
      sentCount: true,
      deliveredCount: true,
      revenue: true,
      _count: {
        select: { communications: true }
      }
    }
  });
  console.log("Campaigns Detail:", campaigns);

  // Check duplicate customer records
  const duplicateNames = await db.$queryRaw`
    SELECT name, COUNT(*) as count 
    FROM "Customer" 
    GROUP BY name 
    HAVING COUNT(*) > 1 
    LIMIT 10
  `;
  console.log("Duplicate customer names in DB:", duplicateNames);

  // Check duplicate communication logs for a campaign
  const duplicateLogs = await db.$queryRaw`
    SELECT "campaignId", "customerId", "status", COUNT(*) as count 
    FROM "CommunicationLog" 
    GROUP BY "campaignId", "customerId", "status" 
    HAVING COUNT(*) > 1 
    LIMIT 10
  `;
  console.log("Duplicate communication log states:", duplicateLogs);
}

inspect().catch(console.error);
