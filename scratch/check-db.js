const Database = require("better-sqlite3");
const db = new Database("./prisma/dev.db" || "./dev.db");

try {
  // Try default locations
  let campaigns;
  try {
    campaigns = db.prepare("SELECT * FROM Campaign").all();
  } catch (err) {
    const db2 = new Database("./dev.db");
    campaigns = db2.prepare("SELECT * FROM Campaign").all();
  }
  
  console.log("Total Campaigns:", campaigns.length);
  campaigns.forEach(c => {
    console.log(`Campaign: ID=${c.id}, Name="${c.name}", Channel=${c.channel}, Status=${c.status}, Sent=${c.sentCount}, Revenue=₹${c.revenue}`);
  });
} catch (err) {
  console.error("Failed to query SQLite directly:", err);
}
