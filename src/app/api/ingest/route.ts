import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ingestCSVData } from "@/lib/csvIngest";
import { generateDemoDatasets } from "@/lib/demoData";
import fs from "fs";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let customersText = "";
    let ordersText = "";
    let isMockSeed = false;

    if (!contentType.includes("multipart/form-data")) {
      // Fallback: Reseed with generated D2C demo datasets
      isMockSeed = true;
      const { customersPath, ordersPath } = generateDemoDatasets();
      customersText = fs.readFileSync(customersPath, "utf-8");
      ordersText = fs.readFileSync(ordersPath, "utf-8");
    } else {
      const formData = await request.formData();
      const customersFile = formData.get("customers") as File | null;
      const ordersFile = formData.get("orders") as File | null;

      if (!customersFile || !ordersFile) {
        return NextResponse.json(
          { success: false, error: "Both customers.csv and orders.csv files must be uploaded." },
          { status: 400 }
        );
      }

      customersText = await customersFile.text();
      ordersText = await ordersFile.text();
    }

    // Clear existing data to prevent relational leaks, duplicate scores, and outdated metrics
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

    const result = await ingestCSVData(customersText, ordersText);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.errors.join(", ") },
        { status: 400 }
      );
    }

    // Log to simulator logs for visibility in simulation panel
    await db.simulatorLog.create({
      data: {
        level: "success",
        message: isMockSeed 
          ? `CRM Database Seeding: Generated and successfully ingested demo datasets (${result.customersImported} customers, ${result.ordersImported} orders).`
          : `CRM Data Ingestion: Successfully imported ${result.customersImported} customers and ${result.ordersImported} orders. RFM cohorts recalculated.`,
      }
    });

    const { success, ...rest } = result;

    return NextResponse.json({
      success: true,
      message: isMockSeed 
        ? `Database seeded successfully! Created ${result.customersImported} customers and ${result.ordersImported} orders.`
        : "Files ingested successfully.",
      ...rest
    });
  } catch (error: any) {
    console.error("Ingest API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Unknown error occurred during ingestion" },
      { status: 500 }
    );
  }
}
