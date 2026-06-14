import { db } from "../src/lib/db";

async function main() {
  console.log("Checking DB Connection and fetching categories & cities...");
  
  // Count customers and orders
  const customerCount = await db.customer.count();
  const orderCount = await db.order.count();
  console.log(`Customers: ${customerCount}, Orders: ${orderCount}`);

  // Fetch unique categories
  const categories = await db.customer.findMany({
    select: { preferredCategory: true },
    distinct: ['preferredCategory']
  });
  console.log("Unique Customer Preferred Categories:", categories.map(c => c.preferredCategory));

  const orderCategories = await db.order.findMany({
    select: { category: true },
    distinct: ['category']
  });
  console.log("Unique Order Categories:", orderCategories.map(o => o.category));

  // Fetch unique cities
  const cities = await db.customer.findMany({
    select: { city: true },
    distinct: ['city']
  });
  console.log("Unique Cities:", cities.map(c => c.city));
}

main()
  .catch(e => {
    console.error(e);
  })
  .finally(async () => {
    await db.$disconnect();
  });
