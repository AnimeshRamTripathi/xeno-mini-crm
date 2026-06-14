import { generateSegmentFromPrompt } from "../src/lib/ai";

async function main() {
  console.log("Testing general prompt parsing...");
  const prompt = "all customers who have bought anything from our site";
  const result = await generateSegmentFromPrompt(prompt);
  console.log("Result:", JSON.stringify(result, null, 2));

  console.log("Testing specific prompt parsing...");
  const prompt2 = "Active Snacks lovers from Delhi with total spending over ₹3,000";
  const result2 = await generateSegmentFromPrompt(prompt2);
  console.log("Result 2:", JSON.stringify(result2, null, 2));
}

main().catch(console.error);
