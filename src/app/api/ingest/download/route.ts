import { NextResponse } from "next/server";
import { generateDemoDatasets } from "@/lib/demoData";
import fs from "fs";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const type = url.searchParams.get("type"); // "customers" or "orders"

    const { customersPath, ordersPath } = generateDemoDatasets();

    if (type === "customers") {
      const fileContent = fs.readFileSync(customersPath, "utf-8");
      return new Response(fileContent, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": "attachment; filename=customers.csv"
        }
      });
    } else if (type === "orders") {
      const fileContent = fs.readFileSync(ordersPath, "utf-8");
      return new Response(fileContent, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": "attachment; filename=orders.csv"
        }
      });
    } else {
      return NextResponse.json(
        { success: false, error: "Invalid type. Must be 'customers' or 'orders'" },
        { status: 400 }
      );
    }
  } catch (error: any) {
    console.error("Download Demo CSV API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to download demo file" },
      { status: 500 }
    );
  }
}
