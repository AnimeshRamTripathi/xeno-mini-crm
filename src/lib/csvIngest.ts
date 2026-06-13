import { db } from "./db";

// Robust CSV parser supporting quotes, commas, and CRLF
export function parseCSV(text: string): string[][] {
  const lines: string[][] = [];
  let row: string[] = [];
  let insideQuote = false;
  let entry = "";

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      insideQuote = !insideQuote;
    } else if (char === ',' && !insideQuote) {
      row.push(entry.trim());
      entry = "";
    } else if ((char === '\n' || char === '\r') && !insideQuote) {
      if (char === '\r' && nextChar === '\n') {
        i++; // skip next char
      }
      row.push(entry.trim());
      // Only insert non-empty rows
      if (row.length > 0 && (row.length > 1 || row[0] !== "")) {
        lines.push(row);
      }
      row = [];
      entry = "";
    } else {
      entry += char;
    }
  }

  if (entry || row.length > 0) {
    row.push(entry.trim());
    if (row.length > 0 && (row.length > 1 || row[0] !== "")) {
      lines.push(row);
    }
  }

  return lines;
}

export interface IngestResult {
  success: boolean;
  customersImported: number;
  ordersImported: number;
  failedRecords: number;
  errors: string[];
}

/**
 * Validates and imports Customer and Order CSV contents, then calculates metrics, RFM and segments.
 */
export async function ingestCSVData(customersCsvText: string, ordersCsvText: string): Promise<IngestResult> {
  const errors: string[] = [];
  let customersImported = 0;
  let ordersImported = 0;
  let failedRecords = 0;

  // 1. Parse datasets
  const customerLines = parseCSV(customersCsvText);
  const orderLines = parseCSV(ordersCsvText);

  if (customerLines.length < 2) {
    return { success: false, customersImported: 0, ordersImported: 0, failedRecords: 0, errors: ["customers.csv is empty or missing header"] };
  }
  if (orderLines.length < 2) {
    return { success: false, customersImported: 0, ordersImported: 0, failedRecords: 0, errors: ["orders.csv is empty or missing header"] };
  }

  // 2. Validate Headers
  const custHeaders = customerLines[0].map(h => h.replace(/^"|"$/g, "").trim());
  const ordHeaders = orderLines[0].map(h => h.replace(/^"|"$/g, "").trim());

  const requiredCustHeaders = ["customerId", "name", "email", "phone", "city", "gender", "signupDate"];
  const requiredOrdHeaders = ["orderId", "customerId", "product", "category", "amount", "purchaseDate"];

  const missingCust = requiredCustHeaders.filter(h => !custHeaders.includes(h));
  const missingOrd = requiredOrdHeaders.filter(h => !ordHeaders.includes(h));

  if (missingCust.length > 0) {
    return { success: false, customersImported: 0, ordersImported: 0, failedRecords: 0, errors: [`customers.csv is missing required columns: ${missingCust.join(", ")}`] };
  }
  if (missingOrd.length > 0) {
    return { success: false, customersImported: 0, ordersImported: 0, failedRecords: 0, errors: [`orders.csv is missing required columns: ${missingOrd.join(", ")}`] };
  }

  // Create column indexes mapping
  const custMap = {
    customerId: custHeaders.indexOf("customerId"),
    name: custHeaders.indexOf("name"),
    email: custHeaders.indexOf("email"),
    phone: custHeaders.indexOf("phone"),
    city: custHeaders.indexOf("city"),
    gender: custHeaders.indexOf("gender"),
    signupDate: custHeaders.indexOf("signupDate")
  };

  const ordMap = {
    orderId: ordHeaders.indexOf("orderId"),
    customerId: ordHeaders.indexOf("customerId"),
    product: ordHeaders.indexOf("product"),
    category: ordHeaders.indexOf("category"),
    amount: ordHeaders.indexOf("amount"),
    purchaseDate: ordHeaders.indexOf("purchaseDate")
  };

  // 3. Process Customers Ingestion (upsert / prevent duplicates)
  console.log("Ingesting customers...");
  const validCustomers: any[] = [];
  
  for (let i = 1; i < customerLines.length; i++) {
    const row = customerLines[i];
    if (row.length < requiredCustHeaders.length) continue;

    const customerId = row[custMap.customerId]?.replace(/^"|"$/g, "").trim();
    const name = row[custMap.name]?.replace(/^"|"$/g, "").trim();
    const email = row[custMap.email]?.replace(/^"|"$/g, "").trim();
    const phone = row[custMap.phone]?.replace(/^"|"$/g, "").trim();
    const city = row[custMap.city]?.replace(/^"|"$/g, "").trim();
    const gender = row[custMap.gender]?.replace(/^"|"$/g, "").trim();
    const signupDateStr = row[custMap.signupDate]?.replace(/^"|"$/g, "").trim();

    if (!customerId || !name || !email || !phone || !city || !gender || !signupDateStr) {
      failedRecords++;
      errors.push(`Row ${i + 1} in customers.csv contains empty fields.`);
      continue;
    }

    const signupDate = new Date(signupDateStr);
    if (isNaN(signupDate.getTime())) {
      failedRecords++;
      errors.push(`Row ${i + 1} in customers.csv contains invalid signup date: ${signupDateStr}`);
      continue;
    }

    validCustomers.push({
      customerId,
      name,
      email,
      phone,
      city,
      gender,
      signupDate
    });
  }

  // 4. Process Orders Ingestion
  console.log("Ingesting orders...");
  const validOrders: any[] = [];

  for (let i = 1; i < orderLines.length; i++) {
    const row = orderLines[i];
    if (row.length < requiredOrdHeaders.length) continue;

    const orderId = row[ordMap.orderId]?.replace(/^"|"$/g, "").trim();
    const customerId = row[ordMap.customerId]?.replace(/^"|"$/g, "").trim();
    const product = row[ordMap.product]?.replace(/^"|"$/g, "").trim();
    const category = row[ordMap.category]?.replace(/^"|"$/g, "").trim();
    const amountStr = row[ordMap.amount]?.replace(/^"|"$/g, "").trim();
    const purchaseDateStr = row[ordMap.purchaseDate]?.replace(/^"|"$/g, "").trim();

    if (!orderId || !customerId || !product || !category || !amountStr || !purchaseDateStr) {
      failedRecords++;
      errors.push(`Row ${i + 1} in orders.csv contains empty fields.`);
      continue;
    }

    const amount = parseFloat(amountStr);
    if (isNaN(amount)) {
      failedRecords++;
      errors.push(`Row ${i + 1} in orders.csv contains invalid order amount: ${amountStr}`);
      continue;
    }

    const purchaseDate = new Date(purchaseDateStr);
    if (isNaN(purchaseDate.getTime())) {
      failedRecords++;
      errors.push(`Row ${i + 1} in orders.csv contains invalid purchase date: ${purchaseDateStr}`);
      continue;
    }

    validOrders.push({
      orderId,
      customerId,
      product,
      category,
      amount,
      purchaseDate
    });
  }

  // In-memory deduplication of customers to avoid unique constraint violations
  const uniqueCustomersMap = new Map<string, any>();
  for (const cust of validCustomers) {
    if (!uniqueCustomersMap.has(cust.customerId)) {
      uniqueCustomersMap.set(cust.customerId, cust);
    } else {
      failedRecords++;
      errors.push(`Duplicate customerId ${cust.customerId} skipped.`);
    }
  }
  const finalCustomers = Array.from(uniqueCustomersMap.values());

  // Batch insert valid customer records (createMany)
  await db.customer.createMany({
    data: finalCustomers
  });
  customersImported = finalCustomers.length;

  // Batch insert valid order records (createMany)
  // To avoid foreign key constraints errors, we only import orders matching successfully ingested customerIds
  const ingestedCustIds = new Set(finalCustomers.map(c => c.customerId));
  const filterValidOrders = validOrders.filter(o => ingestedCustIds.has(o.customerId));
  failedRecords += (validOrders.length - filterValidOrders.length);

  // In-memory deduplication of orders to avoid unique constraint violations
  const uniqueOrdersMap = new Map<string, any>();
  for (const ord of filterValidOrders) {
    if (!uniqueOrdersMap.has(ord.orderId)) {
      uniqueOrdersMap.set(ord.orderId, ord);
    } else {
      failedRecords++;
      errors.push(`Duplicate orderId ${ord.orderId} skipped.`);
    }
  }
  const finalOrders = Array.from(uniqueOrdersMap.values());

  await db.order.createMany({
    data: finalOrders
  });
  ordersImported = finalOrders.length;

  // 5. Customer Analytics & RFM Score Percentile calculation
  console.log("Running RFM Scoring and Segmentation update...");
  
  // Calculate reference date (maximum purchase date in orders table)
  const maxOrderDateRecord = await db.order.findFirst({
    orderBy: { purchaseDate: "desc" }
  });
  const referenceDate = maxOrderDateRecord ? maxOrderDateRecord.purchaseDate : new Date();

  // Retrieve all customers and their completed orders
  const dbCustomers = await db.customer.findMany({
    include: { orders: true }
  });

  const customerStats = dbCustomers.map(c => {
    const orders = c.orders;
    const totalOrders = orders.length;
    const totalSpend = orders.reduce((sum, o) => sum + o.amount, 0);
    
    let lastPurchaseDate: Date | null = null;
    let recencyDays = 9999; // Default large value for dormant

    if (totalOrders > 0) {
      const dates = orders.map(o => new Date(o.purchaseDate).getTime());
      lastPurchaseDate = new Date(Math.max(...dates));
      recencyDays = Math.max(0, Math.floor((referenceDate.getTime() - lastPurchaseDate.getTime()) / (1000 * 60 * 60 * 24)));
    }

    return {
      customerId: c.customerId,
      totalOrders,
      totalSpend,
      lastPurchaseDate,
      recencyDays
    };
  });

  // Calculate Quintile Percentiles thresholds
  const getQuintiles = (vals: number[]): number[] => {
    if (vals.length === 0) return [0, 0, 0, 0];
    const sorted = [...vals].sort((a, b) => a - b);
    const pct = (p: number) => sorted[Math.floor((sorted.length - 1) * p)];
    return [pct(0.2), pct(0.4), pct(0.6), pct(0.8)];
  };

  const activeRecencyDays = customerStats.filter(c => c.totalOrders > 0).map(c => c.recencyDays);
  const activeFrequency = customerStats.filter(c => c.totalOrders > 0).map(c => c.totalOrders);
  const activeMonetary = customerStats.filter(c => c.totalOrders > 0).map(c => c.totalSpend);

  const rThresholds = getQuintiles(activeRecencyDays);
  const fThresholds = getQuintiles(activeFrequency);
  const mThresholds = getQuintiles(activeMonetary);

  // Assign scores and segments and save metrics back in chunks to prevent database saturation
  const chunkSize = 100;
  for (let i = 0; i < customerStats.length; i += chunkSize) {
    const chunk = customerStats.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map(async (stat) => {
        let rScore = 1;
        let fScore = 1;
        let mScore = 1;

        if (stat.totalOrders > 0) {
          // Recency: LOWER days since last purchase is BETTER (rScore = 5)
          const rVal = stat.recencyDays;
          if (rVal <= rThresholds[0]) rScore = 5;
          else if (rVal <= rThresholds[1]) rScore = 4;
          else if (rVal <= rThresholds[2]) rScore = 3;
          else if (rVal <= rThresholds[3]) rScore = 2;
          else rScore = 1;

          // Frequency: HIGHER order count is BETTER (fScore = 5)
          const fVal = stat.totalOrders;
          if (fVal <= fThresholds[0]) fScore = 1;
          else if (fVal <= fThresholds[1]) fScore = 2;
          else if (fVal <= fThresholds[2]) fScore = 3;
          else if (fVal <= fThresholds[3]) fScore = 4;
          else fScore = 5;

          // Monetary: HIGHER spend is BETTER (mScore = 5)
          const mVal = stat.totalSpend;
          if (mVal <= mThresholds[0]) mScore = 1;
          else if (mVal <= mThresholds[1]) mScore = 2;
          else if (mVal <= mThresholds[2]) mScore = 3;
          else if (mVal <= mThresholds[3]) mScore = 4;
          else mScore = 5;
        }

        // Cohort segmentation rule assignment
        let segment = "New Customer";

        if (stat.totalOrders === 0) {
          segment = "Dormant";
        } else if (rScore >= 4 && fScore >= 4 && mScore >= 4) {
          segment = "Champion";
        } else if (rScore >= 3 && fScore >= 3) {
          segment = "Loyal Customer";
        } else if (mScore === 5 && rScore >= 3) {
          segment = "VIP Customer";
        } else if (rScore <= 2 && fScore >= 3) {
          segment = "At Risk";
        } else if (rScore <= 2 && fScore <= 2) {
          segment = "Dormant";
        } else if (rScore >= 4 && fScore <= 1) {
          segment = "New Customer";
        }

        // Calculate dynamic preferred Category
        const dbCust = dbCustomers.find(c => c.customerId === stat.customerId);
        const categoryCounts: Record<string, number> = {};
        let preferredCategory = "Coffee";

        if (dbCust && dbCust.orders.length > 0) {
          dbCust.orders.forEach(o => {
            categoryCounts[o.category] = (categoryCounts[o.category] || 0) + 1;
          });

          let maxCount = 0;
          Object.entries(categoryCounts).forEach(([cat, count]) => {
            if (count > maxCount) {
              maxCount = count;
              preferredCategory = cat;
            }
          });
        }

        // Save metrics back
        await db.customer.update({
          where: { customerId: stat.customerId },
          data: {
            totalOrders: stat.totalOrders,
            totalSpend: stat.totalSpend,
            lastPurchaseDate: stat.lastPurchaseDate,
            rScore,
            fScore,
            mScore,
            segment,
            preferredCategory
          }
        });
      })
    );
  }

  console.log("Customer metrics compilation complete!");

  return {
    success: true,
    customersImported,
    ordersImported,
    failedRecords,
    errors
  };
}

/**
 * Service function to compile aggregated data insights to feed into Gemini.
 */
export async function getAiInsightData() {
  const customerCount = await db.customer.count();
  const orderCount = await db.order.count();
  
  const sumRevenue = await db.order.aggregate({
    _sum: { amount: true }
  });
  const revenue = sumRevenue._sum.amount || 0;

  // Segment breakdown
  const segments = ["Champion", "Loyal Customer", "VIP Customer", "At Risk", "Dormant", "New Customer"];
  const segmentCounts: Record<string, number> = {};

  for (const seg of segments) {
    segmentCounts[seg] = await db.customer.count({
      where: { segment: seg }
    });
  }

  // Top Spenders
  const topSpenders = await db.customer.findMany({
    orderBy: { totalSpend: "desc" },
    take: 5,
    select: {
      customerId: true,
      name: true,
      city: true,
      totalSpend: true,
      totalOrders: true
    }
  });

  const dormantCount = await db.customer.count({
    where: { segment: "Dormant" }
  });

  return {
    totalCustomers: customerCount,
    totalOrders: orderCount,
    revenue,
    segmentCounts,
    topSpendingCustomers: topSpenders,
    dormantCustomerCount: dormantCount
  };
}
