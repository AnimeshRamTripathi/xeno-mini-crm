import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const categoriesDb = await db.customer.findMany({
      select: { preferredCategory: true },
      distinct: ["preferredCategory"],
      where: {
        AND: [
          { preferredCategory: { not: null } },
          { preferredCategory: { not: "" } }
        ]
      },
    });

    const citiesDb = await db.customer.findMany({
      select: { city: true },
      distinct: ["city"],
      where: {
        city: {
          not: "",
        },
      },
    });

    const categories = categoriesDb
      .map((c) => c.preferredCategory)
      .filter((c): c is string => !!c);

    const cities = citiesDb
      .map((c) => c.city)
      .filter((c): c is string => !!c);

    // Fallbacks if database is empty
    const finalCategories = categories.length > 0 ? categories : ["Coffee", "Apparel", "Beauty", "Activewear"];
    const finalCities = cities.length > 0 ? cities : ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune", "Kolkata", "Chennai"];

    return NextResponse.json({
      success: true,
      categories: finalCategories,
      cities: finalCities,
    });
  } catch (error: any) {
    console.error("Failed to load CRM filters:", error);
    return NextResponse.json(
      {
        success: false,
        categories: ["Coffee", "Apparel", "Beauty", "Activewear"],
        cities: ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune", "Kolkata", "Chennai"],
        error: error.message,
      },
      { status: 500 }
    );
  }
}
