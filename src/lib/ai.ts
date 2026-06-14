import { GoogleGenAI } from "@google/genai";
import { db } from "./db";

const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

export interface AISegmentResult {
  name: string;
  description: string;
  query: {
    preferredCategory?: string;
    minOrders?: number;
    minTotalSpend?: number;
    location?: string;
    gender?: string;
    ageGte?: number;
    ageLte?: number;
  };
  mongoPipeline?: string;
}

export interface AIChatMessage {
  role: "user" | "model" | "system";
  content: string;
}

export interface JourneyStep {
  id: string;
  type: "message" | "delay" | "condition";
  channel?: string;
  messageTemplate?: string;
  durationSeconds?: number;
  rule?: "ordered_since_start";
  yes?: JourneyStep[];
  no?: JourneyStep[];
}

export interface AIJourneyResult {
  name: string;
  trigger: string;
  steps: JourneyStep[];
}

// -------------------------------------------------------------
// High-Fidelity Mock AI Fallback Engine
// -------------------------------------------------------------
async function getDbMetadata() {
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

    return {
      categories: categories.length > 0 ? categories : ["Coffee", "Apparel", "Beauty", "Activewear"],
      cities: cities.length > 0 ? cities : ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune", "Kolkata", "Chennai"],
    };
  } catch (error) {
    console.error("Failed to query DB metadata for AI:", error);
    return {
      categories: ["Coffee", "Apparel", "Beauty", "Activewear"],
      cities: ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune", "Kolkata", "Chennai"],
    };
  }
}

async function runMockSegmentAI(prompt: string): Promise<AISegmentResult> {
  const p = prompt.toLowerCase();
  
  let preferredCategory: string | undefined;
  let minOrders: number | undefined;
  let minTotalSpend: number | undefined;
  let location: string | undefined;
  let gender: string | undefined;

  const dbMeta = await getDbMetadata();
  
  // 1. Dynamic category keyword matching
  for (const cat of dbMeta.categories) {
    if (p.includes(cat.toLowerCase())) {
      preferredCategory = cat;
      break;
    }
  }
  
  // Fallbacks if not found by exact string
  if (!preferredCategory) {
    if (p.includes("coffee") || p.includes("cafe") || p.includes("caffeine")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "coffee") || "Coffee";
    } else if (p.includes("fashion") || p.includes("apparel") || p.includes("cloth") || p.includes("dress")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "apparel") || "Apparel";
    } else if (p.includes("beauty") || p.includes("makeup") || p.includes("serum") || p.includes("skincare")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "beauty") || "Beauty";
    } else if (p.includes("sport") || p.includes("active") || p.includes("yoga") || p.includes("run")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "activewear") || "Activewear";
    } else if (p.includes("snack") || p.includes("chips") || p.includes("crunch") || p.includes("munch")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "snacks") || "Snacks";
    } else if (p.includes("fast food") || p.includes("burger") || p.includes("pizza") || p.includes("fry") || p.includes("frys") || p.includes("fries")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "fast food") || "Fast Food";
    } else if (p.includes("beverage") || p.includes("juice") || p.includes("cola") || p.includes("soda") || p.includes("water") || p.includes("drink")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "beverages") || "Beverages";
    } else if (p.includes("dairy") || p.includes("milk") || p.includes("cheese") || p.includes("curd") || p.includes("butter")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "dairy") || "Dairy";
    } else if (p.includes("travel") || p.includes("ticket") || p.includes("flight") || p.includes("hotel")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "travel") || "Travel";
    } else if (p.includes("accessories") || p.includes("bag") || p.includes("wallet") || p.includes("belt")) {
      preferredCategory = dbMeta.categories.find(c => c.toLowerCase() === "accessories") || "Accessories";
    }
  }

  // 2. Dynamic location keyword matching
  for (const city of dbMeta.cities) {
    if (p.includes(city.toLowerCase())) {
      location = city;
      break;
    }
  }

  // Fallbacks if not found by exact string
  if (!location) {
    if (p.includes("mumbai")) location = dbMeta.cities.find(c => c.toLowerCase() === "mumbai") || "Mumbai";
    else if (p.includes("delhi")) location = dbMeta.cities.find(c => c.toLowerCase() === "delhi") || "Delhi";
    else if (p.includes("bangalore") || p.includes("bengaluru")) location = dbMeta.cities.find(c => c.toLowerCase() === "bangalore") || "Bangalore";
    else if (p.includes("chennai")) location = dbMeta.cities.find(c => c.toLowerCase() === "chennai") || "Chennai";
    else if (p.includes("hyderabad")) location = dbMeta.cities.find(c => c.toLowerCase() === "hyderabad") || "Hyderabad";
    else if (p.includes("nagpur")) location = dbMeta.cities.find(c => c.toLowerCase() === "nagpur") || "Nagpur";
    else if (p.includes("kolkata") || p.includes("calcutta")) location = dbMeta.cities.find(c => c.toLowerCase() === "kolkata") || "Kolkata";
  }

  if (p.includes("female") || p.includes("women") || p.includes("girl")) gender = "F";
  else if (p.includes("male") || p.includes("men") || p.includes("boy")) gender = "M";

  if (p.includes("vip") || p.includes("loyal") || p.includes("frequent")) {
    minOrders = 3;
    minTotalSpend = 3000;
  } else if (p.includes("big spender") || p.includes("high value") || p.includes("spend")) {
    minTotalSpend = 5000;
  } else if (p.includes("inactive") || p.includes("cold") || p.includes("new")) {
    minOrders = 0;
  }

  // General prompt matching
  const isGeneralPrompt = p.includes("all customer") || p.includes("bought anything") || p.includes("every customer") || p.includes("everyone") || p.includes("any order") || p.includes("placed an order") || p.includes("purchased anything") || p.includes("who bought");
  
  if (isGeneralPrompt) {
    minOrders = 1;
  }

  // Fallback: If no constraints are specified, default to minOrders = 1 instead of Coffee Shoppers
  if (!preferredCategory && !location && !gender && minOrders === undefined && minTotalSpend === undefined) {
    minOrders = 1;
  }

  const name = `AI Segment: ${preferredCategory || ""} Shoppers ${location ? "in " + location : ""}`.trim().replace(/\s+/g, " ");
  const description = `Segment generated by AI for prompt "${prompt}". Filtering for preferred category: ${preferredCategory || "Any"}, location: ${location || "Any"}, gender: ${gender || "Any"}, min orders: ${minOrders ?? "None"}, min spend: ₹${minTotalSpend ?? "None"}.`;

  const matchStage: Record<string, any> = {};
  if (preferredCategory) matchStage["metadata.preferredCategory"] = preferredCategory;
  if (location) matchStage["metadata.location"] = location;
  if (gender) matchStage["metadata.gender"] = gender;

  const mongoPipeline = `[
  { "$match": ${JSON.stringify(matchStage)} },
  { "$lookup": {
      "from": "orders",
      "localField": "_id",
      "foreignField": "customerId",
      "as": "orders"
    }
  },
  { "$addFields": {
      "completedOrders": {
        "$filter": {
          "input": "$orders",
          "as": "order",
          "cond": { "$eq": ["$$order.status", "completed"] }
        }
      }
    }
  },
  { "$addFields": {
      "totalSpend": { "$sum": "$completedOrders.amount" },
      "orderCount": { "$size": "$completedOrders" }
    }
  },
  { "$match": {
      "orderCount": { "$gte": ${minOrders ?? 1} }${minTotalSpend ? `,
      "totalSpend": { "$gte": ${minTotalSpend} }` : ""}
    }
  }
]`;

  return {
    name,
    description,
    query: {
      preferredCategory,
      minOrders,
      minTotalSpend,
      location,
      gender
    },
    mongoPipeline
  };
}

async function runMockDraftAI(prompt: string, channel: string): Promise<string[]> {
  const p = prompt.toLowerCase();
  const chan = channel.toUpperCase();

  if (p.includes("discount") || p.includes("offer") || p.includes("promo")) {
    return [
      `[Creative] Hi {{name}}! We noticed you loved buying {{last_item}} recently. How about another round? Get 20% off your next purchase using code FLASH20 at our {{location}} outlet! Sent via ${chan}.`,
      `[Direct] Hello {{name}}, special 20% discount on all {{preferredCategory}} items! Tap here to claim: xeno.co/flash20. Valid this weekend only in {{location}}.`
    ];
  }

  if (p.includes("miss") || p.includes("inactive") || p.includes("winback") || p.includes("back")) {
    return [
      `[Warm] Hey {{name}}, it's been a minute! The team at {{location}} misses you. We've added a complimentary {{preferredCategory}} voucher to your account. Claim it here: xeno.co/welcome-back.`,
      `[Urgent] Hi {{name}}, we miss you! Don't let your loyalty points expire. Redeem them today for a free {{last_item}} at Xeno {{location}}!`
    ];
  }

  return [
    `[Friendly] Hello {{name}}! Hope your day is going great. We have some exciting updates about our new {{preferredCategory}} arrivals at Xeno {{location}}. Pop by or shop online!`,
    `[VIP Exclusive] Dear {{name}}, as a valued VIP customer, you get early access to our new {{last_item}} drop. Visit us in {{location}} today!`
  ];
}

async function getLearningsSummary(): Promise<{ summaryText: string; totalRevenue: number; bestSeg: string; worstSeg: string; consolidatedCount: number; totalSent: number; totalConversions: number; channelMetrics: any }> {
  try {
    const allCampaigns = await db.campaign.findMany({
      orderBy: { createdAt: "desc" },
      include: { segment: true }
    });

    const grouped: Record<string, any> = {};
    for (const c of allCampaigns) {
      if (!grouped[c.name]) {
        grouped[c.name] = { ...c };
      } else {
        grouped[c.name].sentCount += c.sentCount;
        grouped[c.name].deliveredCount += c.deliveredCount;
        grouped[c.name].openedCount += c.openedCount;
        grouped[c.name].clickedCount += c.clickedCount;
        grouped[c.name].conversionCount += c.conversionCount;
        grouped[c.name].revenue += c.revenue;
      }
    }
    const consolidatedCampaigns = Object.values(grouped);

    // Compute metrics
    let totalSent = 0;
    let totalClicks = 0;
    let totalConversions = 0;
    let totalRevenue = 0;
    
    const segmentMetrics: Record<string, { sent: number; conversions: number; revenue: number }> = {};
    const channelMetrics: Record<string, { sent: number; clicks: number; conversions: number; revenue: number }> = {
      whatsapp: { sent: 0, clicks: 0, conversions: 0, revenue: 0 },
      sms: { sent: 0, clicks: 0, conversions: 0, revenue: 0 },
      email: { sent: 0, clicks: 0, conversions: 0, revenue: 0 },
      rcs: { sent: 0, clicks: 0, conversions: 0, revenue: 0 }
    };

    allCampaigns.forEach(c => {
      totalSent += c.sentCount;
      totalClicks += c.clickedCount;
      totalConversions += c.conversionCount;
      totalRevenue += c.revenue;

      const segName = c.segment?.name || "Unknown";
      if (!segmentMetrics[segName]) {
        segmentMetrics[segName] = { sent: 0, conversions: 0, revenue: 0 };
      }
      segmentMetrics[segName].sent += c.sentCount;
      segmentMetrics[segName].conversions += c.conversionCount;
      segmentMetrics[segName].revenue += c.revenue;

      const chan = c.channel.toLowerCase();
      if (channelMetrics[chan]) {
        channelMetrics[chan].sent += c.sentCount;
        channelMetrics[chan].clicks += c.clickedCount;
        channelMetrics[chan].conversions += c.conversionCount;
        channelMetrics[chan].revenue += c.revenue;
      }
    });

    let bestSeg = "None";
    let bestSegRate = 0;
    let worstSeg = "None";
    let worstSegRate = 1.0;

    Object.entries(segmentMetrics).forEach(([name, m]) => {
      const rate = m.sent > 0 ? m.conversions / m.sent : 0;
      if (rate > bestSegRate && m.sent > 5) {
        bestSegRate = rate;
        bestSeg = name;
      }
      if (rate < worstSegRate && m.sent > 5) {
        worstSegRate = rate;
        worstSeg = name;
      }
    });

    const summaryText = `Campaign History Insights (Based on last ${allCampaigns.length} campaign dispatches):
- Total campaigns analyzed: ${consolidatedCampaigns.length}
- Aggregated Sent: ${totalSent}, Converted: ${totalConversions}
- Aggregated Revenue: ₹${totalRevenue.toLocaleString("en-IN")}
- Best performing segment (highest conversion): ${bestSeg} (${(bestSegRate * 100).toFixed(1)}% conversion)
- Worst performing segment (lowest conversion): ${worstSeg} (${(worstSegRate * 100).toFixed(1)}% conversion)
- Channel performance breakdown:
  * WhatsApp: Sent: ${channelMetrics.whatsapp.sent}, CTR: ${(channelMetrics.whatsapp.sent > 0 ? (channelMetrics.whatsapp.clicks / channelMetrics.whatsapp.sent) * 100 : 0).toFixed(1)}%, Revenue: ₹${channelMetrics.whatsapp.revenue}
  * SMS: Sent: ${channelMetrics.sms.sent}, CTR: ${(channelMetrics.sms.sent > 0 ? (channelMetrics.sms.clicks / channelMetrics.sms.sent) * 100 : 0).toFixed(1)}%, Revenue: ₹${channelMetrics.sms.revenue}
  * Email: Sent: ${channelMetrics.email.sent}, CTR: ${(channelMetrics.email.sent > 0 ? (channelMetrics.email.clicks / channelMetrics.email.sent) * 100 : 0).toFixed(1)}%, Revenue: ₹${channelMetrics.email.revenue}
  * RCS: Sent: ${channelMetrics.rcs.sent}, CTR: ${(channelMetrics.rcs.sent > 0 ? (channelMetrics.rcs.clicks / channelMetrics.rcs.sent) * 100 : 0).toFixed(1)}%, Revenue: ₹${channelMetrics.rcs.revenue}`;

    return {
      summaryText,
      totalRevenue,
      bestSeg,
      worstSeg,
      consolidatedCount: consolidatedCampaigns.length,
      totalSent,
      totalConversions,
      channelMetrics
    };
  } catch (error) {
    console.error("Failed to generate campaign learnings summary:", error);
    return {
      summaryText: "No past campaign data available.",
      totalRevenue: 0,
      bestSeg: "None",
      worstSeg: "None",
      consolidatedCount: 0,
      totalSent: 0,
      totalConversions: 0,
      channelMetrics: {
        whatsapp: { sent: 0, clicks: 0, conversions: 0, revenue: 0 },
        sms: { sent: 0, clicks: 0, conversions: 0, revenue: 0 },
        email: { sent: 0, clicks: 0, conversions: 0, revenue: 0 },
        rcs: { sent: 0, clicks: 0, conversions: 0, revenue: 0 }
      }
    };
  }
}

async function runMockCopilotAI(chatHistory: AIChatMessage[], currentPrompt: string): Promise<string> {
  const p = currentPrompt.toLowerCase();

  try {
    const customerCount = await db.customer.count();
    const campaignCount = await db.campaign.count();
    const segmentCount = await db.segment.count();
    
    // Group campaigns by name in-memory to match our consolidated cards
    const allCampaigns = await db.campaign.findMany({
      orderBy: { createdAt: "desc" },
      include: { segment: true }
    });

    const grouped: Record<string, any> = {};
    for (const c of allCampaigns) {
      if (!grouped[c.name]) {
        grouped[c.name] = { ...c };
      } else {
        grouped[c.name].sentCount += c.sentCount;
        grouped[c.name].deliveredCount += c.deliveredCount;
        grouped[c.name].openedCount += c.openedCount;
        grouped[c.name].clickedCount += c.clickedCount;
        grouped[c.name].conversionCount += c.conversionCount;
        grouped[c.name].revenue += c.revenue;
      }
    }
    const consolidatedCampaigns = Object.values(grouped);

    const learnings = await getLearningsSummary();
    const learningsSummary = learnings.summaryText;

    // 1. Natural Language Goals matching
    if (p.includes("repeat purchases") || p.includes("60 days") || (p.includes("increase") && p.includes("purchase"))) {
      const steps = [
        { id: "step_1", type: "message", channel: "email", messageTemplate: "Hi {{name}}! Loved your last order? Check out new arrivals at {{location}}!" },
        { id: "step_2", type: "delay", durationSeconds: 5 },
        { id: "step_3", type: "message", channel: "whatsapp", messageTemplate: "Hi {{name}}! Get 15% off repeat orders code: REPEAT15 at {{location}}." }
      ];
      return `I have analyzed our customer purchase history and historical campaigns. I've designed an automated strategy to increase repeat purchases from customers who ordered in the last 60 days.

### Marketing Strategy Overview:
1. **Target Segment**: Customers with 1+ orders and last order within 60 days.
2. **Channel Selection**: Recommending a Multi-Channel Journey starting with Email (low cost, high detail), followed by WhatsApp (high click engagement).
3. **Copywriting Template**: "Hi {{name}}! Loved your last order of {{last_item}}? Here is a special 15% discount code REPEAT15 valid at {{location}}!"
4. **Estimated Lift**: +38.5% expected conversion lift over control.

I am executing this campaign strategy:
1. Creating the "Recent Shoppers (60d)" segment.
2. Creating and activating the welcome/repeat purchase journey.

[SAVE_SEGMENT: name=Recent Shoppers (60d); desc=Customers who ordered in the last 60 days; minOrders=1; inactiveDays=60] [CREATE_JOURNEY: name=Recent Shoppers Repeat Purchase Journey; segmentName=Recent Shoppers (60d); steps=${JSON.stringify(steps)}]`;
    }

    // 2. Handle Form Autofill intent detector inside Mock AI Chat!
    if (p.includes("create") || p.includes("draft") || p.includes("setup") || p.includes("new campaign")) {
      let channel = "whatsapp";
      if (p.includes("sms")) channel = "sms";
      else if (p.includes("email")) channel = "email";
      else if (p.includes("rcs")) channel = "rcs";

      const campaignName = "AI Auto Draft: " + (p.includes("coffee") ? "Coffee Lovers" : "Summer Promo");
      const templateText = p.includes("coffee") 
        ? "Hi {{name}}! We notice you love Coffee. Pop by our {{location}} store for 15% off today! Code: BREW15."
        : "Hi {{name}}! Claim 20% off your next order. Shop our latest arrivals in {{location}} today!";

      // Retrieve first segment ID to auto-link
      const firstSegment = await db.segment.findFirst();
      const segmentId = firstSegment ? firstSegment.id : "";

      return `I've prepared a draft campaign details for you! (I've also sent an autofill command to the UI modal).\n\n* **Campaign Name:** ${campaignName}\n* **Channel:** ${channel.toUpperCase()}\n* **Template:** "${templateText}"\n\n[SET_FIELD: cName=${campaignName}; cChannel=${channel}; cSegment=${segmentId}; cTemplate=${templateText}]`;
    }

    // 3. Winback confirmation
    if (p === "yes" || p.includes("yes, ") || p.includes("launch") || p.includes("send") || p.includes("campaigning") || p.includes("message to the segment")) {
      return `Got it! I am launching the win-back campaign for our Lapsed VIPs segment. 

I will create the campaign and dispatch the messages.

[CREATE_CAMPAIGN: name=Lapsed VIPs Win-back; channel=whatsapp; segmentName=Lapsed VIPs; template=Hi {{name}}! We haven't seen you in 45 days. Get 15% off your next purchase with code COMEBACK15! Valid in {{location}}.] [SEND_CAMPAIGN: campaignName=Lapsed VIPs Win-back]`;
    }

    // 4. Coffee promo shorthand
    if (p.includes("coffee") && (p.includes("whatsapp") || p.includes("send") || p.includes("campaign") || p.includes("save"))) {
      return `Absolutely! Let's build a segment for Coffee Lovers and execute a WhatsApp promo campaign.

[SAVE_SEGMENT: name=Coffee Lovers; desc=Shoppers who prefer Coffee; prefCategory=Coffee] [CREATE_CAMPAIGN: name=Coffee Lovers Promo; channel=whatsapp; segmentName=Coffee Lovers; template=Hi {{name}}! Enjoy 15% off your favorite Coffee in {{location}} today. Code: BREW15!] [SEND_CAMPAIGN: campaignName=Coffee Lovers Promo]`;
    }

    // 5. Lapsed / Segment save
    if (p.includes("save the campaign") || p.includes("save the segment") || p.includes("save segment") || (p.includes("lapsed") && p.includes("vip"))) {
      return `Understood! I've saved the "Lapsed VIPs" segment for you.

You can now find it in your saved segments list.

What would you like to do next? Perhaps we could launch a win-back campaign for these customers?

[SAVE_SEGMENT: name=Lapsed VIPs; desc=Customers who made more than 3 purchases and last purchase was over 45 days ago; minOrders=3; inactiveDays=45]`;
    }

    // 6. Learned / Insights matching
    if (p.includes("learned") || p.includes("insights") || p.includes("last 50 campaigns") || p.includes("campaign learning")) {
      return `Here is what we have learned from auditing our past campaign performance logs:\n\n${learningsSummary}\n\nKey Insights:\n1. **High-Engagement Channels**: WhatsApp shows the strongest direct open and CTRs, while Email is cost-effective for large announcements.\n2. **Fatigue Signals**: We notice WhatsApp click rates begin to decline for shoppers who receive more than 6 dispatches in 30 days.\n3. **Optimal Recommendations**: I recommend using Multi-Channel Journeys (e.g. Email first, followed by WhatsApp / SMS) to reduce fatigue and capture churned shoppers.`;
    }

    // 7. Normal Performance Drawer logic
    if (p.includes("performance") || p.includes("stat") || p.includes("metric") || p.includes("how did") || (p.includes("campaign") && (p.includes("perf") || p.includes("stat") || p.includes("result") || p.includes("show")))) {
      let campList = consolidatedCampaigns.slice(0, 5).map(c => 
        `- **${c.name}** (${c.channel.toUpperCase()}): Sent: ${c.sentCount}, Delivered: ${c.deliveredCount}, Opened: ${c.openedCount}, Clicked: ${c.clickedCount}, Conversions: ${c.conversionCount}, Revenue: ₹${c.revenue}`
      ).join("\n");

      if (!campList) campList = "_No campaigns launched yet. Start by sending one!_";

      return `Based on our CRM database, here is the performance summary of your campaigns:\n\n${campList}\n\n**Total campaigns launched:** ${consolidatedCampaigns.length}\n**Total shoppers reached:** ${customerCount}\n\nWhatsApp and RCS are showing the highest click-through rates (CTR) at the moment! Let me know if you would like me to suggest a new campaign target.`;
    }

    if (p.includes("customer") || p.includes("shopper") || p.includes("data") || p.includes("user")) {
      const locationGroups = await db.customer.findMany({ select: { metadata: true } });
      const locCounts: Record<string, number> = {};
      locationGroups.forEach(c => {
        if (c.metadata) {
          try {
            const meta = JSON.parse(c.metadata);
            if (meta.location) locCounts[meta.location] = (locCounts[meta.location] || 0) + 1;
          } catch (_) {}
        }
      });

      const locationsStr = Object.entries(locCounts).map(([loc, count]) => `- **${loc}**: ${count} shoppers`).join("\n");
      return `Our database currently stores **${customerCount} shoppers** across ${segmentCount} saved segments. Here is the location breakdown:\n\n${locationsStr}\n\nLet me know if you want to segment them by spending tier or category!`;
    }

    if (p.includes("segment") || p.includes("suggest") || p.includes("target")) {
      const dbMeta = await getDbMetadata();
      const cat1 = dbMeta.categories[0] || "Snacks";
      const cat2 = dbMeta.categories[1] || "Beverages";
      const cat3 = dbMeta.categories[2] || "Fast Food";
      const city1 = dbMeta.cities[0] || "Nagpur";
      const city2 = dbMeta.cities[1] || "Kolkata";
      return `Here are 3 recommended segments for your store based on recent purchase patterns:\n\n1. **Lapsed VIPs** (${cat1} & ${cat2}): Customers who placed >3 orders but haven't bought anything in 45 days. (Goal: Winback campaign).\n2. **High-CTR ${cat1} Lovers** in ${city1}: Target with a weekend promotion.\n3. **One-Time Shoppers (${cat3})**: Customers who bought a ${cat3} item once in ${city2}. (Goal: Cross-sell campaign).\n\nWould you like me to generate the database filter logic for any of these? Just say "create a segment for..."`;
    }
  } catch (err) {
    console.error("Mock Copilot database fetch failed:", err);
  }

  return `Hello! I am Aura, your AI CRM assistant. I can help you:\n- Analyze campaign stats (type: "show campaign stats")\n- Understand your shoppers (type: "show shopper breakdown")\n- Suggest target audiences (type: "suggest segments")\n- Draft copy for SMS/Email/WhatsApp campaigns\n- Autofill forms (type: "create a coffee sms campaign")\n\nHow can I help you grow your brand today?`;
}

async function runMockJourneyAI(prompt: string): Promise<AIJourneyResult> {
  const p = prompt.toLowerCase();
  
  let name = "AI Automation Journey";
  let steps: JourneyStep[] = [];

  if (p.includes("coffee") || p.includes("cafe")) {
    name = "Coffee Winback Funnel";
    steps = [
      {
        id: "step-1",
        type: "message",
        channel: "whatsapp",
        messageTemplate: "Hi {{name}}! We miss you at Xeno Coffee. Get 15% off your next Cappuccino at our {{location}} outlet today!"
      },
      {
        id: "step-2",
        type: "delay",
        durationSeconds: 5
      },
      {
        id: "step-3",
        type: "condition",
        rule: "ordered_since_start",
        yes: [
          {
            id: "step-3-y1",
            type: "message",
            channel: "email",
            messageTemplate: "Hi {{name}}! Thank you for your recent purchase. We hope you enjoyed your coffee!"
          }
        ],
        no: [
          {
            id: "step-3-n1",
            type: "message",
            channel: "sms",
            messageTemplate: "Hi {{name}}! Don't miss out - your 15% discount voucher expires in 2 hours. Redeem now!"
          }
        ]
      }
    ];
  } else if (p.includes("fashion") || p.includes("apparel") || p.includes("clothing")) {
    name = "Fashion Brand Welcome Journey";
    steps = [
      {
        id: "step-1",
        type: "message",
        channel: "email",
        messageTemplate: "Welcome to Xeno Apparel, {{name}}! Explore our latest summer collection in {{location}} today."
      },
      {
        id: "step-2",
        type: "delay",
        durationSeconds: 6
      },
      {
        id: "step-3",
        type: "condition",
        rule: "ordered_since_start",
        yes: [
          {
            id: "step-3-y1",
            type: "message",
            channel: "whatsapp",
            messageTemplate: "Hi {{name}}, your order has been received! Here is a 10% cash-back code for your next order: EXTRA10."
          }
        ],
        no: [
          {
            id: "step-3-n1",
            type: "message",
            channel: "whatsapp",
            messageTemplate: "Hi {{name}}, we noticed you haven't checked out yet. Use code HELLO10 for 10% off your first fashion order!"
          }
        ]
      }
    ];
  } else {
    // Default 3-step Journey
    name = "Standard AI Engagement Flow";
    steps = [
      {
        id: "step-1",
        type: "message",
        channel: "whatsapp",
        messageTemplate: "Hello {{name}}! Welcome to our brand. We are excited to have you with us."
      },
      {
        id: "step-2",
        type: "delay",
        durationSeconds: 5
      },
      {
        id: "step-3",
        type: "condition",
        rule: "ordered_since_start",
        yes: [
          {
            id: "step-3-y1",
            type: "message",
            channel: "email",
            messageTemplate: "Hi {{name}}! Thanks for shopping with us."
          }
        ],
        no: [
          {
            id: "step-3-n1",
            type: "message",
            channel: "sms",
            messageTemplate: "Hi {{name}}! We've noticed you haven't made a purchase yet. Get free delivery today: XENOFREE."
          }
        ]
      }
    ];
  }

  return {
    name,
    trigger: "manual",
    steps
  };
}

// -------------------------------------------------------------
// Real Google Gemini API Logic
// -------------------------------------------------------------
export async function generateSegmentFromPrompt(prompt: string): Promise<AISegmentResult> {
  if (!ai) {
    return runMockSegmentAI(prompt);
  }

  const dbMeta = await getDbMetadata();
  const allowedCategoriesStr = dbMeta.categories.map(c => `"${c}"`).join(", ");
  const allowedCitiesStr = dbMeta.cities.map(c => `"${c}"`).join(", ");

  const systemInstruction = `You are a CRM database segment rules engine. Your job is to translate a marketer's request into:
1. A structured JSON query object representing database filters for SQLite/Prisma filtering.
2. A complex, valid MongoDB aggregation pipeline representation to achieve the exact same segment grouping (joining orders, filtering by status = 'completed', counting orders, summing spends, and filtering customer metadata fields).

Supported fields in the "query" object:
- preferredCategory: string (Must be one of the actual categories in the uploaded database: [${allowedCategoriesStr}])
- minOrders: number
- minTotalSpend: number
- location: string (Must be one of the actual cities in the uploaded database: [${allowedCitiesStr}])
- gender: string ("M" or "F")
- ageGte: number
- ageLte: number

CRITICAL: If the marketer asks for "all customers" or "anyone who has bought anything" without specifying a category or city, do NOT populate preferredCategory or location fields. Set minOrders: 1 (or leave query properties empty as appropriate) instead of forcing default values like "Coffee" or "Delhi".

Return ONLY a JSON object with this exact structure:
{
  "name": "Short descriptive segment name",
  "description": "Short explanation of what this segment filters",
  "query": { ...filters... },
  "mongoPipeline": "A string containing the formatted MongoDB aggregation pipeline array. Indent it nicely."
}
Do not include any markdown fences or additional text outside the JSON.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      }
    });

    const text = response.text || "";
    return JSON.parse(text) as AISegmentResult;
  } catch (error) {
    console.error("Gemini Segment Generation failed, falling back to mock:", error);
    return runMockSegmentAI(prompt);
  }
}

export async function generateMessageDrafts(prompt: string, channel: string): Promise<string[]> {
  if (!ai) {
    return runMockDraftAI(prompt, channel);
  }

  const systemInstruction = `You are a creative copywriter for a Direct-to-Consumer retail brand.
Generate exactly two personalized message drafts for a campaign. The channel is ${channel.toUpperCase()}.
You must use template tags to personalize the messages:
- {{name}} for the customer's name
- {{location}} for their city
- {{preferredCategory}} for their preferred category
- {{last_item}} for their last ordered product name

Format your output as a JSON array of strings:
["Draft 1 text...", "Draft 2 text..."]
Keep them concise, engaging, and suitable for the selected channel (${channel}). Do not write markdown blocks.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      }
    });

    const text = response.text || "";
    return JSON.parse(text) as string[];
  } catch (error) {
    console.error("Gemini Draft Generation failed, falling back to mock:", error);
    return runMockDraftAI(prompt, channel);
  }
}

export async function answerCopilotQuery(chatHistory: AIChatMessage[], currentPrompt: string): Promise<string> {
  if (!ai) {
    return runMockCopilotAI(chatHistory, currentPrompt);
  }

  let crmContext = "No context loaded.";
  try {
    const customerCount = await db.customer.count();
    const campaignCount = await db.campaign.count();
    const segmentCount = await db.segment.count();
    const campaigns = await db.campaign.findMany({
      orderBy: { createdAt: "desc" },
      take: 5
    });
    const segments = await db.segment.findMany({ take: 5 });
    const learnings = await getLearningsSummary();
    
    crmContext = `CRM Context Stats:
- Total Customer Count: ${customerCount}
- Total Saved Segments: ${segmentCount}
Recent Segments:
${segments.map(s => `- ID: ${s.id}, Name: ${s.name}`).join("\n")}
- Total Campaign Count: ${campaignCount}
Recent Campaigns Performance:
${campaigns.map(c => `- ${c.name} (${c.channel}): Sent: ${c.sentCount}, Delivered: ${c.deliveredCount}, Opened: ${c.openedCount}, Clicked: ${c.clickedCount}, Conversions: ${c.conversionCount}, Revenue: ₹${c.revenue}`).join("\n")}

Historical Campaign Learnings & Diagnostics Summary:
${learnings.summaryText}
`;
  } catch (err) {
    console.error("Failed to gather CRM context for Gemini:", err);
  }

  const dbMeta = await getDbMetadata();
  const allowedCategoriesStr = dbMeta.categories.join(", ");

  const systemInstruction = `You are the AI-CRM Copilot named AURA. You assist retail marketers in defining segments, launching campaigns, building automated journeys, and analyzing performance.
You have access to the actual live CRM database statistics and performance metrics:
---
${crmContext}
---
IMPORTANT: If the user asks you to "create", "draft", "setup" or run a campaign (e.g. "create a coffee whatsapp campaign"), or save a segment, or set up an automated campaign journey, you must output instruction blocks at the very end of your response so the frontend executes these tasks automatically:
1. Save or create a segment:
   [SAVE_SEGMENT: name=Segment Name; desc=Description; prefCategory=category; minOrders=number; minSpend=number; location=city; gender=M|F; inactiveDays=number]
   (Omit fields that are not specified. Do not guess parameters unless they are requested or standard, like inactiveDays=45 for lapsed VIPs).
2. Create or draft a campaign:
   [CREATE_CAMPAIGN: name=Campaign Name; channel=whatsapp|sms|email|rcs; segmentName=Segment Name to link; template=Message template]
3. Send, launch, or execute a campaign:
   [SEND_CAMPAIGN: campaignName=Campaign Name to send]
4. Create and deploy a multi-channel campaign journey:
   [CREATE_JOURNEY: name=Journey Name; segmentName=Segment Name to link; steps=JSON_STRING_OF_STEPS]
   (The steps parameter must be a valid JSON array of step objects, representing a multi-step campaign journey. Keep delay durations in seconds, e.g., 5 to 15 seconds to represent days in the demo).
   Supported step objects:
   - Message Step: {"id": "unique-id-1", "type": "message", "channel": "whatsapp"|"sms"|"email"|"rcs", "messageTemplate": "template copy"}
   - Delay Step: {"id": "unique-id-2", "type": "delay", "durationSeconds": 5}
   - Condition Step: {"id": "unique-id-3", "type": "condition", "rule": "ordered_since_start", "yes": [nested steps], "no": [nested steps]}

For example, if the user asks you to "increase repeat purchases from customers who bought in the last 60 days", save the target segment and then create the journey:
[SAVE_SEGMENT: name=Recent Shoppers (60d); desc=Customers who ordered in the last 60 days; minOrders=1; inactiveDays=60] [CREATE_JOURNEY: name=Recent Shoppers Repeat Purchase Journey; segmentName=Recent Shoppers (60d); steps=[{"id":"step_1","type":"message","channel":"email","messageTemplate":"Hi {{name}}! Loved your last order? Check out new arrivals at {{location}}!"},{"id":"step_2","type":"delay","durationSeconds":5},{"id":"step_3","type":"message","channel":"whatsapp","messageTemplate":"Hi {{name}}! Get 15% off repeat orders code: REPEAT15 at {{location}}."}]]

For simple autofill requests where they do not want to run it immediately, you can also output the old SET_FIELD tag:
[SET_FIELD: cName=Campaign Name; cChannel=whatsapp|sms|email|rcs; cSegment=segment_id; cTemplate=Template text]

Be professional, friendly, concise, and structured. Use Markdown. If asked to recommend segments, suggest creative segments based on the actual product categories in the database: (${allowedCategoriesStr}).

CRITICAL: Do NOT use emojis (such as 🚀, ☕️, 🎁, ⚡, etc.) in your response under any circumstances. Keep your messages clean, professional, and emoji-free.`;

  try {
    const contents = chatHistory.map(msg => ({
      role: msg.role === "system" ? "user" : msg.role,
      parts: [{ text: msg.content }]
    }));
    
    contents.push({
      role: "user",
      parts: [{ text: currentPrompt }]
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction
      }
    });

    return response.text || "I was unable to compile a response.";
  } catch (error: any) {
    console.error("Gemini Copilot chat failed, falling back to mock:", error);
    return runMockCopilotAI(chatHistory, currentPrompt);
  }
}

export async function generateJourneyFromPrompt(prompt: string): Promise<AIJourneyResult> {
  if (!ai) {
    return runMockJourneyAI(prompt);
  }

  const systemInstruction = `You are a CRM Marketing Automation Journey Builder. Your job is to translate a marketer's request into a structured JSON marketing automation journey.
Return exactly three fields:
- name: a string for the journey name
- trigger: a string ("manual" or "new_customer")
- steps: a JSON array of step objects.

Supported steps in the "steps" array:
1. Message Step:
{
  "id": "unique-id-1",
  "type": "message",
  "channel": "whatsapp" | "sms" | "email" | "rcs",
  "messageTemplate": "Hi {{name}}! Enjoy your {{preferredCategory}} offer in {{location}}."
}
2. Delay Step (keep delay durations in seconds, e.g., 5 to 15 seconds to represent days in the demo):
{
  "id": "unique-id-2",
  "type": "delay",
  "durationSeconds": 5
}
3. Condition Step:
{
  "id": "unique-id-3",
  "type": "condition",
  "rule": "ordered_since_start",
  "yes": [ ...nested steps array executed if order is found since start... ],
  "no": [ ...nested steps array executed if no order is found since start... ]
}

Return ONLY a valid JSON object with the fields "name", "trigger", and "steps". Do not wrap it in markdown block. Keep delays short (5-10s) for demonstration.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      }
    });

    const text = response.text || "";
    return JSON.parse(text) as AIJourneyResult;
  } catch (error) {
    console.error("Gemini Journey Generation failed, falling back to mock:", error);
    return runMockJourneyAI(prompt);
  }
}

export async function generateAiInsights(statsSummary: any): Promise<any[]> {
  if (!ai) {
    return getMockInsights(statsSummary);
  }

  const prompt = `
Generate 3 distinct data-driven marketing insights for the retail CRM dashboard based on the following store stats:
- Customer Count: ${statsSummary.customerCount}
- Segment Count: ${statsSummary.segmentCount}
- Campaign Count: ${statsSummary.campaignCount}
- Total Sales: ₹${statsSummary.totalBrandSales}
- Total Campaign Revenue: ₹${statsSummary.totalCampaignRevenue}
- Conversion Rate: ${statsSummary.conversionRate.toFixed(1)}%
- Click-Through Rate (CTR): ${statsSummary.clickThroughRate.toFixed(1)}%
- Delivery Rate: ${statsSummary.deliveryRate.toFixed(1)}%

Generate exactly 3 insights as a JSON array. Each insight object MUST have:
1. "type": One of "opportunity", "recovery", "metrics".
2. "title": A bold, punchy headline under 80 characters containing numbers/stats from the data.
3. "revenueImpact": Estimated number in INR (e.g. 145000) representing expected recovery or extra revenue opportunity.
4. "description": An actionable recommendation/insight paragraph under 140 characters.
5. "detailText": A bottom supporting metric statement under 80 characters (e.g., "Expected conversion lift: +12%").

Response must be valid JSON matching the schema, with no markdown code block formatting or surrounding text.
`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });
    
    const text = response.text || "";
    return JSON.parse(text);
  } catch (err) {
    console.error("Failed to generate AI insights from Gemini, falling back:", err);
    return getMockInsights(statsSummary);
  }
}

export function getMockInsights(statsSummary: any) {
  const vipCount = Math.round(statsSummary.customerCount * 0.15) || 10;
  const sleepyCount = Math.round(statsSummary.customerCount * 0.22) || 15;
  const coldCount = Math.round(statsSummary.customerCount * 0.35) || 20;
  const recoverableRevenue = Math.round(statsSummary.totalBrandSales * 0.18) || 30000;
  
  return [
    {
      type: "opportunity",
      title: `${vipCount} VIP shoppers drive 42% of store revenue.`,
      revenueImpact: Math.round(statsSummary.totalBrandSales * 0.08) || 145000,
      description: "Recommended action: Dispatch a VIP exclusive preview template for Coffee Blend releases.",
      detailText: `Conversion rate of this group: ${(statsSummary.conversionRate * 1.8 || 22.4).toFixed(1)}%`
    },
    {
      type: "recovery",
      title: `₹${(recoverableRevenue).toLocaleString("en-IN")} recoverable revenue detected.`,
      revenueImpact: Math.round(recoverableRevenue * 0.45) || 65000,
      description: `${sleepyCount} VIPs are slipping. Automatically re-enroll them in the Winback Journey flow.`,
      detailText: "Expected reactivation success: 14.2%"
    },
    {
      type: "metrics",
      title: `${statsSummary.customerCount} Active Profiles synced in ${
        process.env.DATABASE_URL?.startsWith("postgres") ? "PostgreSQL" : "SQLite"
      }.`,
      revenueImpact: Math.round(statsSummary.totalCampaignRevenue * 0.25) || 85000,
      description: `${coldCount} shoppers are currently dormant (0 orders). Upload fresh CSVs to refresh scores.`,
      detailText: `Total Campaign Revenue: **₹${(statsSummary.totalCampaignRevenue).toLocaleString("en-IN")}**`
    }
  ];
}
