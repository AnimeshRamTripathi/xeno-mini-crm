import { PrismaClient } from "@prisma/client";
import type { Customer, Order } from "@prisma/client";

export interface SegmentQuery {
  preferredCategory?: string;
  minOrders?: number;
  minTotalSpend?: number;
  location?: string;
  gender?: string;
  ageGte?: number;
  ageLte?: number;
  inactiveDays?: number;
  segment?: string | string[];
}

export interface CustomerWithOrders extends Customer {
  orders: Order[];
}

export async function evaluateSegment(prisma: PrismaClient, queryJson: string): Promise<Customer[]> {
  let query: SegmentQuery & { customerIdList?: string[] } = {};
  try {
    query = JSON.parse(queryJson);
  } catch (e) {
    console.error("Failed to parse segment query JSON:", e);
    return []; // Return empty if invalid JSON rules
  }

  const whereClause: any = {};

  if (query.segment) {
    if (Array.isArray(query.segment)) {
      whereClause.segment = { in: query.segment };
    } else {
      whereClause.segment = { equals: query.segment };
    }
  }

  if (query.customerIdList && query.customerIdList.length > 0) {
    whereClause.customerId = { in: query.customerIdList };
  }

  if (query.preferredCategory) {
    whereClause.preferredCategory = {
      // In SQLite, equals is case-insensitive by default in many contexts, but we can do a simple match
      equals: query.preferredCategory,
    };
  }

  if (query.location) {
    whereClause.city = {
      equals: query.location,
    };
  }

  if (query.gender) {
    whereClause.gender = {
      equals: query.gender,
    };
  }

  if (query.minOrders !== undefined) {
    whereClause.totalOrders = {
      gte: query.minOrders,
    };
  }

  if (query.minTotalSpend !== undefined) {
    whereClause.totalSpend = {
      gte: query.minTotalSpend,
    };
  }

  if (query.inactiveDays !== undefined) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - query.inactiveDays);
    whereClause.OR = [
      {
        lastPurchaseDate: {
          lt: cutoffDate,
        },
      },
      {
        lastPurchaseDate: null,
        signupDate: {
          lt: cutoffDate,
        },
      },
    ];
  }

  // Fetch from DB using the constructed filter
  const customers = await prisma.customer.findMany({
    where: whereClause,
    include: {
      orders: true
    }
  });

  // If there are legacy age filters on metadata, do a final in-memory filter
  if (query.ageGte !== undefined || query.ageLte !== undefined) {
    return customers.filter((customer) => {
      let metadata: Record<string, any> = {};
      if (customer.metadata) {
        try {
          metadata = JSON.parse(customer.metadata);
        } catch (e) {
          // ignore
        }
      }
      const age = metadata.age;
      if (age !== undefined) {
        if (query.ageGte && age < query.ageGte) return false;
        if (query.ageLte && age > query.ageLte) return false;
      }
      return true;
    });
  }

  return customers;
}
