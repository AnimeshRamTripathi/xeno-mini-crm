import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.toLowerCase() || "";
    const category = url.searchParams.get("category") || "";
    const id = url.searchParams.get("id") || "";

    // 1. Single customer query with detailed relationship records
    if (id) {
      const customer = await db.customer.findUnique({
        where: { customerId: id },
        include: {
          orders: { orderBy: { purchaseDate: "desc" } },
          communications: { orderBy: { createdAt: "desc" } }
        }
      });

      if (!customer) {
        return NextResponse.json(
          { success: false, error: "Shopper not found" },
          { status: 404 }
        );
      }

      let age = "Unknown";
      if (customer.metadata) {
        try {
          const parsedMeta = JSON.parse(customer.metadata);
          if (parsedMeta.age) age = parsedMeta.age;
        } catch (_) {}
      }

      return NextResponse.json({
        success: true,
        customer: {
          id: customer.customerId,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          location: customer.city || "Unknown",
          gender: customer.gender || "Unknown",
          preferredCategory: customer.preferredCategory || "None",
          age,
          totalOrders: customer.totalOrders,
          totalSpend: customer.totalSpend,
          segment: customer.segment || "New Customer",
          rScore: customer.rScore,
          fScore: customer.fScore,
          mScore: customer.mScore,
          lastPurchaseDate: customer.lastPurchaseDate ? customer.lastPurchaseDate.toISOString() : null,
          orders: customer.orders,
          communications: customer.communications
        }
      });
    }

    // 2. Fetch list of all customers without full relational logs to avoid SQLite parameter limit error (P2029)
    const customers = await db.customer.findMany({
      orderBy: { name: "asc" }
    });

    // Process and filter customer records
    const processedCustomers = customers.map((c) => {
      let age = "Unknown";
      if (c.metadata) {
        try {
          const parsedMeta = JSON.parse(c.metadata);
          if (parsedMeta.age) age = parsedMeta.age;
        } catch (_) {}
      }

      return {
        id: c.customerId,
        name: c.name,
        email: c.email,
        phone: c.phone,
        location: c.city || "Unknown",
        gender: c.gender || "Unknown",
        preferredCategory: c.preferredCategory || "None",
        age,
        totalOrders: c.totalOrders,
        totalSpend: c.totalSpend,
        segment: c.segment || "New Customer",
        rScore: c.rScore,
        fScore: c.fScore,
        mScore: c.mScore,
        lastPurchaseDate: c.lastPurchaseDate ? c.lastPurchaseDate.toISOString() : null,
        orders: [], // omitted for bulk list performance
        communications: [] // omitted for bulk list performance
      };
    });

    // Apply filters in memory
    const filteredCustomers = processedCustomers.filter((c) => {
      const matchesSearch = 
        c.name.toLowerCase().includes(search) ||
        c.email.toLowerCase().includes(search) ||
        c.phone.includes(search);

      const matchesCategory = 
        !category || 
        c.preferredCategory.toLowerCase() === category.toLowerCase();

      return matchesSearch && matchesCategory;
    });

    return NextResponse.json({
      success: true,
      customers: filteredCustomers
    });
  } catch (error: any) {
    console.error("Shoppers API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load shoppers directory" },
      { status: 500 }
    );
  }
}
