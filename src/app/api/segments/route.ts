import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluateSegment } from "@/lib/segmentEvaluator";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (id) {
      const segment = await db.segment.findUnique({
        where: { id }
      });

      if (!segment) {
        return NextResponse.json(
          { success: false, error: "Segment not found" },
          { status: 404 }
        );
      }

      const matchedCustomers = await evaluateSegment(db, segment.query);
      return NextResponse.json({
        success: true,
        segment: {
          id: segment.id,
          name: segment.name,
          description: segment.description,
          query: segment.query,
          createdAt: segment.createdAt,
          audienceSize: matchedCustomers.length
        },
        customers: matchedCustomers
      });
    }

    const segments = await db.segment.findMany({
      orderBy: { createdAt: "desc" }
    });

    // Dynamically calculate the matching customer size for each segment
    const segmentsWithSizes = await Promise.all(
      segments.map(async (seg) => {
        const matchedCustomers = await evaluateSegment(db, seg.query);
        return {
          id: seg.id,
          name: seg.name,
          description: seg.description,
          query: seg.query,
          createdAt: seg.createdAt,
          audienceSize: matchedCustomers.length
        };
      })
    );

    return NextResponse.json({
      success: true,
      segments: segmentsWithSizes
    });
  } catch (error: any) {
    console.error("GET Segments API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load segments" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { name, description, query } = await request.json();

    if (!name || !query) {
      return NextResponse.json(
        { success: false, error: "Name and query filter are required" },
        { status: 400 }
      );
    }

    // Verify query is valid JSON
    try {
      JSON.parse(query);
    } catch (_) {
      return NextResponse.json(
        { success: false, error: "Query must be a valid JSON string" },
        { status: 400 }
      );
    }

    const newSegment = await db.segment.create({
      data: {
        name,
        description: description || null,
        query
      }
    });

    // Return the created segment along with its evaluated audience size
    const matched = await evaluateSegment(db, query);

    return NextResponse.json({
      success: true,
      message: "Segment created successfully!",
      segment: {
        ...newSegment,
        audienceSize: matched.length
      }
    });
  } catch (error: any) {
    console.error("POST Segment API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create segment" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const { id, name, description, query } = await request.json();

    if (!id || !name || !query) {
      return NextResponse.json(
        { success: false, error: "ID, name, and query are required" },
        { status: 400 }
      );
    }

    // Verify query is valid JSON
    try {
      JSON.parse(query);
    } catch (_) {
      return NextResponse.json(
        { success: false, error: "Query must be a valid JSON string" },
        { status: 400 }
      );
    }

    const updatedSegment = await db.segment.update({
      where: { id },
      data: {
        name,
        description: description || null,
        query
      }
    });

    const matched = await evaluateSegment(db, query);

    return NextResponse.json({
      success: true,
      message: "Segment updated successfully!",
      segment: {
        ...updatedSegment,
        audienceSize: matched.length
      }
    });
  } catch (error: any) {
    console.error("PUT Segment API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update segment" },
      { status: 500 }
    );
  }
}
